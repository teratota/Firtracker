/**
 * Saisie vocale des repas : « 150 g de riz, un steak haché et une pomme »
 * → [{ food: 'riz', grams: 150 }, { food: 'steak haché', grams: 100 }, { food: 'pomme', grams: 150 }].
 * Sans dépendance (testé par scripts/test-voice.ts).
 */

export interface SpokenItem {
  /** Texte de l'aliment, sans quantité (« steak haché »). */
  food: string;
  grams: number;
  /** Quantité telle que comprise (« 2 tranches »), pour l'affichage. */
  said: string;
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100, deux_cents: 200,
  demi: 0.5, demie: 0.5, quelques: 3,
};

/** Grammes par unité (cuillère, verre…) ; « g » et « kg » sont gérés à part. */
const UNITS: { re: RegExp; grams: number; label: string }[] = [
  { re: /^(cuill[eè]res?|c\.?) (a|à) soupe$/, grams: 15, label: 'c. à soupe' },
  { re: /^(cuill[eè]res?|c\.?) (a|à) caf[eé]$/, grams: 5, label: 'c. à café' },
  { re: /^tranches?$/, grams: 30, label: 'tranche' },
  { re: /^bols?$/, grams: 250, label: 'bol' },
  { re: /^verres?$/, grams: 200, label: 'verre' },
  { re: /^tasses?$/, grams: 200, label: 'tasse' },
  { re: /^assiettes?$/, grams: 300, label: 'assiette' },
  { re: /^portions?$/, grams: 150, label: 'portion' },
  { re: /^parts?$/, grams: 120, label: 'part' },
  { re: /^poign[eé]es?$/, grams: 30, label: 'poignée' },
  { re: /^pots?$/, grams: 125, label: 'pot' },
  { re: /^carr[eé]s?$/, grams: 5, label: 'carré' },
  { re: /^morceaux?$/, grams: 30, label: 'morceau' },
  { re: /^canettes?$/, grams: 330, label: 'canette' },
  { re: /^bouteilles?$/, grams: 500, label: 'bouteille' },
];

/** Poids d'une pièce pour les aliments comptés à l'unité (« deux œufs », « une banane »). */
const PIECES: [RegExp, number][] = [
  [/^(oeuf|œuf)/, 55],
  [/^pomme de terre/, 150],
  [/^pomme/, 150],
  [/^banane/, 120],
  [/^orange/, 150],
  [/^kiwi/, 80],
  [/^poire/, 160],
  [/^p[eê]che/, 150],
  [/^cl[eé]mentine|^mandarine/, 70],
  [/^abricot/, 45],
  [/^tomate/, 120],
  [/^avocat/, 150],
  [/^yaourt|^yogourt/, 125],
  [/^petit[- ]suisse/, 60],
  [/^steak/, 100],
  [/^escalope/, 120],
  [/^filet/, 130],
  [/^saucisse/, 70],
  [/^croissant/, 60],
  [/^pain au chocolat/, 65],
  [/^baguette/, 250],
  [/^biscotte/, 10],
  [/^biscuit|^g[aâ]teau sec/, 10],
  [/^cookie/, 25],
  [/^barre/, 40],
  [/^crêpe|^crepe/, 60],
  [/^pizza/, 400],
  [/^sandwich/, 250],
  [/^burger|^hamburger/, 220],
  [/^cr[oô]que/, 180],
];

const SEPARATORS = /\s*(?:,|;|\bet\b|\bavec\b|\bpuis\b|\bplus\b|\+)\s*/;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

function parseNumber(tok: string): number | null {
  const t = tok.replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return NUMBER_WORDS[tok] ?? null;
}

function pieceGrams(food: string): number {
  for (const [re, g] of PIECES) if (re.test(food)) return g;
  return 100;
}

const stripArticle = (s: string) => s.replace(/^(de la |de l'|des |du |de |d'|la |le |les |l')/, '').trim();

export function parseSpokenMeal(text: string): SpokenItem[] {
  const out: SpokenItem[] = [];
  const cleaned = norm(text)
    .replace(/(^|\s)(j'ai mang[eé]|j'ai bu|il y avait|au (petit[- ]d[eé]j(euner)?|d[eé]jeuner|d[iî]ner|go[uû]ter))(?=\s|$)/g, ' ')
    .replace(/(\d)\s*(g|gr|kg|ml|cl|l)\b/g, '$1 $2')
    .replace(/\bdeux cents?\b/g, '200')
    .replace(/\btrois cents?\b/g, '300');
  for (const raw of cleaned.split(SEPARATORS)) {
    let part = raw.trim();
    if (!part) continue;
    const toks = part.split(' ');
    let qty: number | null = null;
    let i = 0;
    const n = parseNumber(toks[0]);
    if (n !== null) {
      qty = n;
      i = 1;
      // « un demi », « une demie baguette »
      if (toks[1] === 'demi' || toks[1] === 'demie') {
        qty = n * 0.5;
        i = 2;
      }
    }
    let grams: number | null = null;
    let said = '';
    const rest = toks.slice(i).join(' ');
    const unitMatch = rest.match(/^(g|gr|grammes?|kg|kilos?|ml|cl|l|litres?)\b\s*/);
    if (qty !== null && unitMatch) {
      const u = unitMatch[1];
      const k = /^(kg|kilo)/.test(u) ? 1000 : u === 'cl' ? 10 : /^(l|litre)/.test(u) ? 1000 : 1;
      grams = qty * k;
      said = `${qty} ${u}`;
      part = rest.slice(unitMatch[0].length);
    } else {
      // Unité « ménagère » : « 2 tranches de pain », « un bol de soupe ».
      const words = rest.split(' ');
      let matched = false;
      for (let w = Math.min(4, words.length); w >= 1 && !matched; w--) {
        const cand = words.slice(0, w).join(' ');
        const unit = UNITS.find((u) => u.re.test(cand));
        if (unit) {
          const q = qty ?? 1;
          grams = q * unit.grams;
          said = `${q} ${unit.label}${q > 1 ? 's' : ''}`;
          part = words.slice(w).join(' ');
          matched = true;
        }
      }
      if (!matched) part = rest;
    }
    const food = stripArticle(part.replace(/^(de |d')/, ''));
    if (!food || food.length < 2) continue;
    if (grams === null) {
      const q = qty ?? 1;
      grams = q * pieceGrams(food);
      said = qty !== null ? `${q}` : '1 portion';
    }
    out.push({ food, grams: Math.round(grams), said });
  }
  return out;
}
