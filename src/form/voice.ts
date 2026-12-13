/** Commandes vocales de la séance (analyse en direct) : reconnaissance des mots-clés, sans dépendance. */
export type VoiceCommand = 'start' | 'pause' | 'resume' | 'stop';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Dernière commande prononcée dans une transcription (on ne regarde que les derniers mots :
 * la transcription s'allonge pendant l'écoute). Les phrases dites par l'appli (« C'est parti »,
 * « objectif atteint », conseils) ne déclenchent rien.
 */
export function parseVoiceCommand(text: string): VoiceCommand | null {
  const words = norm(text).split(' ').filter(Boolean);
  const tail = words.slice(-4).join(' ');
  if (!tail) return null;
  if (/\b(stop|stoppe|arrete|fin de (la )?serie|terminer? la serie|j'ai fini|c'est fini)\b/.test(tail)) return 'stop';
  if (/\b(pause)\b/.test(tail)) return 'pause';
  if (/\b(reprends?|reprendre|reprise|continue|continuer|on reprend)\b/.test(tail)) return 'resume';
  if (/\b(go|demarre|demarrer|demarrage|commence|commencer|lance la serie|top depart|top)\b/.test(tail)) return 'start';
  return null;
}
