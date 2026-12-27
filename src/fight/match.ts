/**
 * Combat réel : déroulé d'un combat contre l'adversaire 3D (logique pure, testée).
 *
 * L'adversaire attaque : il arme son coup (élan visible + annonce à l'écran), puis frappe. Au moment
 * de l'impact, on regarde ta défense (détectée par la caméra) :
 *  - direct : esquive (gauche/droite) ou baisse = évité ; garde haute = bloqué ; sinon touché.
 *  - crochet : baisse = évité ; garde haute = bloqué ; sinon touché (une esquive latérale ne suffit pas).
 * Après une esquive, il reste découvert un instant : tes coups font plus mal (contre).
 * Tes coups qui touchent sa tête font plus mal quand il ouvre sa garde ou arme un coup.
 * 3 rounds d'une minute (15 s de pause), KO à 0 point de vie, sinon victoire aux points.
 */
import type { DefenseState } from './strikes';

export type Difficulty = 'facile' | 'moyen' | 'difficile';
export type OppAttack = 'direct' | 'crochet';
export type Phase = 'combat' | 'pause' | 'fin';
/** Ce que fait l'adversaire (sert aussi à choisir sa pose 3D). */
export type OppAction = 'garde' | 'ouvert' | 'arme-direct' | 'direct' | 'arme-crochet' | 'crochet' | 'sonne';

export interface MatchEvent {
  kind: 'evite' | 'bloque' | 'touche-toi' | 'touche-lui' | 'contre' | 'annonce' | 'round' | 'pause' | 'ko' | 'fin';
  text: string;
  attack?: OppAttack;
}

export const DIFFICULTY: Record<Difficulty, { windupMs: number; waitMin: number; waitMax: number; dmg: number }> = {
  facile: { windupMs: 1000, waitMin: 2600, waitMax: 4200, dmg: 8 },
  moyen: { windupMs: 720, waitMin: 1800, waitMax: 3200, dmg: 11 },
  difficile: { windupMs: 500, waitMin: 1100, waitMax: 2300, dmg: 14 },
};

export const ROUND_MS = 60000;
export const PAUSE_MS = 15000;
export const ROUNDS = 3;
const STRIKE_MS = 220;
const RECOVER_MS = 450;
const OPEN_MS = 1100;
const COUNTER_MS = 1200;

export class Match {
  difficulty: Difficulty;
  phase: Phase = 'combat';
  round = 1;
  /** Points de vie (0 à 100). */
  me = 100;
  opp = 100;
  winner: 'toi' | 'lui' | null = null;
  byKo = false;
  stats = { evites: 0, bloques: 0, encaisses: 0, touches: 0, contres: 0 };

  private rnd: () => number;
  private phaseEnd = 0;
  private action: OppAction = 'garde';
  private actionEnd = 0;
  private attack: OppAttack = 'direct';
  private counterUntil = 0;
  private started = false;

  constructor(difficulty: Difficulty = 'moyen', rnd: () => number = Math.random) {
    this.difficulty = difficulty;
    this.rnd = rnd;
  }

  /** Temps restant de la phase en cours (ms). */
  timeLeft(now: number) {
    return Math.max(0, this.phaseEnd - now);
  }

  oppAction(): OppAction {
    return this.action;
  }

  /** Avance le combat ; `defense` = ta défense détectée à cet instant. */
  update(now: number, defense: DefenseState): MatchEvent[] {
    const ev: MatchEvent[] = [];
    if (!this.started) {
      this.started = true;
      this.phaseEnd = now + ROUND_MS;
      this.schedule(now, 1500);
      ev.push({ kind: 'round', text: 'Round 1' });
    }
    if (this.phase === 'fin') return ev;
    if (this.phase === 'pause') {
      if (now >= this.phaseEnd) {
        this.phase = 'combat';
        this.round++;
        this.phaseEnd = now + ROUND_MS;
        this.schedule(now, 1500);
        ev.push({ kind: 'round', text: `Round ${this.round}` });
      }
      return ev;
    }
    if (now >= this.phaseEnd) {
      if (this.round >= ROUNDS) return this.finish(ev, false);
      this.phase = 'pause';
      this.phaseEnd = now + PAUSE_MS;
      this.action = 'garde';
      ev.push({ kind: 'pause', text: 'Fin du round : souffle 15 s' });
      return ev;
    }
    if (now < this.actionEnd) return ev;

    const d = DIFFICULTY[this.difficulty];
    switch (this.action) {
      case 'garde':
      case 'ouvert':
      case 'sonne': {
        // Choix de la suite : une attaque (2 fois sur 3) ou une garde ouverte (une cible pour toi).
        if (this.rnd() < 0.67) {
          this.attack = this.rnd() < 0.6 ? 'direct' : 'crochet';
          this.action = this.attack === 'direct' ? 'arme-direct' : 'arme-crochet';
          this.actionEnd = now + d.windupMs;
          ev.push({ kind: 'annonce', attack: this.attack, text: this.attack === 'direct' ? 'Direct !' : 'Crochet !' });
        } else {
          this.action = 'ouvert';
          this.actionEnd = now + OPEN_MS;
        }
        break;
      }
      case 'arme-direct':
      case 'arme-crochet': {
        this.action = this.attack;
        this.actionEnd = now + STRIKE_MS;
        ev.push(this.resolve(defense, d.dmg));
        if (this.me <= 0) return this.finish(ev, true);
        break;
      }
      case 'direct':
      case 'crochet':
        this.schedule(now, RECOVER_MS);
        break;
    }
    return ev;
  }

  /** Un de tes gants touche sa tête. */
  playerHit(now: number): MatchEvent[] {
    if (this.phase !== 'combat') return [];
    const ev: MatchEvent[] = [];
    let dmg = 3;
    let text = 'Touché (dans sa garde)';
    if (now < this.counterUntil) {
      dmg = 12;
      text = 'Contre !';
      this.stats.contres++;
    } else if (this.action === 'ouvert' || this.action.startsWith('arme') || this.action === 'sonne') {
      dmg = 8;
      text = 'Touché !';
    }
    this.opp = Math.max(0, this.opp - dmg);
    this.stats.touches++;
    ev.push({ kind: dmg >= 12 ? 'contre' : 'touche-lui', text });
    // Touché pendant qu'il arme : son coup est annulé, il est sonné un instant.
    if (this.action.startsWith('arme') || dmg >= 8) {
      this.action = 'sonne';
      this.actionEnd = now + 500;
    }
    if (this.opp <= 0) return this.finish(ev, true);
    return ev;
  }

  private resolve(defense: DefenseState, dmg: number): MatchEvent {
    const dodge = defense === 'esquive-gauche' || defense === 'esquive-droite';
    const avoided = defense === 'baisse' || (this.attack === 'direct' && dodge);
    if (avoided) {
      this.stats.evites++;
      this.counterUntil = this.actionEnd + COUNTER_MS;
      return { kind: 'evite', attack: this.attack, text: 'Esquivé ! Contre-attaque' };
    }
    if (defense === 'garde') {
      this.stats.bloques++;
      this.me = Math.max(0, this.me - Math.round(dmg * 0.2));
      return { kind: 'bloque', attack: this.attack, text: 'Bloqué' };
    }
    this.stats.encaisses++;
    this.me = Math.max(0, this.me - dmg);
    return { kind: 'touche-toi', attack: this.attack, text: this.attack === 'direct' ? 'Tu prends le direct' : 'Tu prends le crochet' };
  }

  private schedule(now: number, extra: number) {
    const d = DIFFICULTY[this.difficulty];
    this.action = 'garde';
    this.actionEnd = now + extra + d.waitMin + this.rnd() * (d.waitMax - d.waitMin);
  }

  private finish(ev: MatchEvent[], ko: boolean): MatchEvent[] {
    this.phase = 'fin';
    this.byKo = ko;
    this.action = this.opp <= 0 ? 'sonne' : 'garde';
    if (ko) this.winner = this.me <= 0 ? 'lui' : 'toi';
    else this.winner = this.me >= this.opp ? 'toi' : 'lui';
    if (ko) ev.push({ kind: 'ko', text: this.winner === 'toi' ? 'KO ! Tu gagnes' : 'KO… Tu as perdu' });
    else ev.push({ kind: 'fin', text: this.winner === 'toi' ? 'Victoire aux points' : 'Défaite aux points' });
    return ev;
  }
}
