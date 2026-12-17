import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { AUDIO_INDEX } from './audioIndex';
import { AUDIO_FILES } from './audioFiles';

/** Une phrase a-t-elle une piste enregistrée (voix neuronale) ? */
export function hasRecording(text: string): boolean {
  const a = AUDIO_INDEX[text];
  return !!a && AUDIO_FILES[a.file] != null;
}

/**
 * Narrateur du mode détente : joue les pistes pré-enregistrées (voix neuronale, naturelle) à la suite,
 * sans chevauchement ; une phrase sans piste (ou si on préfère la voix du téléphone) passe par la synthèse vocale.
 */
export class Narrator {
  private player: AudioPlayer | null = null;
  private sub: { remove: () => void } | null = null;
  private queue: { src: number; seconds: number }[] = [];
  private busy = false;
  private watchdog: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private recorded: boolean,
    private tts: Speech.SpeechOptions
  ) {
    if (recorded) {
      // La musique d'une autre appli baisse pendant que la voix parle, sans s'arrêter.
      setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => undefined);
    }
  }

  say(text: string) {
    const a = this.recorded ? AUDIO_INDEX[text] : undefined;
    const src = a ? AUDIO_FILES[a.file] : undefined;
    if (!a || src == null) {
      Speech.speak(text, this.tts);
      return;
    }
    this.queue.push({ src, seconds: a.seconds });
    if (!this.busy) this.next();
  }

  private next() {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = null;
    const item = this.queue.shift();
    if (!item) {
      this.busy = false;
      return;
    }
    this.busy = true;
    try {
      if (!this.player) {
        this.player = createAudioPlayer(item.src);
        this.sub = this.player.addListener('playbackStatusUpdate', (s) => {
          if (s.didJustFinish) this.next();
        });
      } else {
        this.player.replace(item.src);
      }
      this.player.play();
    } catch {
      // Lecture impossible : on passe à la suite plutôt que de rester muet.
    }
    // Filet de sécurité : si la fin de piste n'est jamais signalée, on enchaîne quand même.
    this.watchdog = setTimeout(() => this.next(), (item.seconds + 1.5) * 1000);
  }

  stop() {
    this.queue = [];
    this.busy = false;
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = null;
    try {
      this.player?.pause();
    } catch {
      // déjà libéré
    }
    Speech.stop();
  }

  release() {
    this.stop();
    this.sub?.remove();
    try {
      this.player?.remove();
    } catch {
      // déjà libéré
    }
    this.player = null;
  }
}
