import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

export type AmbienceId = 'vagues' | 'pluie' | 'nappe' | 'aucune';

export const AMBIENCES: { id: AmbienceId; label: string }[] = [
  { id: 'vagues', label: '🌊 Vagues' },
  { id: 'pluie', label: '🌧️ Pluie douce' },
  { id: 'nappe', label: '🎶 Nappe' },
  { id: 'aucune', label: 'Aucune' },
];

const FILES: Record<Exclude<AmbienceId, 'aucune'>, number> = {
  vagues: require('../../assets/meditation/ambience/vagues.ogg'),
  pluie: require('../../assets/meditation/ambience/pluie.ogg'),
  nappe: require('../../assets/meditation/ambience/nappe.ogg'),
};

/** Fond sonore en boucle sous la voix, avec fondus d'entrée et de sortie. */
export class Ambience {
  private player: AudioPlayer | null = null;
  private fade: ReturnType<typeof setInterval> | null = null;
  private vol = 0;

  constructor(
    id: AmbienceId,
    private target: number
  ) {
    if (id === 'aucune') return;
    try {
      this.player = createAudioPlayer(FILES[id]);
      this.player.loop = true;
      this.player.volume = 0;
    } catch {
      this.player = null;
    }
  }

  private rampTo(v: number, ms: number, then?: () => void) {
    if (this.fade) clearInterval(this.fade);
    const p = this.player;
    if (!p) return then?.();
    const steps = Math.max(1, Math.round(ms / 100));
    const from = this.vol;
    let i = 0;
    this.fade = setInterval(() => {
      i++;
      this.vol = from + ((v - from) * i) / steps;
      try {
        p.volume = this.vol;
      } catch {
        // libéré
      }
      if (i >= steps) {
        if (this.fade) clearInterval(this.fade);
        this.fade = null;
        then?.();
      }
    }, 100);
  }

  play() {
    try {
      this.player?.play();
    } catch {
      return;
    }
    this.rampTo(this.target, 3000);
  }

  pause() {
    this.rampTo(0, 800, () => {
      try {
        this.player?.pause();
      } catch {
        // libéré
      }
    });
  }

  /** Fondu de fin (fin de séance). */
  fadeOut(ms = 6000) {
    this.rampTo(0, ms, () => {
      try {
        this.player?.pause();
      } catch {
        // libéré
      }
    });
  }

  release() {
    if (this.fade) clearInterval(this.fade);
    try {
      this.player?.remove();
    } catch {
      // déjà libéré
    }
    this.player = null;
  }
}
