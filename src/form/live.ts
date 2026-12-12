/**
 * Analyse en temps réel : les poses arrivent de la caméra une par une ; on relance régulièrement
 * l'analyse complète (la même que pour une vidéo) sur tout ce qui a été vu depuis le début de la série,
 * et on signale chaque nouvelle répétition terminée (compteur, score, conseil).
 * Module pur (aucune dépendance React Native) : testé par scripts/test-form.ts.
 */
import { analyzePoses, readSkeleton } from './analysis';
import type { Analysis, ExerciseId, InputFrame, RepResult, Skel } from './analysis';

/** Au-delà (≈ 4 min à 15 images/s), on n'enregistre plus : une série ne dure pas si longtemps. */
const MAX_FRAMES = 3600;

export class LiveTracker {
  frames: InputFrame[] = [];
  width = 0;
  height = 0;
  last: Analysis | null = null;
  /** Répétitions terminées déjà annoncées. */
  announced = 0;
  /** Dernier squelette détecté (brut, pour le dessin en direct) et son instant. */
  pose: Skel | null = null;
  poseT = 0;
  private lastRun = -Infinity;

  exercise: ExerciseId;
  heightCm: number | null;

  constructor(exercise: ExerciseId, heightCm: number | null) {
    this.exercise = exercise;
    this.heightCm = heightCm;
  }

  push(t: number, width: number, height: number, points: number[]) {
    this.width = width;
    this.height = height;
    this.pose = readSkeleton(points);
    this.poseT = t;
    if (this.frames.length < MAX_FRAMES) this.frames.push({ t, uri: '', points });
  }

  get full() {
    return this.frames.length >= MAX_FRAMES;
  }

  /** Nombre d'images où une personne est détectée. */
  get detected() {
    return this.frames.reduce((n, f) => n + (f.points.length ? 1 : 0), 0);
  }

  /**
   * Relance l'analyse (au plus toutes les `everyMs`) et renvoie les répétitions terminées depuis
   * le dernier appel. Une répétition est terminée quand le mouvement est revenu au repos.
   */
  update(everyMs = 250): RepResult[] {
    const n = this.frames.length;
    if (n < 6) return [];
    const now = this.frames[n - 1].t;
    if (now - this.lastRun < everyMs) return [];
    this.lastRun = now;
    try {
      this.last = analyzePoses({ width: this.width, height: this.height, frames: this.frames }, this.exercise, this.heightCm);
    } catch {
      return [];
    }
    const done = this.last.reps.filter((r) => r.end < n - 1);
    const fresh = done.slice(this.announced);
    this.announced = Math.max(this.announced, done.length);
    return fresh;
  }

  /** Analyse finale de la série (null si personne n'a été vu correctement). */
  finish(): Analysis | null {
    if (this.frames.length < 6) return null;
    try {
      this.last = analyzePoses({ width: this.width, height: this.height, frames: this.frames }, this.exercise, this.heightCm);
      return this.last;
    } catch {
      return null;
    }
  }

  reset() {
    this.frames = [];
    this.last = null;
    this.announced = 0;
    this.lastRun = -Infinity;
  }
}

/** Phrase dite à voix haute après une répétition : le numéro, puis le conseil s'il y a un défaut. */
export function repSpeech(rep: RepResult, target: number | null): string {
  const n = rep.index + 1;
  const left = target && target > n ? target - n : 0;
  const count = target && n >= target ? `${n}, objectif atteint` : left === 1 ? `${n}, plus qu'une` : `${n}`;
  return rep.cue.status === 'ok' ? count : `${count}. ${rep.cue.text}`;
}
