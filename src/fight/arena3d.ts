/**
 * Combat réel : scène 3D (three.js dans un GLView expo-gl).
 * Ring éclairé, adversaire = modèle humain rigué (CC0, voir maleBaseMesh.ts) posé par visée des os
 * (épaule → coude → poignet, hanche → genou → cheville), avec gants, short et chaussures, et tes
 * gants en vue à la première personne, ou ton avatar (même modèle) en vue à la troisième personne,
 * pilotés par ton squelette.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MALE_BASE_MESH_GLB_BASE64 } from './maleBaseMesh';
import type { Arm, ArmState } from './strikes';
import type { BodyPose, Dir } from './bodyPose';

export type Quality = 'haute' | 'economie';
export type FighterPose = 'guard' | 'open' | 'hit' | 'hook';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface PoseDef {
  lg: THREE.Vector3;
  rg: THREE.Vector3;
  le: THREE.Vector3;
  re: THREE.Vector3;
  tilt: number;
  yaw: number;
  lean: number;
  /** Inclinaison latérale du buste (avatar). */
  roll?: number;
  /** Jambes (avatar) : directions hanche → genou et genou → cheville, repère du combattant. */
  legs?: Record<Arm, { thigh: THREE.Vector3; shin: THREE.Vector3 } | null>;
}

/** Positions des gants (g) et coudes (e) de l'adversaire, dans son repère (il regarde vers +z, sa gauche = +x). */
const POSES: Record<FighterPose, PoseDef> = {
  guard: { lg: V(0.11, 1.52, 0.3), rg: V(-0.12, 1.5, 0.28), le: V(0.27, 1.2, 0.16), re: V(-0.27, 1.2, 0.14), tilt: 0.05, yaw: 0.18, lean: 0.06 },
  open: { lg: V(0.44, 1.05, 0.22), rg: V(-0.38, 1.15, 0.3), le: V(0.4, 1.22, 0.06), re: V(-0.38, 1.2, 0.1), tilt: -0.05, yaw: -0.1, lean: -0.04 },
  hook: { lg: V(0.1, 1.52, 0.28), rg: V(-0.16, 1.5, 0.5), le: V(0.27, 1.2, 0.14), re: V(-0.55, 1.47, 0.22), tilt: 0.1, yaw: 0.55, lean: 0.1 },
  hit: { lg: V(0.4, 1.0, 0.12), rg: V(-0.42, 1.02, 0.1), le: V(0.36, 1.2, 0.02), re: V(-0.36, 1.2, 0.02), tilt: -0.45, yaw: -0.25, lean: -0.15 },
};

const SHOULDER_REF = { L: V(0.24, 1.45, 0), R: V(-0.24, 1.45, 0) };

/* ------------------------------ Chargement du modèle ------------------------------ */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBuffer(b64: string): ArrayBuffer {
  const clean = b64.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]);
    const b = B64.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : 0;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out.buffer;
}

/** GLTFLoader lit l'en-tête JSON du .glb avec TextDecoder, absent de certains moteurs JS : décodeur UTF-8 minimal. */
function ensureTextDecoder() {
  const g = globalThis as any;
  if (typeof g.TextDecoder !== 'undefined') return;
  g.TextDecoder = class {
    decode(input?: ArrayBuffer | ArrayBufferView) {
      if (!input) return '';
      const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      let s = '';
      for (let i = 0; i < bytes.length; ) {
        const c = bytes[i++];
        if (c < 0x80) s += String.fromCharCode(c);
        else if (c < 0xe0) s += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
        else if (c < 0xf0) s += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
        else {
          const cp = ((c & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
          s += String.fromCodePoint(cp);
        }
      }
      return s;
    }
  };
}

function loadModel(): Promise<THREE.Group> {
  ensureTextDecoder();
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(base64ToBuffer(MALE_BASE_MESH_GLB_BASE64), '', (g) => resolve(g.scene as THREE.Group), (e) => reject(e));
  });
}

/* ------------------------------ Matériaux et pièces ------------------------------ */

const mat = (color: number, roughness = 0.55, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function makeMaterials() {
  return {
    skin: mat(0xc08a64, 0.55),
    shorts: mat(0x1d3fb8, 0.35, 0.05),
    white: mat(0xf2f2f2, 0.5),
    glove: mat(0xc81e2e, 0.28, 0.05),
    glovePlayer: mat(0x1f7ae0, 0.28, 0.05),
    shortsPlayer: mat(0x111111, 0.35, 0.05),
    shoe: mat(0x202226, 0.4),
    tape: mat(0xeeeeee, 0.8),
  };
}
type Mats = ReturnType<typeof makeMaterials>;

function limb(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, m: THREE.Material) {
  const d = b.clone().sub(a);
  const len = d.length();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 20, 1), m);
  c.position.copy(a).addScaledVector(d, 0.5);
  c.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  g.add(c);
  return c;
}

/** Gant de boxe (manchette, bande blanche, poing, pouce) orienté selon `dir` (avant-bras → main). */
function makeGlove(m: THREE.Material, white: THREE.Material, size = 1) {
  const grp = new THREE.Group();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.1, 24), m);
  cuff.position.y = 0.03;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.03, 24), white);
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.1, 28, 20), m);
  fist.scale.set(0.95, 1.05, 1.1);
  fist.position.set(0, 0.13, 0.01);
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), m);
  thumb.scale.set(1, 1.6, 1);
  thumb.position.set(0.07, 0.1, 0.06);
  thumb.rotation.z = 0.5;
  grp.add(cuff, band, fist, thumb);
  grp.scale.setScalar(size);
  return grp;
}

function placeGlove(glove: THREE.Object3D, wrist: THREE.Vector3, dir: THREE.Vector3) {
  glove.position.copy(wrist);
  glove.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
}

/* ------------------------------ Adversaire ------------------------------ */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();

/** Tourne `bone` pour que son enfant `child` pointe vers `target` (coordonnées monde). */
function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  bone.updateMatrixWorld(true);
  const p = bone.getWorldPosition(_a);
  const c = child.getWorldPosition(_b).sub(p).normalize();
  const want = target.clone().sub(p).normalize();
  const dq = _q1.setFromUnitVectors(c, want);
  const bw = bone.getWorldQuaternion(_q2);
  const pw = bone.parent!.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(pw.multiply(dq.multiply(bw)));
  bone.updateMatrixWorld(true);
}

interface FighterLook {
  glove: THREE.Material;
  shorts: THREE.Material;
  /** Balancement de garde automatique (adversaire) ; l'avatar suit uniquement tes mouvements. */
  idle: boolean;
}

/** Un combattant : l'adversaire, ou ton avatar en vue à la troisième personne. */
class Fighter {
  root = new THREE.Group();
  private model: THREE.Group;
  private bones: Record<string, THREE.Object3D> = {};
  private rest = new Map<THREE.Object3D, THREE.Quaternion>();
  private gloves: Record<Arm, THREE.Object3D>;
  private shorts: THREE.Object3D[] = [];
  private shoes: Record<Arm, THREE.Object3D>;
  /** Pose courante (interpolée vers la pose voulue). */
  private cur: PoseDef = clonePose(POSES.guard);

  private look: FighterLook;
  private curLegs: Record<Arm, { thigh: THREE.Vector3; shin: THREE.Vector3 }> = {
    L: { thigh: V(0.05, -1, 0.25).normalize(), shin: V(0.02, -1, 0.05).normalize() },
    R: { thigh: V(-0.05, -1, -0.1).normalize(), shin: V(-0.02, -1, -0.15).normalize() },
  };
  /** Abaissement (m) quand tu te baisses et que tes jambes sont hors champ. */
  drop = 0;
  /** Coup assisté en cours par bras : le poing file vers `target` (monde). */
  private punches: Partial<Record<Arm, { t: number; target: THREE.Vector3 }>> = {};

  constructor(model: THREE.Group, m: Mats, shadows: boolean, look: FighterLook) {
    this.look = look;
    this.model = model;
    // Modèle : regarde vers +x à l'origine, 1,94 m centré → tourné vers la caméra (+z), pieds au sol, 1,80 m.
    model.rotation.y = -Math.PI / 2;
    model.scale.setScalar(0.93);
    model.position.y = 0.997 * 0.93;
    model.traverse((o: any) => {
      if (o.isMesh) {
        o.material = m.skin;
        o.castShadow = shadows;
        o.frustumCulled = false;
      }
      if (o.isBone) {
        this.bones[o.name] = o;
        this.rest.set(o, o.quaternion.clone());
      }
    });
    this.root.add(model);
    this.gloves = { L: makeGlove(look.glove, m.white, 0.95), R: makeGlove(look.glove, m.white, 0.95) };
    this.root.add(this.gloves.L, this.gloves.R);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.215, 0.3, 28, 1, true), look.shorts);
    (sh.material as THREE.Material).side = THREE.DoubleSide;
    sh.scale.z = 0.78;
    const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.05, 28, 1, true), m.white);
    (wb.material as THREE.Material).side = THREE.DoubleSide;
    wb.scale.z = 0.78;
    this.shorts.push(sh, wb);
    this.root.add(sh, wb);
    this.shoes = {
      L: new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.13, 18), m.shoe),
      R: new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.13, 18), m.shoe),
    };
    this.root.add(this.shoes.L, this.shoes.R);
    for (const s of ['L', 'R'] as Arm[]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.26, 20, 1, true), look.shorts);
      leg.name = 'shortLeg' + s;
      this.shorts.push(leg);
      this.root.add(leg);
    }
  }

  private bone(n: string) {
    return this.bones[n];
  }

  /** Coup assisté : le poing part vers `target` (monde) puis revient. */
  punch(s: Arm, target: THREE.Vector3) {
    this.punches[s] = { t: 0, target };
  }

  /** Avance la pose vers `want` (k = part du chemin) puis repose le squelette. */
  update(want: PoseDef, k: number, time: number, dt = 0) {
    const c = this.cur;
    for (const key of ['lg', 'rg', 'le', 're'] as const) c[key].lerp(want[key], k);
    c.tilt += (want.tilt - c.tilt) * k;
    c.yaw += (want.yaw - c.yaw) * k;
    c.lean += (want.lean - c.lean) * k;
    c.roll = (c.roll ?? 0) + ((want.roll ?? 0) - (c.roll ?? 0)) * k;
    for (const s of ['L', 'R'] as Arm[]) {
      const w = want.legs?.[s];
      if (w) {
        this.curLegs[s].thigh.lerp(w.thigh, k).normalize();
        this.curLegs[s].shin.lerp(w.shin, k).normalize();
      }
    }

    for (const [b, q] of this.rest) b.quaternion.copy(q);
    const B = (n: string) => this.bone(n);
    // Respiration / balancement de garde (adversaire seulement).
    const sway = this.look.idle ? Math.sin(time * 2.2) * 0.04 : 0;
    if (this.look.idle) this.root.position.x = Math.sin(time * 1.1) * 0.06;
    B('spine001').rotateY(c.yaw * 0.6 + sway);
    B('spine002').rotateZ(-(c.roll ?? 0));
    B('spine003').rotateY(c.yaw * 0.4);
    B('spine002').rotateX(c.lean);
    B('spine004').rotateX(-c.tilt * 0.5);
    B('spine005').rotateX(-c.tilt);
    B('spine005').rotateZ(c.tilt * 0.4);
    this.root.updateMatrixWorld(true);

    // Coup assisté : le corps avance un peu (pas + rotation) pour que le poing arrive au visage.
    let lunge = 0;
    for (const s of ['L', 'R'] as Arm[]) {
      const p = this.punches[s];
      if (p) {
        const q = (p.t + dt) / 0.26;
        lunge = Math.max(lunge, q < 0.35 ? Math.sin(((q / 0.35) * Math.PI) / 2) : Math.max(0, 1 - ((q - 0.35) / 0.65) ** 2));
      }
    }
    this.model.position.z = lunge * 0.14;
    this.root.updateMatrixWorld(true);
    const W = (v: THREE.Vector3) => this.root.localToWorld(v.clone());
    const L = (o: THREE.Object3D) => this.root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    for (const [s, ge, gg] of [['L', 'le', 'lg'], ['R', 're', 'rg']] as const) {
      const ua = B('upper_arm' + s);
      const fa = B('forearm' + s);
      const hd = B('hand' + s);
      const sh = L(ua);
      const ref = SHOULDER_REF[s];
      let elbow = W(sh.clone().add(c[ge].clone().sub(ref)));
      let wrist = W(sh.clone().add(c[gg].clone().sub(ref)));
      const p = this.punches[s];
      if (p) {
        p.t += dt;
        const q = p.t / 0.26;
        if (q >= 1) delete this.punches[s];
        else {
          // Aller en 35 % du temps, puis retour : bras tendu, coude sur la ligne épaule → poing.
          const env = q < 0.35 ? Math.sin(((q / 0.35) * Math.PI) / 2) : 1 - ((q - 0.35) / 0.65) ** 2;
          const shW = W(sh);
          wrist = wrist.lerp(p.target, env);
          elbow = elbow.lerp(shW.lerp(p.target, 0.5).add(V(0, -0.04, 0)), env);
        }
      }
      aim(ua, fa, elbow);
      aim(fa, hd, wrist);
    }
    if (want.legs) {
      // Avatar : jambes d'après tes hanches/genoux/chevilles (ou position de garde si hors champ).
      for (const s of ['L', 'R'] as Arm[]) {
        const hip = L(B('thigh' + s));
        const knee = hip.clone().addScaledVector(this.curLegs[s].thigh, 0.45);
        aim(B('thigh' + s), B('shin' + s), W(knee));
        aim(B('shin' + s), B('foot' + s), W(knee.addScaledVector(this.curLegs[s].shin, 0.43)));
      }
    } else {
      const bob = Math.sin(time * 4.4) * 0.015;
      const legs = { L: { k: V(0.15, 0.5 + bob, 0.16), a: V(0.17, 0.08, 0.2) }, R: { k: V(-0.15, 0.5 + bob, -0.06), a: V(-0.18, 0.08, -0.18) } };
      for (const s of ['L', 'R'] as Arm[]) {
        aim(B('thigh' + s), B('shin' + s), W(legs[s].k));
        aim(B('shin' + s), B('foot' + s), W(legs[s].a));
      }
    }
    this.root.updateMatrixWorld(true);

    for (const s of ['L', 'R'] as Arm[]) {
      const h = L(B('hand' + s));
      const f = L(B('forearm' + s));
      const dir = h.clone().sub(f);
      placeGlove(this.gloves[s], h.addScaledVector(dir.clone().normalize(), -0.03), dir);
      const a = L(B('foot' + s));
      this.shoes[s].position.copy(a);
      const t = L(B('thigh' + s));
      const k2 = L(B('shin' + s));
      const d = k2.sub(t).normalize();
      const leg = this.root.getObjectByName('shortLeg' + s)!;
      leg.position.copy(t).addScaledVector(d, 0.1);
      leg.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    }
    const hip = L(B('spine'));
    this.shorts[0].position.set(hip.x, hip.y - 0.02, hip.z);
    this.shorts[1].position.set(hip.x, hip.y + 0.14, hip.z);
  }

  /** Position monde d'un gant. */
  gloveWorld(s: Arm) {
    return this.gloves[s].getWorldPosition(new THREE.Vector3());
  }

  /** Position monde de la tête (pour la cible). */
  headWorld() {
    return this.bone('spine005').getWorldPosition(new THREE.Vector3()).add(V(0, 0.1, 0));
  }
}

function clonePose(p: PoseDef): PoseDef {
  return { lg: p.lg.clone(), rg: p.rg.clone(), le: p.le.clone(), re: p.re.clone(), tilt: p.tilt, yaw: p.yaw, lean: p.lean };
}

/** Pose de l'avatar d'après ton corps (null = rien de visible : garde). */
function avatarPose(body: BodyPose | null): PoseDef {
  const base = clonePose(POSES.guard);
  base.yaw = 0;
  if (!body) return base;
  const v = (d: Dir) => V(d.x, d.y, d.z);
  for (const [s, ge, gg] of [['L', 'le', 'lg'], ['R', 're', 'rg']] as const) {
    const a = body.arms[s];
    if (!a) continue;
    base[ge] = SHOULDER_REF[s].clone().addScaledVector(v(a.upper), 0.29);
    base[gg] = base[ge].clone().addScaledVector(v(a.fore), 0.27);
  }
  base.yaw = body.yaw;
  base.roll = body.roll;
  base.legs = {
    L: body.legs.L ? { thigh: v(body.legs.L.thigh), shin: v(body.legs.L.shin) } : null,
    R: body.legs.R ? { thigh: v(body.legs.R.thigh), shin: v(body.legs.R.shin) } : null,
  };
  return base;
}

/* ------------------------------ Tes gants (première personne) ------------------------------ */

class PlayerArms {
  group = new THREE.Group();
  private gloves: Record<Arm, THREE.Object3D>;
  private forearms: Record<Arm, THREE.Mesh>;
  private tapes: Record<Arm, THREE.Mesh>;
  private wrist: Record<Arm, THREE.Vector3> = { L: V(-0.24, -0.38, -0.72), R: V(0.24, -0.38, -0.72) };
  private elbow: Record<Arm, THREE.Vector3> = { L: V(-0.42, -0.72, -0.45), R: V(0.42, -0.72, -0.45) };
  /** Coup en cours par bras : temps écoulé (s) et cible (repère caméra). */
  private punches: Partial<Record<Arm, { t: number; target: THREE.Vector3 }>> = {};
  static PUNCH_S = 0.24;

  constructor(m: Mats) {
    this.gloves = { L: makeGlove(m.glovePlayer, m.white, 0.8), R: makeGlove(m.glovePlayer, m.white, 0.8) };
    const fa = () => new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 1, 18), m.skin);
    const tp = () => new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.08, 18), m.tape);
    this.forearms = { L: fa(), R: fa() };
    this.tapes = { L: tp(), R: tp() };
    for (const s of ['L', 'R'] as Arm[]) this.group.add(this.gloves[s], this.forearms[s], this.tapes[s]);
  }

  /**
   * Place les gants d'après tes bras (repère normalisé du détecteur). Image en miroir : ton bras
   * gauche est à gauche de l'écran, comme ton gant gauche.
   */
  /** Lance le gant `s` jusqu'à `target` (repère caméra) : aller rapide, retour plus doux. */
  punch(s: Arm, target: THREE.Vector3) {
    this.punches[s] = { t: 0, target };
  }

  /** Place les gants ; renvoie les bras dont le gant touche l'adversaire à cette image. */
  update(arms: Record<Arm, ArmState>, k: number, dt = 0): Arm[] {
    const contacts: Arm[] = [];
    for (const s of ['L', 'R'] as Arm[]) {
      const a = arms[s];
      const side = s === 'L' ? -1 : 1;
      let wt: THREE.Vector3;
      let et: THREE.Vector3;
      if (a.visible) {
        // x, y : position du poignet autour du visage ; ext : bras tendu → le gant part vers l'adversaire.
        const x = clamp(a.x * 0.22, -0.5, 0.5);
        const y = clamp(-a.y * 0.22 - 0.3, -0.75, 0.05);
        wt = V(x, y + a.ext * 0.22, -0.7 - a.ext * 0.55);
        et = V(clamp(a.ex * 0.25, -0.7, 0.7) + side * 0.12, -0.72 + a.ext * 0.12, -0.45 - a.ext * 0.25);
      } else {
        wt = V(side * 0.24, -0.38, -0.72);
        et = V(side * 0.42, -0.72, -0.45);
      }
      this.wrist[s].lerp(wt, k);
      this.elbow[s].lerp(et, k);
      let w = this.wrist[s];
      let e = this.elbow[s];
      const p = this.punches[s];
      if (p) {
        const before = p.t / PlayerArms.PUNCH_S;
        p.t += dt;
        const q = p.t / PlayerArms.PUNCH_S;
        if (q >= 1) delete this.punches[s];
        else {
          if (before < 0.35 && q >= 0.35) contacts.push(s);
          // Aller en 35 % du temps, puis retour en garde.
          const env = q < 0.35 ? Math.sin((q / 0.35) * Math.PI / 2) : 1 - ((q - 0.35) / 0.65) ** 2;
          w = w.clone().lerp(p.target, env);
          // Bras tendu : l'avant-bras part de l'épaule (hors champ, sous la caméra) jusqu'au poing.
          e = e.clone().lerp(V(s === 'L' ? -0.22 : 0.22, -0.42, 0.1), env);
        }
      }
      const d = w.clone().sub(e);
      const len = d.length();
      const f = this.forearms[s];
      f.scale.set(1, len, 1);
      f.position.copy(e).addScaledVector(d, 0.5);
      f.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
      this.tapes[s].position.copy(w).addScaledVector(d, -0.1);
      this.tapes[s].quaternion.copy(f.quaternion);
      placeGlove(this.gloves[s], w, d);
    }
    return contacts;
  }

  /** Position monde d'un gant (pour savoir s'il atteint la tête de l'adversaire). */
  gloveWorld(s: Arm) {
    return this.gloves[s].getWorldPosition(new THREE.Vector3());
  }
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

/* ------------------------------ Scène ------------------------------ */

export type View = 'troisieme' | 'premiere';

export interface Arena {
  /**
   * Une image : `time` en secondes, `arms` = tes bras (gants en 1re personne), `body` = ton corps
   * (avatar en 3e personne), `pose` = pose voulue de l'adversaire. Renvoie le nombre de gants qui
   * touchent la tête de l'adversaire à cette image.
   */
  frame(time: number, dt: number, arms: Record<Arm, ArmState>, pose: FighterPose, body?: BodyPose | null): number;
  setView(view: View): void;
  /** Un coup reconnu : le gant part jusqu'à la tête de l'adversaire (crochet/uppercut : un peu décalé). */
  punch(arm: Arm, kind: string): void;
  dispose(): void;
}

/** Contexte WebGL d'expo-gl (WebGL2 + endFrameEXP). */
type ExpoGL = WebGL2RenderingContext & { endFrameEXP(): void; drawingBufferWidth: number; drawingBufferHeight: number };

export async function createArena(gl: ExpoGL, quality: Quality, initialView: View = 'troisieme'): Promise<Arena> {
  const model = await loadModel();
  const avatarModel = await loadModel();
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  const high = quality === 'haute';
  // three.js attend un <canvas> : un objet minimal suffit puisque le contexte est fourni.
  const canvas = {
    width: w,
    height: h,
    style: {},
    clientWidth: w,
    clientHeight: h,
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;
  // Ajustements d'expo-gl connus (comme @react-three/fiber/native) : attributs de contexte, et
  // pixelStorei limité à UNPACK_FLIP_Y (les autres paramètres provoquent des avertissements natifs).
  const anyGl = gl as any;
  if (typeof anyGl.getContextAttributes !== 'function') anyGl.getContextAttributes = () => ({ alpha: true, antialias: false, depth: true, stencil: true, premultipliedAlpha: true });
  const pixelStorei = gl.pixelStorei.bind(gl);
  anyGl.pixelStorei = (p: number, v: number | boolean) => {
    if (p === gl.UNPACK_FLIP_Y_WEBGL) pixelStorei(p, v as any);
  };
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const m = makeMaterials();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0b14);
  scene.fog = new THREE.Fog(0x0d0b14, 6, 16);
  const dist = -2.7;
  const cam = new THREE.PerspectiveCamera(60, w / h, 0.05, 50);
  cam.position.set(0, 1.62, 0.4);
  cam.lookAt(0, 1.15, dist);
  scene.add(cam);

  scene.add(new THREE.HemisphereLight(0x8899ff, 0x221122, 0.5));
  const spot = new THREE.SpotLight(0xfff1dd, 75, 20, 0.55, 0.5, 1.2);
  spot.position.set(0.6, 5, 1);
  spot.target.position.set(0, 1, dist);
  spot.castShadow = high;
  spot.shadow.mapSize.set(1024, 1024);
  scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight(0x6a8cff, 2.2);
  rim.position.set(-2, 2.5, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffd0a0, 0.6);
  fill.position.set(2, 1.5, 3);
  scene.add(fill);

  // Ring : tapis, poteaux, cordes.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.1, 7), mat(0x2b3a66, 0.85));
  floor.position.set(0, -0.05, dist - 1.2);
  floor.receiveShadow = high;
  scene.add(floor);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), mat(0x34467a, 0.85));
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, 0.002, dist - 0.4);
  logo.receiveShadow = high;
  scene.add(logo);
  const zb = dist - 3.4;
  const ropeColors = [0xd8283a, 0xf0f0f0, 0x2a5bd8];
  for (const x of [-3.3, 3.3]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 12), mat(0xbbbbbb, 0.3, 0.8));
    post.position.set(x, 0.8, zb);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.3, 0.25), mat(0xc81e2e, 0.5));
    pad.position.set(x, 0.85, zb + 0.05);
    scene.add(post, pad);
  }
  [0.55, 0.95, 1.35].forEach((y, i) => {
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 7, 8), mat(ropeColors[i], 0.4));
      r.rotation.x = Math.PI / 2;
      r.position.set(3.3 * side, y, zb + 3.4);
      scene.add(r);
    }
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 6.6, 8), mat(ropeColors[i], 0.4));
    back.rotation.z = Math.PI / 2;
    back.position.set(0, y, zb);
    scene.add(back);
  });
  // Public : points lumineux flous au fond (moins en mode économie).
  const bokeh = high ? 140 : 50;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dotGeo = new THREE.SphereGeometry(1, 6, 4);
  const palette = [0xffcf7a, 0xff7a9a, 0x8ab4ff, 0xffffff];
  for (let i = 0; i < bokeh; i++) {
    const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: palette[i % 4], transparent: true, opacity: 0.25 + rnd() * 0.5 }));
    d.scale.setScalar(0.03 + rnd() * 0.05);
    d.position.set((rnd() - 0.5) * 16, 0.8 + rnd() * 4.5, zb - 2 - rnd() * 6);
    scene.add(d);
  }

  const opp = new Fighter(model, m, high, { glove: m.glove, shorts: m.shorts, idle: true });
  opp.root.position.z = dist;
  scene.add(opp.root);
  // Ton avatar (3e personne) : face à l'adversaire, à portée de bras.
  const avatarZ = dist + 0.62;
  const me = new Fighter(avatarModel, m, high, { glove: m.glovePlayer, shorts: m.shortsPlayer, idle: false });
  me.root.rotation.y = Math.PI;
  me.root.position.z = avatarZ;
  scene.add(me.root);
  const player = new PlayerArms(m);
  cam.add(player.group);
  // Éclair d'impact sur la tête de l'adversaire.
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, depthWrite: false }),
  );
  scene.add(flash);
  let flashT = 1;
  let shake = 0;
  let hitUntil = 0;
  const lastContact: Record<Arm, number> = { L: -9, R: -9 };

  let view: View = initialView;
  const camBase = V(0, 1.62, 0.4);
  const setView = (v: View) => {
    view = v;
    player.group.visible = v === 'premiere';
    me.root.visible = v === 'troisieme';
    if (v === 'premiere') {
      camBase.set(0, 1.62, 0.4);
      cam.position.copy(camBase);
      cam.lookAt(0, 1.15, dist);
    } else {
      // Derrière toi, un peu au-dessus et à droite : on voit ton avatar et l'adversaire en entier.
      camBase.set(1.0, 2.3, avatarZ + 2.3);
      cam.position.copy(camBase);
      cam.lookAt(-0.1, 1.25, (dist + avatarZ) / 2 - 0.15);
    }
  };
  setView(view);

  return {
    frame(time, dt, arms, pose, body) {
      // Lissage indépendant de la cadence : ~60 % du chemin en 1/30 s pour toi, plus doux pour l'adversaire.
      const kPlayer = 1 - Math.pow(0.4, dt * 30);
      const want: FighterPose = time < hitUntil ? 'hit' : pose;
      const kOpp = 1 - Math.pow(want === 'hit' ? 0.5 : 0.8, dt * 30);
      opp.update(POSES[want], kOpp, time, dt);
      let contacts = 0;
      if (view === 'premiere') {
        contacts = player.update(arms, kPlayer, dt).length;
      } else {
        // Baissé sans jambes visibles : l'avatar descend en entier.
        const legsSeen = !!body && (body.legs.L || body.legs.R);
        const drop = body && !legsSeen ? body.drop : 0;
        me.root.position.y += (-drop - me.root.position.y) * kPlayer;
        me.root.position.x += (-(body?.shift ?? 0) - me.root.position.x) * kPlayer;
        me.update(avatarPose(body ?? null), kPlayer, time, dt);
        const head = opp.headWorld();
        for (const s of ['L', 'R'] as Arm[]) {
          if (time - lastContact[s] < 0.35) continue;
          if (me.gloveWorld(s).distanceTo(head) < 0.25) {
            lastContact[s] = time;
            contacts++;
          }
        }
      }
      if (contacts) {
        flash.position.copy(opp.headWorld());
        flashT = 0;
        shake = 0.025;
        hitUntil = time + 0.35;
      }
      flashT = Math.min(1, flashT + dt / 0.2);
      (flash.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - flashT);
      flash.scale.setScalar(1 + flashT * 1.8);
      flash.visible = flashT < 1;
      cam.position.x = camBase.x + (Math.random() - 0.5) * shake;
      shake *= Math.pow(0.02, dt);
      renderer.render(scene, cam);
      gl.endFrameEXP();
      return contacts;
    },
    setView,
    punch(arm, kind) {
      const head = opp.headWorld();
      const side = arm === 'L' ? -1 : 1;
      if (kind.startsWith('crochet')) head.add(V(side * 0.1, 0, 0));
      else if (kind.startsWith('uppercut')) head.add(V(0, -0.12, 0));
      if (view === 'troisieme') {
        // Le poing de l'avatar file jusqu'au visage (un peu devant, pour que le contact soit net).
        me.punch(arm, head.add(V(0, 0, 0.06)));
        return;
      }
      // Le gant part sur la ligne de visée de la tête, bras tendu (~1,2 m) : à l'écran il couvre le visage
      // sans devenir minuscule ni étirer l'avant-bras jusqu'à l'adversaire.
      cam.updateMatrixWorld();
      const local = cam.worldToLocal(head);
      player.punch(arm, local.setLength(Math.min(1.2, local.length())));
    },
    dispose() {
      renderer.dispose();
    },
  };
}
