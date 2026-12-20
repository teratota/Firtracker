import { BodyTracker } from '../src/fight/bodyPose.ts';

const fail = (m: string) => {
  throw new Error(m);
};

/** Squelette de face, image en miroir (bras gauche à gauche), largeur d'épaules 100 px, buste 145 px. */
const BASE: Record<number, [number, number, number]> = {
  0: [200, 140, -40],
  11: [150, 200, 0],
  12: [250, 200, 0],
  13: [140, 280, 0],
  14: [260, 280, 0],
  15: [140, 355, 0],
  16: [260, 355, 0],
  23: [165, 345, 0],
  24: [235, 345, 0],
  25: [165, 470, 0],
  26: [235, 470, 0],
  27: [165, 590, 0],
  28: [235, 590, 0],
};
function pts(over: Record<number, [number, number, number]> = {}, shift: [number, number] = [0, 0]) {
  const out: number[] = [];
  for (let i = 0; i < 33; i++) {
    const p = over[i] ?? BASE[i] ?? [200, 300, 0];
    out.push(p[0] + shift[0], p[1] + shift[1], p[2], 0.99);
  }
  return out;
}

// Bras le long du corps : directions vers le bas, presque pas d'avancée.
{
  const b = new BodyTracker().push(pts())!;
  const u = b.arms.L!.upper;
  if (!(u.y < -0.9)) fail('bras le long du corps : ' + JSON.stringify(u));
  if (!(b.legs.L!.shin.y < -0.9)) fail('jambe');
}

// Bras gauche tendu sur le côté (vers la gauche de l'image) : x local positif (sa gauche).
{
  const b = new BodyTracker().push(pts({ 13: [70, 200, 0], 15: [-5, 200, 0] }))!;
  if (!(b.arms.L!.upper.x > 0.9 && b.arms.L!.fore.x > 0.9)) fail('bras sur le côté : ' + JSON.stringify(b.arms.L));
}

// Bras gauche tendu vers la caméra : très raccourci à l'image → pointe vers l'avant (+z).
{
  const t = new BodyTracker();
  t.push(pts());
  const b = t.push(pts({ 13: [155, 210, -60], 15: [160, 215, -120] }))!;
  if (!(b.arms.L!.upper.z > 0.9 && b.arms.L!.fore.z > 0.9)) fail('bras vers la caméra : ' + JSON.stringify(b.arms.L));
}

// Longueur apprise : un bras vu plus long que le défaut relève la référence.
{
  const t = new BodyTracker();
  t.push(pts({ 13: [60, 200, 0], 15: [-40, 200, 0] }));
  const b = t.push(pts({ 13: [110, 200, -40], 15: [60, 200, -80] }))!;
  // 2D = 0,4 au lieu d'une longueur apprise de 0,9 : avance nette.
  if (!(b.arms.L!.upper.z > 0.6)) fail('longueur apprise : ' + JSON.stringify(b.arms.L!.upper));
}

// Se baisser : descente positive ; se décaler vers la gauche de l'image = vers sa gauche.
{
  const t = new BodyTracker();
  for (let i = 0; i < 10; i++) t.push(pts());
  const d = t.push(pts({}, [0, 60]))!;
  if (!(d.drop > 0.15)) fail('baisse : ' + d.drop);
  const s = t.push(pts({}, [-50, 0]))!;
  if (!(s.shift > 0.1)) fail('décalage : ' + s.shift);
}

// Rotation du buste : épaule droite plus proche de la caméra → yaw > 0.
{
  const b = new BodyTracker().push(pts({ 11: [150, 200, 40], 12: [250, 200, -40] }))!;
  if (!(b.yaw > 0.2)) fail('rotation : ' + b.yaw);
}

// Tête tournée vers sa droite (nez vers la droite de l'image), mains et pieds orientés.
{
  const b = new BodyTracker().push(
    pts({ 0: [214, 150, -40], 7: [180, 145, 0], 8: [220, 145, 0], 17: [140, 380, 0], 19: [140, 385, 0], 29: [165, 595, 10], 31: [165, 600, -40] }),
  )!;
  if (!(b.head && b.head.yaw > 0.3)) fail('tête : ' + JSON.stringify(b.head));
  if (!(b.hands.L && b.hands.L.y < -0.5)) fail('main : ' + JSON.stringify(b.hands.L));
  if (!(b.feet.L && b.feet.L.z > 0.8)) fail('pied : ' + JSON.stringify(b.feet.L));
}

// De profil, les épaules se rapprochent à l'image : l'échelle suit la hauteur du buste, le bras pendant reste vers le bas.
{
  const b = new BodyTracker().push(pts({ 11: [185, 200, 0], 12: [215, 200, 0], 13: [180, 280, 0], 15: [180, 355, 0] }))!;
  if (!(b.arms.L!.upper.y < -0.9)) fail('profil : ' + JSON.stringify(b.arms.L!.upper));
}

// Avant/arrière stable : un petit bruit sur z ne fait pas basculer le bras vers l'arrière.
{
  const t = new BodyTracker();
  let flips = 0;
  let prev = 1;
  for (let i = 0; i < 40; i++) {
    const noise = i % 2 ? 12 : -12;
    const b = t.push(pts({ 13: [150, 240, -20 + noise], 15: [155, 230, -60 - noise] }), i * 33)!;
    const sgn = Math.sign(b.arms.L!.fore.z);
    if (sgn !== prev) flips++;
    prev = sgn;
  }
  if (flips > 0) fail('bascule avant/arrière : ' + flips);
}

// Lissage : un point qui saute une seule image ne fait pas sauter le bras.
{
  const t = new BodyTracker();
  for (let i = 0; i < 20; i++) t.push(pts(), i * 33);
  const b = t.push(pts({ 15: [60, 355, 0] }), 20 * 33)!;
  if (!(b.arms.L!.fore.x < 0.6)) fail('saut non lissé : ' + JSON.stringify(b.arms.L!.fore));
}

// Garde : coude bas, poing au menton → le coude reste plié (angle entre bras et avant-bras).
{
  const b = new BodyTracker().push(pts({ 13: [135, 275, -10], 15: [170, 165, -40] }))!;
  const u = b.arms.L!.upper;
  const f = b.arms.L!.fore;
  const cos = u.x * f.x + u.y * f.y + u.z * f.z;
  if (!(cos < 0)) fail('coude pas plié en garde : ' + cos.toFixed(2));
}

// Genou plié (genou en avant à l'image : cuisse et tibia raccourcis) → tibia vers l'arrière.
{
  const b = new BodyTracker().push(pts({ 25: [165, 420, -40], 27: [165, 500, 0] }))!;
  const l = b.legs.L!;
  if (!(l.thigh.z > 0.3 && l.shin.z < -0.3)) fail('genou : ' + JSON.stringify(l));
}

// Personne / épaules invisibles : null.
if (new BodyTracker().push([]) !== null) fail('vide');

console.log('test-body OK');
