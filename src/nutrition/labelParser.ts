/**
 * Lecture d'un tableau de valeurs nutritionnelles à partir des mots reconnus par l'OCR (avec positions).
 * Reconstitue les lignes du tableau, repère la colonne « 100 g » et associe chaque nutriment à sa valeur.
 * Fichier sans dépendance React Native (testable avec Node).
 */

export interface OcrWord {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type LabelKey =
  | 'kcal'
  | 'prot'
  | 'gluc'
  | 'sucres'
  | 'lip'
  | 'ags'
  | 'fibres'
  | 'sel'
  | 'calcium'
  | 'fer'
  | 'magnesium'
  | 'potassium'
  | 'vitC'
  | 'vitD';

export interface ParsedLabel {
  /** Valeurs pour 100 g (ou 100 ml). */
  per100: Partial<Record<LabelKey, number>>;
  /** Taille de portion détectée (g), si indiquée sur l'emballage. */
  portionG: number | null;
  /** true si la colonne « 100 g » a été repérée. */
  found100Column: boolean;
  warnings: string[];
  /** Lignes reconstituées (pour affichage/débogage). */
  rows: string[];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe');

interface W extends OcrWord {
  cx: number;
  cy: number;
  h: number;
}

/**
 * Regroupe les mots en lignes horizontales (même hauteur à ± ½ hauteur de mot).
 * `angleDeg` : inclinaison du texte (sens horaire positif, fournie par l'OCR) — les positions sont
 * redressées avant le regroupement pour qu'une photo un peu penchée reste lisible.
 */
function buildRows(words: OcrWord[], angleDeg: number): W[][] {
  const slope = Math.tan((angleDeg * Math.PI) / 180);
  const ws: W[] = words
    .filter((w) => w.text.trim())
    .map((w) => {
      const cx = (w.left + w.right) / 2;
      return { ...w, cx, cy: (w.top + w.bottom) / 2 - cx * slope, h: Math.max(1, w.bottom - w.top) };
    });
  if (ws.length === 0) return [];
  const heights = ws.map((w) => w.h).sort((a, b) => a - b);
  const medH = heights[Math.floor(heights.length / 2)];

  // 1) Lignes formées par les mots sans chiffre (libellés), tolérance serrée : sur un tableau dense
  //    (lignes espacées de moins d'une hauteur de mot), un regroupement large fusionnerait deux lignes.
  const tol = medH * 0.45;
  const isNum = (w: W) => /\d/.test(w.text);
  const lines: { cy: number; words: W[] }[] = [];
  for (const w of ws.filter((x) => !isNum(x)).sort((a, b) => a.cy - b.cy)) {
    let best: { cy: number; words: W[] } | null = null;
    for (const l of lines) if (Math.abs(l.cy - w.cy) <= tol && (!best || Math.abs(l.cy - w.cy) < Math.abs(best.cy - w.cy))) best = l;
    if (best) {
      best.words.push(w);
      best.cy = best.words.reduce((sum, x) => sum + x.cy, 0) / best.words.length;
    } else lines.push({ cy: w.cy, words: [w] });
  }
  // 2) Chaque nombre rejoint la ligne la plus proche (sinon une ligne de nombres seuls).
  for (const w of ws.filter(isNum).sort((a, b) => a.cy - b.cy)) {
    let best: { cy: number; words: W[] } | null = null;
    for (const l of lines) if (!best || Math.abs(l.cy - w.cy) < Math.abs(best.cy - w.cy)) best = l;
    if (best && Math.abs(best.cy - w.cy) <= medH * 0.8) best.words.push(w);
    else lines.push({ cy: w.cy, words: [w] });
  }
  return lines.sort((a, b) => a.cy - b.cy).map((r) => r.words.sort((a, b) => a.left - b.left));
}

interface NumTok {
  value: number;
  unit: string;
  cx: number;
  lessThan: boolean;
  inParens: boolean;
  /** Le nombre lu contient une virgule/un point (sinon une virgule a pu être perdue par l'OCR). */
  hadDecimal: boolean;
}

const UNIT_RX = /^(kcal|kj|mg|µg|ug|mcg|g|ml|%)/;

/** Valeur numérique « brute » d'un mot (sans unité ni symbole), ou null. */
function bareNumber(text: string): string | null {
  const m = norm(text).match(/^[<≤(]?(\d+(?:[.,]\d+)?)\)?$/);
  return m ? m[1] : null;
}

/**
 * Extrait les nombres d'une ligne avec leur unité et leur position.
 * `g9` : l'OCR a lu les « g » collés aux nombres comme des « 9 » (« 4,5g » → « 459 ») ; on les reconvertit.
 */
function numbers(row: W[], g9 = false): NumTok[] {
  const out: NumTok[] = [];
  let parens = 0;
  for (let i = 0; i < row.length; i++) {
    // Confusions OCR courantes dans les nombres : O → 0, l/I → 1 (entre chiffres).
    let raw = row[i].text
      .replace(/(?<=[\d,.])[oO]|[oO](?=[\d,.])/g, '0')
      .replace(/(?<=\d)[lI]|[lI](?=[,.]\d)/g, '1')
      .replace(/(?<=\d)[sS](?=\s|$|[,.]|k)|^[sS](?=\d)/g, '5');
    if (g9 && bareNumber(raw) !== null && /\d9\)?$/.test(raw)) raw = raw.replace(/9(\)?)$/, 'g$1');
    const t = norm(raw);
    const opens = (t.match(/\(/g) ?? []).length;
    const closes = (t.match(/\)/g) ?? []).length;
    const m = t.match(/(<|≤)?\s*(\d+(?:[.,]\d+)?)\s*([a-zµ%]*)/);
    if (m) {
      let unit = m[3];
      if (!unit && row[i + 1]) {
        const next = norm(row[i + 1].text).replace(/[()*]/g, '');
        const um = next.match(UNIT_RX);
        if (um) unit = um[1];
      }
      const um = unit.match(UNIT_RX);
      out.push({
        value: parseFloat(m[2].replace(',', '.')),
        unit: um ? um[1].replace('ug', 'µg').replace('mcg', 'µg') : '',
        cx: row[i].cx,
        lessThan: !!m[1],
        inParens: parens > 0 || t.trim().startsWith('('),
        hadDecimal: /[.,]/.test(m[2]),
      });
    }
    parens += opens - closes;
    if (parens < 0) parens = 0;
  }
  return out;
}

interface Rule {
  key: LabelKey;
  rx: RegExp;
  not?: RegExp;
  units: string[];
}

const RULES: Rule[] = [
  { key: 'ags', rx: /satur/, units: ['g', ''] },
  { key: 'sucres', rx: /sucre|sugar/, units: ['g', ''] },
  { key: 'lip', rx: /matieres? grasses|lipides|graisses|\bfat\b|fats/, not: /satur/, units: ['g', ''] },
  { key: 'gluc', rx: /glucides|carbohydrate|hydrates de carbone/, not: /sucre/, units: ['g', ''] },
  { key: 'fibres', rx: /fibre/, units: ['g', ''] },
  { key: 'prot', rx: /proteine|protein/, units: ['g', ''] },
  { key: 'sel', rx: /^\W*sel\b|\bsel\b|\bsalt\b/, units: ['g', ''] },
  { key: 'calcium', rx: /calcium/, units: ['mg'] },
  { key: 'fer', rx: /^\W*fer\b|\biron\b/, units: ['mg'] },
  { key: 'magnesium', rx: /magnesium/, units: ['mg'] },
  { key: 'potassium', rx: /potassium/, units: ['mg'] },
  { key: 'vitC', rx: /vitamine c\b|vitamin c\b/, units: ['mg'] },
  { key: 'vitD', rx: /vitamine d\b|vitamin d\b/, units: ['µg'] },
];

export function parseNutritionLabel(words: OcrWord[], angleDeg = 0): ParsedLabel {
  const rows = buildRows(words, Number.isFinite(angleDeg) ? angleDeg : 0);
  const rowText = rows.map((r) => r.map((w) => w.text).join(' '));
  const rowNorm = rowText.map(norm);
  const warnings: string[] = [];

  // Détection du défaut OCR « g » → « 9 » : dans les lignes de nutriments, la plupart des nombres sans
  // unité se terminent par 9 (« 0,39 », « 459 », « 169 »…).
  const nutrientRowIdx = rowNorm
    .map((t, i) => (RULES.some((r) => r.rx.test(t)) ? i : -1))
    .filter((i) => i >= 0);
  let unitless = 0;
  let ending9 = 0;
  for (const i of nutrientRowIdx) {
    for (const w of rows[i]) {
      const b = bareNumber(w.text);
      if (b === null) continue;
      unitless++;
      if (/\d9$/.test(b)) ending9++;
    }
  }
  const g9 = unitless >= 4 && ending9 / unitless >= 0.6;
  if (g9) warnings.push('Unités « g » mal lues (prises pour des 9) : corrigées automatiquement, vérifie les valeurs.');

  // En-tête du tableau (lignes au-dessus du premier nutriment) : colonne « 100 g » et colonne portion.
  // L'OCR lit souvent le « g » de « 100g » comme 9 ou 8 (« 1009 », « 1008 »).
  const energyRow = rowNorm.findIndex((t) => /energ/.test(t));
  const firstNutrient = Math.min(rows.length, ...nutrientRowIdx, energyRow >= 0 ? energyRow : rows.length);
  let x100: number | null = null;
  let headerPortion: { g: number; cx: number } | null = null;
  for (let r = 0; r < rows.length && x100 === null; r++) {
    const row = rows[r];
    const isHeader = r < firstNutrient || /valeur|nutrition|pour/.test(rowNorm[r]);
    for (let i = 0; i < row.length; i++) {
      const compact = norm(row[i].text).replace(/\s/g, '');
      const next = row[i + 1] ? norm(row[i + 1].text) : '';
      const ok =
        /^(pour)?100(g|ml)$/.test(compact) ||
        (isHeader && /^100[98]$/.test(compact)) ||
        (compact === '100' && /^(g|ml)\b/.test(next));
      if (!ok) continue;
      x100 = row[i].cx;
      // Colonne portion dans l'en-tête : « 25g », « 30 g », « 1 portion (40 g) »…
      for (let j = i + 1; j < row.length; j++) {
        const t = norm(row[j].text).replace(/[()]/g, '');
        const m = t.match(/^(\d+(?:[.,]\d+)?)(g|ml|9)?$/);
        if (m) {
          const unitOk = !!m[2] || /^(g|ml)\b/.test(row[j + 1] ? norm(row[j + 1].text) : '');
          const g = parseFloat(m[1].replace(',', '.'));
          if (unitOk && g >= 5 && g <= 500 && g !== 100) {
            headerPortion = { g, cx: row[j].cx };
            break;
          }
        }
      }
      break;
    }
  }

  const found100Header = x100 !== null;

  // Sans en-tête lisible : la colonne « 100 g » est la plus à gauche des valeurs des lignes de nutriments.
  if (x100 === null) {
    const lefts = nutrientRowIdx
      .map((i) => numbers(rows[i], g9).filter((n) => n.unit !== '%' && !n.inParens))
      .filter((ns) => ns.length >= 2)
      .map((ns) => Math.min(...ns.map((n) => n.cx)))
      .sort((a, b) => a - b);
    if (lefts.length >= 2) x100 = lefts[Math.floor(lefts.length / 2)];
  }

  // Portion : « portion de 25 g », « par portion (30 g) », « 1 portion = 40 g ».
  let portionG: number | null = null;
  const all = rowNorm.join(' \n ');
  const pm = all.match(/portion\D{0,12}?(\d+(?:[.,]\d+)?)\s*(g|ml)\b/);
  if (pm) portionG = parseFloat(pm[1].replace(',', '.'));
  // La portion lue dans l'en-tête de colonne est plus fiable que la phrase (« 25g » lu « 2g »).
  if (headerPortion) portionG = headerPortion.g;

  const per100: ParsedLabel['per100'] = {};
  const factor = portionG && portionG > 0 ? 100 / portionG : null;

  // Colonne « portion » : centre de l'en-tête « portion de 25 g », sinon colonne la plus à droite des valeurs.
  let xPor: number | null = headerPortion ? headerPortion.cx : null;
  for (const row of xPor === null ? rows : []) {
    const k = row.findIndex((w) => /^portion/.test(norm(w.text)));
    if (k >= 0) {
      const span = row.slice(k, Math.min(row.length, k + 5));
      xPor = (span[0].left + span[span.length - 1].right) / 2;
      break;
    }
  }
  if (xPor === null && x100 !== null) {
    const rights = nutrientRowIdx
      .map((i) => numbers(rows[i], g9).filter((n) => n.unit !== '%' && !n.inParens))
      .filter((ns) => ns.length >= 2)
      .map((ns) => Math.max(...ns.map((n) => n.cx)))
      .sort((a, b) => a - b);
    if (rights.length >= 2) {
      const med = rights[Math.floor(rights.length / 2)];
      if (Math.abs(med - x100) > 40) xPor = med;
    }
  }

  /** Sépare les valeurs d'une ligne entre colonne 100 g et colonne portion. */
  const split = (cands: NumTok[]): { v100?: NumTok; vPor?: NumTok } => {
    const list = cands.filter((c) => c.unit !== '%' && !c.inParens);
    const pool = list.length ? list : cands.filter((c) => c.unit !== '%');
    if (pool.length === 0) return {};
    if (x100 === null) return { v100: pool[0] };
    if (xPor === null) return { v100: [...pool].sort((a, b) => Math.abs(a.cx - x100!) - Math.abs(b.cx - x100!))[0] };
    const in100 = pool.filter((c) => Math.abs(c.cx - x100!) <= Math.abs(c.cx - xPor!));
    const inPor = pool.filter((c) => Math.abs(c.cx - xPor!) < Math.abs(c.cx - x100!));
    const near = (arr: NumTok[], x: number) => [...arr].sort((a, b) => Math.abs(a.cx - x) - Math.abs(b.cx - x))[0];
    return { v100: in100.length ? near(in100, x100) : undefined, vPor: inPor.length ? near(inPor, xPor) : undefined };
  };

  // Lectures possibles d'un nombre dont la virgule a pu disparaître (« 45 » pour « 4,5 »).
  const variants = (n: NumTok) => (n.hadDecimal ? [n.value] : [n.value, n.value / 10, n.value / 100]);

  interface Cand {
    value: number;
    score: number;
    /** 'read' = lu tel quel, 'fixed' = virgule restaurée, 'portion' = calculé depuis la portion, 'raw' = incohérent */
    kind: 'read' | 'fixed' | 'portion' | 'raw';
  }

  /** Lectures plausibles de la valeur pour 100 g (meilleure d'abord), recoupées avec la colonne portion. */
  const candidates = ({ v100, vPor }: { v100?: NumTok; vPor?: NumTok }, dec: number): Cand[] => {
    const round = (x: number) => Math.round(x * 10 ** dec) / 10 ** dec;
    if (v100 && vPor && factor) {
      const out: Cand[] = [];
      variants(v100).forEach((a, ia) =>
        variants(vPor).forEach((b, ib) => {
          const expected = (vPor.lessThan ? b / 2 : b) * factor;
          const diff = Math.abs(a - expected);
          const err = diff / Math.max(a, expected, 0.1);
          if (err > 0.35 && diff > 0.15) return;
          out.push({ value: v100.lessThan ? 0 : round(a), score: err + 0.04 * (ia + ib), kind: ia > 0 ? 'fixed' : 'read' });
        })
      );
      out.sort((x, y) => x.score - y.score);
      const uniq = out.filter((c, i) => out.findIndex((o) => o.value === c.value) === i);
      if (uniq.length) return uniq;
      return [{ value: v100.lessThan ? 0 : v100.value, score: 1, kind: 'raw' }];
    }
    if (v100) {
      const vs = variants(v100).map((a, i) => ({ value: v100.lessThan ? 0 : round(a), score: 0.3 * i, kind: (i ? 'fixed' : 'read') as Cand['kind'] }));
      return vs;
    }
    if (vPor && factor) {
      return variants(vPor).map((b, i) => ({
        value: round((vPor.lessThan ? b / 2 : b) * factor),
        score: 0.5 + 0.3 * i,
        kind: 'portion' as const,
      }));
    }
    return [];
  };

  const cands: Partial<Record<LabelKey, Cand[]>> = {};

  // Énergie : kcal (ligne « énergie » et voisines, ou toute ligne contenant « kcal »), sinon kJ.
  const energyIdx = rowNorm.findIndex((t) => /energ/.test(t));
  const kcalToks: NumTok[] = [];
  const kjToks: NumTok[] = [];
  rows.forEach((row, i) => {
    const near = energyIdx >= 0 && Math.abs(i - energyIdx) <= 1;
    if (!near && !/kcal|kj/.test(rowNorm[i])) return;
    for (const n of numbers(row, g9)) {
      if (n.unit === 'kcal') kcalToks.push(n);
      else if (n.unit === 'kj') kjToks.push(n);
    }
  });
  const kc = candidates(split(kcalToks), 0);
  if (kc.length) cands.kcal = kc;
  else {
    const kj = candidates(split(kjToks), 0);
    if (kj.length) cands.kcal = kj.map((c) => ({ ...c, value: Math.round(c.value / 4.184) }));
  }

  // Autres nutriments : libellé reconnu sur la ligne, valeurs réparties entre les colonnes.
  const DEC: Partial<Record<LabelKey, number>> = { sel: 2, calcium: 0, magnesium: 0, potassium: 0 };
  rows.forEach((row, i) => {
    const t = rowNorm[i];
    for (const rule of RULES) {
      if (cands[rule.key]) continue;
      if (!rule.rx.test(t) || (rule.not && rule.not.test(t))) continue;
      let toks = numbers(row, g9).filter((n) => rule.units.includes(n.unit));
      // Libellé sur une ligne et valeurs décalées juste en dessous (tableaux à 2 lignes).
      if (toks.length === 0 && rows[i + 1] && !RULES.some((r) => r.rx.test(rowNorm[i + 1]))) {
        toks = numbers(rows[i + 1], g9).filter((n) => rule.units.includes(n.unit));
      }
      const c = candidates(split(toks), DEC[rule.key] ?? 1);
      if (c.length) cands[rule.key] = c;
      break; // une ligne = un nutriment
    }
  });

  // Choix global : la combinaison la plus cohérente (sucres ≤ glucides, AGS ≤ lipides,
  // énergie ≈ 4×protéines + 4×glucides + 9×lipides + 2×fibres), parmi les 3 meilleures lectures de chaque.
  const top = (k: LabelKey) => (cands[k] ?? []).slice(0, 3);
  const opt = (k: LabelKey) => (top(k).length ? top(k) : [undefined]);
  let bestCombo: { score: number; pick: Partial<Record<LabelKey, Cand>> } | null = null;
  for (const p of opt('prot'))
    for (const g of opt('gluc'))
      for (const l of opt('lip'))
        for (const su of opt('sucres'))
          for (const ag of opt('ags'))
            for (const k of opt('kcal')) {
              let score = [p, g, l, su, ag, k].reduce((acc, c) => acc + (c ? c.score : 0), 0);
              if (su && g && su.value > g.value + 0.05) score += 2;
              if (ag && l && ag.value > l.value + 0.05) score += 2;
              if (k && p && g && l) {
                const est = p.value * 4 + g.value * 4 + l.value * 9 + (cands.fibres?.[0]?.value ?? 0) * 2;
                if (est > 0 || k.value > 0) score += (2 * Math.abs(est - k.value)) / Math.max(est, k.value, 20);
              }
              if (!bestCombo || score < bestCombo.score)
                bestCombo = { score, pick: { prot: p, gluc: g, lip: l, sucres: su, ags: ag, kcal: k } };
            }
  const chosen: Partial<Record<LabelKey, Cand>> = {};
  for (const k of Object.keys(cands) as LabelKey[]) chosen[k] = cands[k]![0];
  if (bestCombo) for (const [k, c] of Object.entries(bestCombo.pick)) if (c) chosen[k as LabelKey] = c;

  let repaired = 0;
  let fromPortion = 0;
  let inconsistent = 0;
  for (const [k, c] of Object.entries(chosen) as [LabelKey, Cand][]) {
    per100[k] = c.value;
    if (c.kind === 'fixed') repaired++;
    else if (c.kind === 'portion') fromPortion++;
    else if (c.kind === 'raw') inconsistent++;
  }

  if (repaired) warnings.push(`${repaired} valeur(s) corrigée(s) (virgule mal lue) en recoupant les colonnes : vérifie-les.`);
  if (fromPortion) warnings.push(`${fromPortion} valeur(s) illisible(s) pour 100 g, calculée(s) depuis la portion : à vérifier.`);
  if (inconsistent) warnings.push(`${inconsistent} valeur(s) incohérente(s) entre 100 g et portion : à vérifier.`);

  // Contrôles de cohérence.
  if (!found100Header && x100 === null)
    warnings.push('Colonne « 100 g » non repérée : vérifie que les valeurs sont bien pour 100 g.');
  if (per100.sucres !== undefined && per100.gluc !== undefined && per100.sucres > per100.gluc + 0.05)
    warnings.push('Sucres supérieurs aux glucides : à vérifier.');
  if (per100.ags !== undefined && per100.lip !== undefined && per100.ags > per100.lip + 0.05)
    warnings.push('Acides gras saturés supérieurs aux lipides : à vérifier.');
  if (per100.kcal !== undefined && per100.prot !== undefined && per100.gluc !== undefined && per100.lip !== undefined) {
    const est = per100.prot * 4 + per100.gluc * 4 + per100.lip * 9 + (per100.fibres ?? 0) * 2;
    if (est > 20 && Math.abs(est - per100.kcal) / est > 0.25)
      warnings.push(`Énergie lue (${per100.kcal} kcal) éloignée du calcul par les macros (${Math.round(est)} kcal) : à vérifier.`);
  }
  const found = Object.keys(per100).length;
  if (found < 3) warnings.push('Peu de valeurs lues : reprends la photo bien à plat, nette et sans reflet.');

  return { per100, portionG, found100Column: found100Header || x100 !== null, warnings, rows: rowText };
}
