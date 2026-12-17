/**
 * Choix de la voix de synthèse pour le mode détente : on classe les voix françaises du téléphone
 * (haute qualité et hors ligne d'abord). Sans dépendance (testé par scripts/test-meditation.ts).
 */

export interface VoiceInfo {
  identifier: string;
  name: string;
  quality: string; // 'Default' | 'Enhanced'
  language: string;
}

const isFrench = (v: VoiceInfo) => /^fra?([-_]|$)/i.test(v.language);
const isFrance = (v: VoiceInfo) => /^fra?[-_](fr|fra)$/i.test(v.language);
const isNetwork = (v: VoiceInfo) => /network|online|cloud/i.test(v.identifier);
/** Voix « langue seule » de Google (fr-FR-language) : souvent la plus robotique. */
const isGeneric = (v: VoiceInfo) => /-language$/i.test(v.identifier);

function score(v: VoiceInfo): number {
  return (
    (v.quality === 'Enhanced' ? 8 : 0) +
    (isFrance(v) ? 4 : 0) +
    (!isNetwork(v) ? 2 : 0) + // hors ligne : pas de coupure sans réseau
    (!isGeneric(v) ? 1 : 0)
  );
}

/** Voix françaises triées de la meilleure à la moins bonne. */
export function rankFrenchVoices(voices: VoiceInfo[]): VoiceInfo[] {
  return voices.filter(isFrench).sort((a, b) => score(b) - score(a) || a.identifier.localeCompare(b.identifier));
}

/** Voix à utiliser : celle choisie si elle existe encore, sinon la meilleure. */
export function pickVoice(voices: VoiceInfo[], chosen?: string): string | undefined {
  if (chosen && voices.some((v) => v.identifier === chosen)) return chosen;
  return rankFrenchVoices(voices)[0]?.identifier;
}

/** Libellé lisible : « Voix 3 · haute qualité · hors ligne (Canada) ». */
export function voiceLabel(v: VoiceInfo, index: number): string {
  const parts = [`Voix ${index + 1}`];
  if (v.quality === 'Enhanced') parts.push('haute qualité');
  parts.push(isNetwork(v) ? 'en ligne' : 'hors ligne');
  const region = /[-_](ca|can)$/i.test(v.language) ? ' (Canada)' : /[-_](be|bel)$/i.test(v.language) ? ' (Belgique)' : /[-_](ch|che)$/i.test(v.language) ? ' (Suisse)' : '';
  return parts.join(' · ') + region;
}
