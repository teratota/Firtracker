import { celebrate } from '../components/MascotCelebration';
import { recordsBrokenBy } from '../progress/records';
import { checkBadges } from './motivation';
import { badgesNeeded, MASCOTS } from '../mascots';
import { getUnlockedBadges } from './motivation';

/**
 * Après une séance : records battus et badges gagnés, à ajouter au message de félicitations.
 * Renvoie un titre plus fort quand un record tombe.
 */
export async function achievementsAfterWorkout(workoutId: number): Promise<{ title?: string; lines: string[] }> {
  const lines: string[] = [];
  let title: string | undefined;
  try {
    const recs = await recordsBrokenBy(workoutId);
    if (recs.length) {
      title = recs.length > 1 ? `${recs.length} nouveaux records ! 🏆` : 'Nouveau record ! 🏆';
      lines.push(...recs.slice(0, 3).map((r) => `🏆 ${r.text}`));
    }
  } catch {
    /* non bloquant */
  }
  lines.push(...(await badgeLines()));
  return { title, lines };
}

async function badgeLines(): Promise<string[]> {
  try {
    const fresh = await checkBadges();
    if (!fresh.length) return [];
    const count = (await getUnlockedBadges()).size;
    const out = fresh.map((b) => `${b.emoji} Badge « ${b.name} »`);
    const newly = MASCOTS.filter((m) => {
      const need = badgesNeeded(m.id);
      return need > count - fresh.length && need <= count;
    });
    if (newly.length) out.push(`🔓 Nouvelle mascotte : ${newly.map((m) => m.name).join(', ')}`);
    return out;
  } catch {
    return [];
  }
}

/** Pour les autres actions (eau, sommeil, pesée…) : fête seulement s'il y a un nouveau badge. */
export async function celebrateNewBadges() {
  const lines = await badgeLines();
  if (lines.length) celebrate({ mood: 'joie', title: 'Badge débloqué ! 🎖️', text: lines.join('\n'), duration: 4200 });
}
