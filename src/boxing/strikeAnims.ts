/**
 * Animations 3D des coups de boxe (aide-mémoire du sac de frappe), avec le même personnage que le
 * wiki karaté / kung-fu (src/martial/pose.ts). Garde orthodoxe : bras et jambe avant = côté gauche d'un droitier.
 */
import type { Keyframe, Limb, Pose } from '../martial/pose';
import type { BoxStrike } from './boxing';

const L = (a: number, b: number, yaw = 0, yaw2 = yaw): Limb => [a, b, yaw, yaw2];

const LEGS = { ll: L(18, -2), rl: L(-16, -22) };
const DIP = { ll: L(38, -12), rl: L(-6, -42) };
const CHIN_L = L(25, 170, -15);
const CHIN_R = L(15, 168, -25);
const GUARD: Pose = { tw: 0.4, la: CHIN_L, ra: CHIN_R, ...LEGS };
const guard = (label = 'Garde', ms = 380, hold = 650): Keyframe => ({ pose: GUARD, label, ms, hold });

export const STRIKE_ANIMS: Record<BoxStrike, { limb: 'la' | 'ra' | 'll' | 'rl'; anim: Keyframe[] }> = {
  jab: {
    limb: 'la',
    anim: [guard(), { pose: { ...GUARD, tw: 0.1, x: 4, la: L(88, 88, -5), ll: L(22, -2) }, label: 'Bras avant tendu, poing tourné', ms: 160, hold: 380, hit: 'lh' }],
  },
  direct: {
    limb: 'ra',
    anim: [guard(), { pose: { ...GUARD, tw: 1.4, x: 3, ra: L(86, 86, -8), ll: L(22, -2), rl: L(-22, -26) }, label: 'Pivot du pied et de la hanche arrière', ms: 200, hold: 420, hit: 'rh' }],
  },
  crochetAv: {
    limb: 'la',
    anim: [
      guard(),
      { pose: { ...GUARD, tw: -0.3, la: L(88, 88, 65, -45) }, label: 'Coude à hauteur du poing, rotation du buste', ms: 200, hold: 420, hit: 'lh' },
    ],
  },
  crochetAr: {
    limb: 'ra',
    anim: [
      guard(),
      { pose: { ...GUARD, tw: 1.7, ra: L(88, 88, 65, -45), rl: L(-22, -26) }, label: 'Crochet arrière, pivot du pied arrière', ms: 220, hold: 420, hit: 'rh' },
    ],
  },
  upperAv: {
    limb: 'la',
    anim: [
      guard(),
      { pose: { ...GUARD, ...DIP, tw: 0.6, torso: 6, la: L(20, 110, -10) }, label: 'Fléchis les jambes, poing qui descend un peu', ms: 220, hold: 150 },
      { pose: { ...GUARD, tw: 0.1, torso: -4, la: L(35, 168, -15) }, label: 'Remonte avec les jambes', ms: 180, hold: 400, hit: 'lh' },
    ],
  },
  upperAr: {
    limb: 'ra',
    anim: [
      guard(),
      { pose: { ...GUARD, ...DIP, tw: 0.6, torso: 6, ra: L(15, 110, -15) }, label: 'Fléchis les jambes', ms: 220, hold: 150 },
      { pose: { ...GUARD, tw: 1.4, torso: -4, ra: L(35, 168, -20), rl: L(-22, -26) }, label: 'Remonte en tournant la hanche', ms: 190, hold: 400, hit: 'rh' },
    ],
  },
  jabCorps: {
    limb: 'la',
    anim: [guard(), { pose: { ...GUARD, ...DIP, tw: 0.1, x: 6, torso: 14, la: L(78, 80, -5) }, label: 'Baisse-toi avec les jambes, frappe au ventre', ms: 220, hold: 420, hit: 'lh' }],
  },
  crochetCorps: {
    limb: 'la',
    anim: [
      guard(),
      { pose: { ...GUARD, ...DIP, tw: -0.3, torso: 10, lean: 8, la: L(60, 70, 60, -45) }, label: 'Plie les jambes, crochet au foie', ms: 230, hold: 420, hit: 'lh' },
    ],
  },
  esquive: {
    limb: 'll',
    anim: [
      guard(),
      { pose: { ...GUARD, ll: L(26, -4), lean: -16, torso: 8, tw: 0.8 }, label: 'La tête sort de la ligne', ms: 220, hold: 400 },
    ],
  },
  retrait: {
    limb: 'rl',
    anim: [guard(), { pose: { ...GUARD, x: -5, torso: -18, ll: L(26, 6), rl: L(-6, -24) }, label: 'Le buste recule, garde haute', ms: 230, hold: 450 }],
  },
  parade: {
    limb: 'ra',
    anim: [
      guard(),
      { pose: { ...GUARD, ra: L(40, 145, -35), rh: 'open' }, label: 'Le gant arrière dévie le coup', ms: 160, hold: 220 },
      { pose: { ...GUARD, tw: 1.4, ra: L(86, 86, -8), rl: L(-22, -26) }, label: 'Riposte', ms: 200, hold: 380, hit: 'rh' },
    ],
  },
  rouler: {
    limb: 'll',
    anim: [
      guard(),
      { pose: { ...GUARD, ...DIP, lean: 18, torso: 14 }, label: 'Plie les jambes d’un côté', ms: 280 },
      { pose: { ...GUARD, ...DIP, lean: -18, torso: 14 }, label: 'Passe sous le coup (en U)', ms: 320 },
      { pose: { ...GUARD, lean: -6 }, label: 'Remonte en garde de l’autre côté', ms: 260, hold: 250 },
    ],
  },
  low: {
    limb: 'rl',
    anim: [
      guard(),
      { pose: { ...GUARD, tw: 1.5, torso: -8, ll: L(10, -2, -20), rl: L(55, 20, 55) }, label: 'Pivot sur le pied avant, la hanche tourne', ms: 220, hold: 60 },
      { pose: { ...GUARD, tw: 1.9, torso: -14, ra: L(-20, 40), ll: L(10, -2, -20), rl: L(70, 75, 10) }, label: 'Le tibia frappe la cuisse', ms: 150, hold: 380, hit: 'rf' },
    ],
  },
  middle: {
    limb: 'rl',
    anim: [
      guard(),
      { pose: { ...GUARD, tw: 1.5, torso: -12, ll: L(8, -2, -25), rl: L(85, 10, 60) }, label: 'Pivot, le genou monte sur le côté', ms: 240, hold: 60 },
      { pose: { ...GUARD, tw: 1.9, torso: -22, ra: L(-20, 40), ll: L(8, -2, -25), rl: L(95, 92, 15) }, label: 'Le tibia frappe les côtes', ms: 160, hold: 380, hit: 'rf' },
    ],
  },
  teep: {
    limb: 'll',
    anim: [
      guard(),
      { pose: { ...GUARD, torso: -6, ll: L(100, -10), rl: L(-6, -8) }, label: 'Genou avant à la poitrine', ms: 220, hold: 100 },
      { pose: { ...GUARD, torso: -14, ll: L(90, 88), rl: L(-8, -8) }, label: 'Pousse avec la plante du pied', ms: 170, hold: 380, hit: 'lf' },
      { pose: { ...GUARD, torso: -6, ll: L(100, -10), rl: L(-6, -8) }, label: 'Replie avant de reposer', ms: 200, hold: 80 },
    ],
  },
  genou: {
    limb: 'rl',
    anim: [
      guard(),
      { pose: { ...GUARD, la: L(100, 100, -10), ra: L(95, 95, -15), lh: 'open', rh: 'open' }, label: 'Saisis (clinch)', ms: 260, hold: 150 },
      { pose: { ...GUARD, tw: 0.9, torso: -12, la: L(55, 100, -10), ra: L(55, 100, -15), lh: 'open', rh: 'open', ll: L(5, -3), rl: L(125, -25) }, label: 'Tire vers toi, le genou monte', ms: 240, hold: 380, hit: 'rk' },
    ],
  },
};
