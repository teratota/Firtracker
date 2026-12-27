import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import * as ImagePicker from 'expo-image-picker';
import { GLView } from 'expo-gl';
import Svg from 'react-native-svg';
import { fitRect, liveAvailable, PoseCamera } from '../../modules/pose-analysis';
import type { PoseEvent } from '../../modules/pose-analysis';
import { createArena } from '../fight/arena3d';
import type { Arena, FighterPose, Quality, View as CamView } from '../fight/arena3d';
import { BodyTracker } from '../fight/bodyPose';
import type { BodyPose } from '../fight/bodyPose';
import { DEFENSE_LABELS, RateMeter, STRIKE_LABELS, StrikeDetector } from '../fight/strikes';
import type { Arm, ArmState, DefenseState, Sensitivity, Stance, StrikeKind } from '../fight/strikes';
import { PoseSkeleton } from './PoseSkeleton';
import { Chip } from './ui';
import { colors, radius, spacing } from '../theme';
import { shareGestureRecording } from '../fight/recording';
import { Match, ROUNDS } from '../fight/match';
import type { Difficulty, MatchEvent, OppAction } from '../fight/match';
import type { RecordedFrame } from '../fight/recording';

/**
 * Combat réel, prototype (phase 0) : un adversaire 3D face à toi, tes gants à l'écran pilotés par ta
 * caméra frontale, et la reconnaissance des coups en direct. Sert à mesurer, sur l'appareil, la
 * fluidité de la 3D, la cadence de détection et le délai, avant de construire le vrai combat.
 */
interface Props {
  visible: boolean;
  stance: Stance;
  onClose: () => void;
}

const HIDDEN: ArmState = { x: 0, y: 0, ext: 0, ex: 0, ey: 0, visible: false };
const MINI_W = 96;
const MINI_H = 128;

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function CombatProto({ visible, stance, onClose }: Props) {
  const [granted, setGranted] = useState<boolean | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [glError, setGlError] = useState<string | null>(null);
  const [quality, setQuality] = useState<Quality>('haute');
  const [sensitivity, setSensitivity] = useState<Sensitivity>('normale');
  const [view, setView] = useState<CamView>('troisieme');
  // Détection précise : modèle ML Kit plus fin (mêmes 33 points, mieux placés) mais moins d'images par seconde.
  const [precise, setPrecise] = useState(false);
  // Combat : l'adversaire attaque, points de vie, rounds. Libre : il ne fait que garder (entraînement).
  const [mode, setMode] = useState<'combat' | 'libre'>('combat');
  const modeRef = useRef<'combat' | 'libre'>('combat');
  const [difficulty, setDifficulty] = useState<Difficulty>('moyen');
  const match = useRef(new Match('moyen'));
  const [fight, setFight] = useState({ me: 100, opp: 100, round: 1, left: 60, phase: 'combat' as Match['phase'] });
  const [banner, setBanner] = useState<{ text: string; tone: 'alerte' | 'bien' | 'mal' | 'info'; at: number } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [result, setResult] = useState<Match | null>(null);
  // Enregistrement de tes gestes (points bruts) à partager, pour les rejouer et régler l'avatar.
  const recording = useRef<{ start: number; frames: RecordedFrame[] } | null>(null);
  const [recLeft, setRecLeft] = useState(0);
  const viewRef = useRef<CamView>('troisieme');
  const [touches, setTouches] = useState(0);
  const touchCount = useRef(0);
  const bodyTracker = useRef(new BodyTracker());
  const body = useRef<BodyPose | null>(null);
  // Les mesures et le dernier coup sont rafraîchis 4 fois par seconde pour ne pas surcharger React.
  const [hud, setHud] = useState({ fps3d: 0, fpsPose: 0, proc: 0, defense: 'absent' as DefenseState });
  const [last, setLast] = useState<{ kind: StrikeKind; at: number } | null>(null);
  const [counts, setCounts] = useState<Partial<Record<StrikeKind, number>>>({});
  const [pose, setPose] = useState<PoseEvent | null>(null);

  const detector = useRef(new StrikeDetector(stance));
  const arms = useRef<Record<Arm, ArmState>>({ L: HIDDEN, R: HIDDEN });
  const meters = useRef({ r3d: new RateMeter(), pose: new RateMeter() });
  const stats = useRef({ proc: 0, defense: 'absent' as DefenseState });
  const arenaRef = useRef<Arena | null>(null);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    detector.current.stance = stance;
  }, [stance]);
  useEffect(() => {
    detector.current.setSensitivity(sensitivity);
  }, [sensitivity]);
  const newMatch = (d: Difficulty = difficulty) => {
    match.current = new Match(d);
    setResult(null);
    setBanner(null);
  };
  useEffect(() => {
    modeRef.current = mode;
    newMatch();
  }, [mode, difficulty]);

  /** Événements du combat → bannière, vibration, secousse. */
  const onMatchEvents = (events: MatchEvent[], now: number) => {
    for (const e of events) {
      if (e.kind === 'annonce') {
        setBanner({ text: e.attack === 'direct' ? '⚠ Direct : esquive ou garde !' : '⚠ Crochet : baisse-toi ou garde !', tone: 'alerte', at: now });
        Vibration.vibrate(30);
      } else if (e.kind === 'touche-toi') {
        setBanner({ text: e.text, tone: 'mal', at: now });
        setHurt(now);
        arenaRef.current?.impact(0.08);
        Vibration.vibrate(160);
      } else if (e.kind === 'bloque') {
        setBanner({ text: e.text, tone: 'info', at: now });
        arenaRef.current?.impact(0.02);
      } else if (e.kind === 'evite' || e.kind === 'contre') {
        setBanner({ text: e.text, tone: 'bien', at: now });
      } else if (e.kind === 'touche-lui') {
        setBanner({ text: e.text, tone: 'bien', at: now });
      } else if (e.kind === 'round' || e.kind === 'pause') {
        setBanner({ text: e.text, tone: 'info', at: now });
      } else if (e.kind === 'ko' || e.kind === 'fin') {
        setBanner({ text: e.text, tone: match.current.winner === 'toi' ? 'bien' : 'mal', at: now });
        setResult(match.current);
      }
    }
  };

  useEffect(() => {
    viewRef.current = view;
    arenaRef.current?.setView(view);
  }, [view]);

  useEffect(() => {
    if (!visible) return;
    detector.current.reset();
    bodyTracker.current.reset();
    body.current = null;
    touchCount.current = 0;
    setTouches(0);
    setCounts({});
    setLast(null);
    if (liveAvailable) ImagePicker.requestCameraPermissionsAsync().then((p) => setGranted(p.granted));
    const id = setInterval(() => {
      setHud({
        fps3d: meters.current.r3d.rate(),
        fpsPose: meters.current.pose.rate(),
        proc: Math.round(stats.current.proc),
        defense: stats.current.defense,
      });
      setTouches(touchCount.current);
      const m = match.current;
      setFight({ me: m.me, opp: m.opp, round: m.round, left: Math.ceil(m.timeLeft(Date.now()) / 1000), phase: m.phase });
    }, 250);
    return () => clearInterval(id);
  }, [visible]);

  // Arrêt de la boucle 3D à la fermeture (et au démontage).
  const stopLoop = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    arenaRef.current?.dispose();
    arenaRef.current = null;
  };
  useEffect(() => {
    if (!visible) stopLoop();
  }, [visible]);
  useEffect(() => stopLoop, []);

  const onPose = (e: PoseEvent) => {
    try {
      handlePose(e);
    } catch (err: any) {
      setCamError(err?.message ?? String(err));
    }
  };

  const handlePose = (e: PoseEvent) => {
    const now = Date.now();
    meters.current.pose.tick(now);
    // Temps de traitement d'une image (conversion + détection) : l'essentiel du délai coup → écran.
    stats.current.proc = stats.current.proc * 0.8 + (e.proc ?? 0) * 0.2;
    const r = detector.current.push(e.t, e.points);
    arms.current = r.arms;
    body.current = bodyTracker.current.push(e.points, e.t);
    const rec = recording.current;
    if (rec) {
      rec.frames.push({ t: e.t, w: e.width, h: e.height, p: e.points.map((v) => Math.round(v * 10) / 10) });
      if (now - rec.start >= RECORD_MS) {
        recording.current = null;
        setRecLeft(0);
        shareGestureRecording(rec.frames, { stance, precise, view }).catch((err) => setCamError(err?.message ?? String(err)));
      } else setRecLeft(Math.ceil((RECORD_MS - (now - rec.start)) / 1000));
    }
    stats.current.defense = r.defense;
    if (r.strikes.length) {
      const s = r.strikes[r.strikes.length - 1];
      setLast({ kind: s.kind, at: now });
      setCounts((c) => {
        const n = { ...c };
        for (const x of r.strikes) n[x.kind] = (n[x.kind] ?? 0) + 1;
        return n;
      });
      // Ton gant part jusqu'à l'adversaire ; il encaisse au moment du contact.
      for (const x of r.strikes) arenaRef.current?.punch(x.arm, x.kind);
      Vibration.vibrate(25);
    }
    setPose(e);
  };

  const onContextCreate = async (gl: any) => {
    try {
      // Changement de qualité : nouveau contexte, on arrête l'ancienne boucle.
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
      arenaRef.current?.dispose();
      setGlError(null);
      const arena = await createArena(gl, quality, viewRef.current);
      arenaRef.current = arena;
      let prev = Date.now();
      const start = prev;
      const loop = () => {
        try {
          frame();
          raf.current = requestAnimationFrame(loop);
        } catch (err: any) {
          // Une erreur dans la boucle 3D ne doit pas fermer l'appli : on arrête la 3D et on l'affiche.
          raf.current = null;
          setGlError(err?.message ?? String(err));
        }
      };
      const frame = () => {
        const now = Date.now();
        const dt = Math.min(0.1, (now - prev) / 1000);
        prev = now;
        meters.current.r3d.tick(now);
        let want: FighterPose;
        const combat = modeRef.current === 'combat';
        if (combat) {
          onMatchEvents(match.current.update(now, stats.current.defense), now);
          want = OPP_POSE[match.current.oppAction()];
        } else {
          // Libre : garde, et toutes les 4 s il ouvre sa garde 1,2 s (cible).
          const cycle = ((now - start) / 1000) % 4;
          want = cycle > 2.8 ? 'open' : 'guard';
        }
        // L'adversaire encaisse (recul de tête) quand un de tes gants touche sa tête.
        const hits = arena.frame((now - start) / 1000, dt, arms.current, want, body.current);
        touchCount.current += hits;
        if (combat) for (let i = 0; i < hits; i++) onMatchEvents(match.current.playerHit(now), now);
      };
      raf.current = requestAnimationFrame(loop);
    } catch (err: any) {
      setGlError(err?.message ?? String(err));
    }
  };

  const fit = pose ? fitRect(pose.width, pose.height, MINI_W, MINI_H) : { k: 1, x: 0, y: 0 };
  const seen = !!pose && pose.points.length > 0;
  const lastFresh = last && Date.now() - last.at < 1200;
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeepAwake />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer le combat réel">
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            Combat réel · prototype
          </Text>
        </View>

        <View style={styles.main}>
          {visible ? <GLView key={quality} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} /> : null}

          <View style={styles.statsBox} pointerEvents="none">
            <Text style={styles.stat}>3D : {hud.fps3d} img/s</Text>
            <Text style={styles.stat}>Détection : {hud.fpsPose} img/s</Text>
            <Text style={styles.stat}>Traitement : {hud.proc} ms par image</Text>
            <Text style={styles.stat}>Défense : {DEFENSE_LABELS[hud.defense]}</Text>
            <Text style={styles.stat}>Touchés : {touches}</Text>
          </View>

          {lastFresh ? (
            <View style={styles.strikeBadge} pointerEvents="none">
              <Text style={styles.strikeText}>{STRIKE_LABELS[last!.kind]} !</Text>
            </View>
          ) : null}

          {mode === 'combat' ? (
            <View style={styles.fightHud} pointerEvents="none">
              <View style={styles.hpRow}>
                <Text style={styles.hpLabel}>Toi</Text>
                <View style={styles.hpTrack}>
                  <View style={[styles.hpFill, { width: `${fight.me}%`, backgroundColor: '#3b6cf6' }]} />
                </View>
              </View>
              <Text style={styles.clock}>
                {fight.phase === 'pause' ? `Pause ${fmt(fight.left)}` : fight.phase === 'fin' ? 'Terminé' : `Round ${fight.round}/${ROUNDS} · ${fmt(fight.left)}`}
              </Text>
              <View style={styles.hpRow}>
                <Text style={styles.hpLabel}>Lui</Text>
                <View style={styles.hpTrack}>
                  <View style={[styles.hpFill, { width: `${fight.opp}%`, backgroundColor: '#f2552c' }]} />
                </View>
              </View>
            </View>
          ) : null}
          {mode === 'combat' && banner && Date.now() - banner.at < (banner.tone === 'alerte' ? 1600 : 1100) ? (
            <View style={[styles.banner, styles[`banner_${banner.tone}`]]} pointerEvents="none">
              <Text style={styles.bannerText}>{banner.text}</Text>
            </View>
          ) : null}
          {hurt && Date.now() - hurt < 300 ? <View style={styles.hurt} pointerEvents="none" /> : null}
          {result ? (
            <View style={styles.result}>
              <Text style={styles.resultTitle}>{result.winner === 'toi' ? (result.byKo ? 'Victoire par KO 🥊' : 'Victoire aux points') : result.byKo ? 'KO… tu as perdu' : 'Défaite aux points'}</Text>
              <Text style={styles.resultLine}>
                Esquivés {result.stats.evites} · Bloqués {result.stats.bloques} · Encaissés {result.stats.encaisses}
              </Text>
              <Text style={styles.resultLine}>
                Tes touches {result.stats.touches} dont {result.stats.contres} contres
              </Text>
              <Pressable style={styles.resultBtn} onPress={() => newMatch()} accessibilityLabel="Rejouer le combat">
                <Text style={styles.resultBtnText}>Rejouer</Text>
              </Pressable>
            </View>
          ) : null}

          {glError ? <Text style={styles.msg}>3D indisponible : {glError}</Text> : null}
          {!liveAvailable ? <Text style={styles.msg}>La détection en direct n'est pas disponible sur cette version de l'appli.</Text> : null}
          {granted === false ? <Text style={styles.msg}>Autorise l'appareil photo pour que l'adversaire te voie.</Text> : null}
          {camError ? <Text style={styles.msg}>Caméra : {camError}</Text> : null}
          {granted && !seen ? <Text style={styles.msg}>Pose le téléphone debout à 2–3 m, caméra vers toi : il doit te voir au moins de la tête aux hanches.</Text> : null}

          <View style={styles.mini}>
            {visible && granted && liveAvailable ? (
              <PoseCamera key={precise ? 'precis' : 'rapide'} facing="front" fast={!precise} style={StyleSheet.absoluteFill} onPose={onPose} onError={setCamError} />
            ) : null}
            {seen ? (
              <Svg width={MINI_W} height={MINI_H} style={StyleSheet.absoluteFill} pointerEvents="none">
                <PoseSkeleton points={pose!.points} k={fit.k} ox={fit.x} oy={fit.y} side={null} />
              </Svg>
            ) : null}
          </View>
        </View>

        <View style={styles.bottom}>
          <Text style={styles.counts}>
            {total
              ? (Object.keys(counts) as StrikeKind[]).map((k) => `${STRIKE_LABELS[k]} ${counts[k]}`).join(' · ')
              : 'Envoie des jabs, directs, crochets et uppercuts : ton avatar reprend tes mouvements et chaque coup reconnu part vers la tête de l\u2019adversaire.'}
          </Text>
          <Pressable
            style={styles.recBtn}
            disabled={recLeft > 0}
            onPress={() => {
              recording.current = { start: Date.now(), frames: [] };
              setRecLeft(Math.ceil(RECORD_MS / 1000));
            }}
            accessibilityLabel="Enregistrer mes gestes pendant 10 secondes"
          >
            <Text style={styles.recText}>{recLeft > 0 ? `● Enregistrement… ${recLeft} s` : '● Enregistrer mes gestes (10 s)'}</Text>
          </Pressable>
          <View style={styles.row}>
            <Text style={styles.label}>Mode</Text>
            <Chip label="Combat" selected={mode === 'combat'} onPress={() => setMode('combat')} />
            <Chip label="Libre" selected={mode === 'libre'} onPress={() => setMode('libre')} />
          </View>
          {mode === 'combat' ? (
            <View style={styles.row}>
              <Text style={styles.label}>Niveau</Text>
              <Chip label="Facile" selected={difficulty === 'facile'} onPress={() => setDifficulty('facile')} />
              <Chip label="Moyen" selected={difficulty === 'moyen'} onPress={() => setDifficulty('moyen')} />
              <Chip label="Difficile" selected={difficulty === 'difficile'} onPress={() => setDifficulty('difficile')} />
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.label}>Vue</Text>
            <Chip label="3e personne" selected={view === 'troisieme'} onPress={() => setView('troisieme')} />
            <Chip label="1re personne" selected={view === 'premiere'} onPress={() => setView('premiere')} />
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Détection</Text>
            <Chip label="Rapide" selected={!precise} onPress={() => setPrecise(false)} />
            <Chip label="Précise" selected={precise} onPress={() => setPrecise(true)} />
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Qualité 3D</Text>
            <Chip label="Haute" selected={quality === 'haute'} onPress={() => setQuality('haute')} />
            <Chip label="Économie" selected={quality === 'economie'} onPress={() => setQuality('economie')} />
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Sensibilité</Text>
            <Chip label="Basse" selected={sensitivity === 'basse'} onPress={() => setSensitivity('basse')} />
            <Chip label="Normale" selected={sensitivity === 'normale'} onPress={() => setSensitivity('normale')} />
            <Chip label="Haute" selected={sensitivity === 'haute'} onPress={() => setSensitivity('haute')} />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const RECORD_MS = 10000;

/** Pose 3D de l'adversaire selon ce qu'il fait dans le combat. */
const OPP_POSE: Record<OppAction, FighterPose> = {
  garde: 'guard',
  ouvert: 'open',
  'arme-direct': 'windDirect',
  direct: 'direct',
  'arme-crochet': 'windHook',
  crochet: 'hook',
  sonne: 'hit',
};

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0d0b14' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  title: { color: '#fff', fontSize: 16, fontWeight: '800', flex: 1 },
  main: { flex: 1, overflow: 'hidden' },
  statsBox: { position: 'absolute', top: spacing.sm, right: spacing.sm, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.md, padding: spacing.sm },
  stat: { color: '#e2e8f0', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  strikeBadge: { position: 'absolute', top: '22%', alignSelf: 'center', backgroundColor: '#4dff9a', borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  strikeText: { color: '#08301a', fontSize: 26, fontWeight: '900' },
  msg: { position: 'absolute', left: spacing.lg, right: spacing.lg, top: '42%', color: '#fff', textAlign: 'center', backgroundColor: 'rgba(15,23,42,0.85)', padding: spacing.md, borderRadius: radius.md, overflow: 'hidden' },
  mini: { position: 'absolute', left: spacing.sm, top: spacing.sm, width: MINI_W, height: MINI_H, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#000', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' },
  bottom: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.background },
  counts: { color: colors.text, fontSize: 13, textAlign: 'center' },
  recBtn: { alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  recText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, justifyContent: 'center' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  fightHud: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.sm, gap: 4, backgroundColor: 'rgba(15,23,42,0.72)', borderRadius: radius.md, padding: spacing.sm },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hpLabel: { color: '#fff', fontSize: 12, fontWeight: '800', width: 28 },
  hpTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  hpFill: { height: '100%', borderRadius: 5 },
  clock: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  banner: { position: 'absolute', top: '30%', alignSelf: 'center', borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  banner_alerte: { backgroundColor: '#ffb020' },
  banner_bien: { backgroundColor: '#4dff9a' },
  banner_mal: { backgroundColor: '#ff4d4d' },
  banner_info: { backgroundColor: 'rgba(15,23,42,0.85)' },
  bannerText: { color: '#111', fontSize: 20, fontWeight: '900' },
  hurt: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 18, borderColor: 'rgba(255,40,40,0.55)' },
  result: { position: 'absolute', left: spacing.lg, right: spacing.lg, top: '25%', backgroundColor: 'rgba(15,23,42,0.92)', borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  resultTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  resultLine: { color: '#e2e8f0', fontSize: 13 },
  resultBtn: { marginTop: spacing.sm, backgroundColor: '#3b6cf6', borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  resultBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
