import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Linking, Modal, Platform, Pressable, StatusBar, StyleSheet, Switch, Text, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Card, Chip, Screen, SectionTitle } from '../components/ui';
import {
  blockAt,
  breathAt,
  buildMeditation,
  CALM,
  CATEGORIES,
  Category,
  MeditationLog,
  minutesSince,
  PHASE_LABEL,
  Program,
  ProgramId,
  programById,
  PROGRAMS,
  streak,
} from '../meditation/meditation';
import { colors, radius, spacing } from '../theme';
import { Narrator } from '../meditation/narrator';
import { Ambience, AMBIENCES, type AmbienceId } from '../meditation/ambience';
import { pickVoice, rankFrenchVoices, VoiceInfo, voiceLabel } from '../meditation/voices';
import { formatClock, formatShortDate, isoDaysAgo, todayISO } from '../utils/format';

const PREFS_KEY = 'fittracker.meditation';
const LOG_KEY = 'fittracker.meditation.log';
const KEEP_AWAKE_TAG = 'meditation';

interface Prefs {
  category: Category;
  program: ProgramId;
  minutes: Partial<Record<ProgramId, number>>;
  voice: boolean;
  /** Identifiant de la voix de synthèse choisie (sinon la meilleure voix française). */
  voiceId?: string;
  /** Débit : 'calme' (posé) ou 'normal'. */
  pace: 'calme' | 'normal';
  /** 'enregistree' = pistes pré-enregistrées (voix neuronale naturelle), 'telephone' = synthèse du téléphone. */
  narration: 'enregistree' | 'telephone';
  /** Fond sonore sous la voix. */
  ambience: AmbienceId;
  ambienceVolume: 'doux' | 'moyen';
  breathVoice: boolean;
  haptics: boolean;
}

const DEFAULT_PREFS: Prefs = { category: 'meditation', program: 'coherence', minutes: {}, voice: true, pace: 'calme', narration: 'enregistree', ambience: 'vagues', ambienceVolume: 'doux', breathVoice: true, haptics: true };

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function readLogs(): MeditationLog[] {
  try {
    const raw = Storage.getItemSync(LOG_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function addLog(log: MeditationLog) {
  const logs = [log, ...readLogs()].slice(0, 500);
  Storage.setItemSync(LOG_KEY, JSON.stringify(logs));
}

/** Méditation guidée : programmes de respiration et de relaxation, voix posée, cercle qui respire. */
export default function MeditationScreen() {
  const navigation = useNavigation<any>();
  const [prefs, setPrefs] = useState<Prefs>(() => readJSON(PREFS_KEY, DEFAULT_PREFS));
  const [logs, setLogs] = useState<MeditationLog[]>(readLogs);
  const [session, setSession] = useState<{ program: ProgramId; minutes: number } | null>(null);

  useFocusEffect(useCallback(() => setLogs(readLogs()), []));

  // Ouverture depuis un autre écran avec un programme présélectionné (ex. Sommeil → Endormissement).
  const route = useRoute<any>();
  const wanted: string | undefined = route.params?.program;
  const wantedAt: number | undefined = route.params?.at;
  useEffect(() => {
    if (wanted && PROGRAMS.some((p) => p.id === wanted)) update({ program: wanted as ProgramId, category: programById(wanted as ProgramId).category });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, wantedAt]);

  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    Storage.setItemSync(PREFS_KEY, JSON.stringify(next));
  };

  const prog = programById(prefs.program);
  const category = prefs.category ?? prog.category;
  const pickCategory = (c: Category) => {
    const first = PROGRAMS.find((p) => p.category === c)!;
    update({ category: c, program: prog.category === c ? prog.id : first.id });
  };
  const minutes = prefs.minutes[prog.id] ?? prog.defaultMinutes;
  const today = todayISO();
  const days = streak(logs, today);
  const week = minutesSince(logs, isoDaysAgo(6));

  const finish = (m: number) => {
    if (session && m >= 1) {
      addLog({ date: todayISO(), program: session.program, minutes: Math.round(m * 10) / 10 });
      setLogs(readLogs());
    }
    setSession(null);
  };

  return (
    <Screen title="Mode détente" subtitle="Méditation, sophrologie, yoga et Pilates guidés">
      <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Accueil</Text>
      </Pressable>

      <View style={styles.stats}>
        <Stat value={days ? `${days} j` : '—'} label="Série" />
        <Stat value={`${week} min`} label="7 derniers jours" />
        <Stat value={String(logs.length)} label="Séances" />
      </View>

      <View style={[styles.chips, styles.mb]}>
        {CATEGORIES.map((c) => (
          <Chip key={c.id} label={`${c.emoji} ${c.label}`} selected={c.id === category} onPress={() => pickCategory(c.id)} />
        ))}
      </View>
      <View style={styles.grid}>
        {PROGRAMS.filter((p) => p.category === category).map((p) => (
          <ProgramTile key={p.id} p={p} selected={p.id === prog.id} onPress={() => update({ program: p.id })} />
        ))}
      </View>

      <Card>
        <Text style={styles.title}>
          {prog.emoji} {prog.title}
        </Text>
        <Text style={styles.muted}>{prog.help}</Text>
        <View style={[styles.chips, styles.mt]}>
          {prog.durations.map((d) => (
            <Chip key={d} label={`${d} min`} selected={d === minutes} onPress={() => update({ minutes: { ...prefs.minutes, [prog.id]: d } })} />
          ))}
        </View>
        <Button label={`Commencer · ${minutes} min`} onPress={() => setSession({ program: prog.id, minutes })} style={styles.mt} />
      </Card>

      <SectionTitle>Réglages</SectionTitle>
      <Card>
        <Toggle label="Voix guide" sub="Consignes et noms des postures lus à voix haute" value={prefs.voice} onChange={(voice) => update({ voice })} />
        {prefs.voice ? <VoicePicker prefs={prefs} onChange={update} /> : null}
        <Toggle
          label="Annoncer « inspire / expire »"
          sub="Sur les premiers cycles, puis le cercle prend le relais"
          value={prefs.breathVoice}
          onChange={(breathVoice) => update({ breathVoice })}
        />
        <View style={styles.toggle}>
          <View style={styles.flex}>
            <Text style={styles.text}>Ambiance sonore</Text>
            <Text style={styles.small}>Un fond doux sous la voix, pour rester dans la bulle</Text>
          </View>
        </View>
        <View style={styles.chips}>
          {AMBIENCES.map((a) => (
            <Chip key={a.id} label={a.label} selected={(prefs.ambience ?? 'vagues') === a.id} onPress={() => update({ ambience: a.id })} />
          ))}
        </View>
        {(prefs.ambience ?? 'vagues') !== 'aucune' ? (
          <View style={[styles.chips, styles.mt]}>
            <Chip label="Volume doux" selected={prefs.ambienceVolume !== 'moyen'} onPress={() => update({ ambienceVolume: 'doux' })} />
            <Chip label="Volume moyen" selected={prefs.ambienceVolume === 'moyen'} onPress={() => update({ ambienceVolume: 'moyen' })} />
          </View>
        ) : null}
        <Toggle label="Vibrations douces" sub="À chaque changement de phase, pour respirer les yeux fermés" value={prefs.haptics} onChange={(haptics) => update({ haptics })} />
      </Card>

      {logs.length ? (
        <>
          <SectionTitle>Historique</SectionTitle>
          <Card>
            {logs.slice(0, 7).map((l, i) => (
              <View key={i} style={styles.logRow}>
                <Text style={styles.logEmoji}>{programById(l.program).emoji}</Text>
                <Text style={[styles.text, styles.flex]}>{programById(l.program).title}</Text>
                <Text style={styles.muted}>
                  {Math.round(l.minutes)} min · {l.date === today ? "aujourd'hui" : formatShortDate(l.date)}
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {session ? <SessionModal program={session.program} minutes={session.minutes} prefs={prefs} onClose={finish} /> : null}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ProgramTile({ p, selected, onPress }: { p: Program; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={p.title}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.tile, selected && styles.tileOn, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Text style={styles.tileEmoji}>{p.emoji}</Text>
      <Text style={styles.tileTitle} numberOfLines={2}>
        {p.title}
      </Text>
      <Text style={styles.tileSub} numberOfLines={2}>
        {p.sub}
      </Text>
    </Pressable>
  );
}

/** Débit et hauteur de la voix : un peu plus lent et plus grave que la normale, sans excès (trop lent = robotique). */
export function speechOptions(prefs: Prefs, sleep = false): Speech.SpeechOptions {
  const rate = prefs.pace === 'normal' ? 1 : sleep ? 0.86 : 0.92;
  return { language: 'fr-FR', rate, pitch: 0.98, voice: prefs.voiceId };
}

/** Phrase d'écoute de la voix enregistrée (elle existe dans les pistes). */
const RECORDED_PREVIEW = 'Installe-toi confortablement, assis ou allongé.';
let previewNarrator: Narrator | null = null;

const PREVIEW = 'Installe-toi confortablement. Inspire profondément… et relâche.';

/** Liste des voix françaises du téléphone, avec écoute. */
function VoicePicker({ prefs, onChange }: { prefs: Prefs; onChange: (p: Partial<Prefs>) => void }) {
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    Speech.getAvailableVoicesAsync()
      .then((v) => {
        const ranked = rankFrenchVoices(v as VoiceInfo[]);
        setVoices(ranked);
        // Première fois : on retient la meilleure voix trouvée.
        if (!prefs.voiceId || !ranked.some((x) => x.identifier === prefs.voiceId)) {
          const best = pickVoice(ranked);
          if (best) onChange({ voiceId: best });
        }
      })
      .catch(() => setVoices([]));
    return () => {
      Speech.stop();
      previewNarrator?.release();
      previewNarrator = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const listen = (id?: string) => {
    Speech.stop();
    Speech.speak(PREVIEW, speechOptions({ ...prefs, voiceId: id ?? prefs.voiceId }));
  };
  const idx = voices ? voices.findIndex((v) => v.identifier === prefs.voiceId) : -1;
  const recorded = prefs.narration !== 'telephone';
  const listenRecorded = () => {
    previewNarrator?.release();
    previewNarrator = new Narrator(true, speechOptions(prefs));
    previewNarrator.say(RECORDED_PREVIEW);
  };
  return (
    <View style={styles.voiceBox}>
      <View style={[styles.chips, styles.mt]}>
        <Chip label="Voix naturelle (enregistrée)" selected={recorded} onPress={() => onChange({ narration: 'enregistree' })} />
        <Chip label="Voix du téléphone" selected={!recorded} onPress={() => onChange({ narration: 'telephone' })} />
      </View>
      {recorded ? (
        <View style={styles.toggle}>
          <View style={styles.flex}>
            <Text style={styles.text}>Voix naturelle</Text>
            <Text style={styles.small}>Enregistrée à l’avance avec une voix neuronale, fonctionne hors ligne.</Text>
          </View>
          <Button label="Écouter" variant="ghost" small onPress={listenRecorded} />
        </View>
      ) : (
      <>
      <View style={styles.toggle}>
        <View style={styles.flex}>
          <Text style={styles.text}>Voix</Text>
          <Text style={styles.small}>
            {voices === null ? 'Recherche des voix…' : idx >= 0 ? voiceLabel(voices[idx], idx) : 'Voix par défaut du téléphone'}
          </Text>
        </View>
        <Button label="Écouter" variant="ghost" small onPress={() => listen()} />
        {voices && voices.length > 1 ? <Button label={open ? 'Fermer' : 'Changer'} variant="secondary" small onPress={() => setOpen(!open)} /> : null}
      </View>
      {open && voices
        ? voices.map((v, i) => (
            <Pressable
              key={v.identifier}
              onPress={() => {
                onChange({ voiceId: v.identifier });
                listen(v.identifier);
              }}
              style={[styles.voiceRow, v.identifier === prefs.voiceId && styles.voiceRowOn]}
              accessibilityLabel={voiceLabel(v, i)}
            >
              <Ionicons name={v.identifier === prefs.voiceId ? 'radio-button-on' : 'radio-button-off'} size={18} color={colors.accent} />
              <Text style={[styles.text, styles.flex]}>{voiceLabel(v, i)}</Text>
              <Ionicons name="play-circle-outline" size={20} color={colors.textMuted} />
            </Pressable>
          ))
        : null}
      <View style={[styles.chips, styles.mt]}>
        <Chip label="Débit posé" selected={prefs.pace !== 'normal'} onPress={() => onChange({ pace: 'calme' })} />
        <Chip label="Débit normal" selected={prefs.pace === 'normal'} onPress={() => onChange({ pace: 'normal' })} />
      </View>
      <Text style={styles.small}>
        Les voix dépendent du moteur de synthèse du téléphone. Pour une voix plus naturelle : Paramètres Android → Gestion
        globale → Synthèse vocale → moteur « Services vocaux Google », puis installe la voix française (Français, France).
      </Text>
      {Platform.OS === 'android' ? (
        <Button label="Ouvrir les réglages de synthèse vocale" variant="ghost" small onPress={openTtsSettings} style={styles.mt} />
      ) : null}
      </>
      )}
    </View>
  );
}

function openTtsSettings() {
  Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings().catch(() => undefined));
}

function Toggle({ label, sub, value, onChange }: { label: string; sub: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <Text style={styles.text}>{label}</Text>
        <Text style={styles.small}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.border }} />
    </View>
  );
}

/* ------------------------------ Séance en cours ------------------------------ */

const SIZE = 260;

/** Plein écran sombre : cercle qui respire, consigne en cours, voix et vibrations. */
function SessionModal({ program, minutes, prefs, onClose }: { program: ProgramId; minutes: number; prefs: Prefs; onClose: (minutes: number) => void }) {
  const plan = useMemo(() => buildMeditation(program, minutes), [program, minutes]);
  const sleepMode = program === 'sommeil';
  const base = useRef(0);
  const startedAt = useRef<number | null>(Date.now());
  const nextCue = useRef(0);
  const lastPhase = useRef('');
  const fill = useRef(new Animated.Value(0)).current;
  const [, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);

  const elapsedNow = () => base.current + (startedAt.current !== null ? (Date.now() - startedAt.current) / 1000 : 0);

  const narrator = useMemo(() => new Narrator(prefs.narration !== 'telephone', speechOptions(prefs, sleepMode)), [prefs, sleepMode]);
  const speak = useCallback((text: string) => narrator.say(text), [narrator]);
  const ambience = useMemo(() => new Ambience(prefs.ambience ?? 'vagues', prefs.ambienceVolume === 'moyen' ? 0.5 : 0.3), [prefs]);

  // Animation du cercle : boucle d'images, sans re-rendre l'écran.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = elapsedNow();
      const pos = blockAt(plan, t);
      if (pos) {
        const b = plan.blocks[pos.index];
        fill.setValue(breathAt(b.pattern ?? CALM, pos.offset).fill);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  // Horloge : annonces vocales, vibrations, fin de séance.
  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    ambience.play();
    const id = setInterval(() => {
      if (startedAt.current === null) return;
      const t = elapsedNow();
      if (t >= plan.total) {
        base.current = plan.total;
        startedAt.current = null;
        setDone(true);
        ambience.fadeOut(sleepMode ? 20000 : 6000);
        deactivateKeepAwake(KEEP_AWAKE_TAG);
        setTick((n) => n + 1);
        return;
      }
      while (nextCue.current < plan.cues.length && plan.cues[nextCue.current].t <= t) {
        const c = plan.cues[nextCue.current++];
        // Annonce très en retard (application en arrière-plan) : on ne rattrape pas les « inspire / expire »,
        // mais une consigne est encore dite si elle a moins de 8 s de retard.
        if (t - c.t > (c.kind === 'breath' ? 1.5 : 8)) continue;
        if (c.kind === 'bell') {
          Vibration.vibrate(sleepMode ? 60 : [0, 250, 150, 250]);
        } else if (c.kind === 'breath') {
          if (prefs.voice && prefs.breathVoice) speak(c.say);
        } else if (prefs.voice) {
          speak(c.say);
        }
      }
      const pos = blockAt(plan, t);
      if (pos && prefs.haptics) {
        const b = plan.blocks[pos.index];
        if (b.kind === 'breath' && b.pattern) {
          const ph = `${pos.index}-${breathAt(b.pattern, pos.offset).phase}`;
          if (ph !== lastPhase.current) {
            if (lastPhase.current) Vibration.vibrate(35);
            lastPhase.current = ph;
          }
        }
      }
      setTick((n) => n + 1);
    }, 200);
    return () => {
      clearInterval(id);
      narrator.release();
      ambience.release();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  const togglePause = () => {
    if (startedAt.current !== null) {
      base.current = elapsedNow();
      startedAt.current = null;
      narrator.stop();
      ambience.pause();
      setPaused(true);
    } else {
      startedAt.current = Date.now();
      ambience.play();
      setPaused(false);
    }
  };

  const elapsed = elapsedNow();
  const close = () => {
    const m = elapsed / 60;
    if (done || m < 1) return onClose(m);
    Alert.alert('Arrêter la séance ?', `${Math.floor(m)} min seront comptées dans ton historique.`, [
      { text: 'Continuer', style: 'cancel' },
      { text: 'Arrêter', style: 'destructive', onPress: () => onClose(m) },
    ]);
  };

  const pos = blockAt(plan, elapsed);
  const block = pos ? plan.blocks[pos.index] : null;
  const breath = block && pos ? breathAt(block.pattern ?? CALM, pos.offset) : null;
  const rhythmic = block?.kind === 'breath' || block?.kind === 'exercise';
  const isPose = block?.kind === 'pose';
  const phaseLabel = (ph: keyof typeof PHASE_LABEL) =>
    block?.kind === 'exercise' ? ({ inhale: 'Inspire', hold: 'Retiens et bouge', exhale: 'Expire, relâche', holdOut: 'Accueille' } as const)[ph] : PHASE_LABEL[ph];
  const scale = fill.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const glow = fill.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.4] });
  const prog = programById(program);

  return (
    <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={styles.session}>
        <View style={styles.sessionTop}>
          <Pressable onPress={close} hitSlop={12} accessibilityLabel="Fermer la séance">
            <Ionicons name="close" size={28} color="#9AA4B2" />
          </Pressable>
          <Text style={styles.sessionTitle}>
            {prog.emoji} {prog.title}
          </Text>
          <View style={{ width: 28 }} />
        </View>

        <View style={styles.circleArea}>
          <Animated.View style={[styles.halo, { opacity: glow, transform: [{ scale }] }]} />
          <Animated.View style={[styles.circle, isPose && styles.circleDim, { transform: [{ scale }] }]} />
          <View style={styles.circleText} pointerEvents="none">
            {done ? (
              <Text style={styles.phase}>{sleepMode ? 'Bonne nuit' : 'Terminé'}</Text>
            ) : isPose && block && pos ? (
              <>
                <Text style={styles.poseName}>{block.title}</Text>
                {block.sub ? <Text style={styles.poseSub}>{block.sub}</Text> : null}
                <Text style={styles.count}>{Math.max(0, Math.ceil(block.seconds - pos.offset))}</Text>
              </>
            ) : rhythmic && breath ? (
              <>
                <Text style={styles.phase}>{phaseLabel(breath.phase)}</Text>
                <Text style={styles.count}>{Math.ceil(breath.remaining)}</Text>
              </>
            ) : (
              <Text style={styles.phaseSoft}>{breath?.phase === 'inhale' ? 'Inspire' : 'Expire'}</Text>
            )}
          </View>
        </View>

        {block?.title && !isPose && !done ? <Text style={styles.blockTitle}>{block.title}</Text> : null}
        <Text style={styles.caption}>{done ? `${minutes} min de calme. Bravo.` : paused ? 'En pause' : block?.caption ?? ''}</Text>
        <Text style={styles.clock}>{done ? '' : formatClock(Math.max(0, Math.ceil(plan.total - elapsed)))}</Text>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${Math.min(100, (elapsed / plan.total) * 100)}%` }]} />
        </View>

        <View style={styles.controls}>
          {done ? (
            <Button label="Terminer" onPress={() => onClose(plan.total / 60)} style={styles.flex} />
          ) : (
            <Button label={paused ? 'Reprendre' : 'Pause'} variant="secondary" onPress={togglePause} style={styles.flex} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.sm },
  mb: { marginBottom: spacing.sm },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  text: { color: colors.text, fontSize: 14, fontWeight: '600' },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.sm, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '900' },
  statLabel: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  tile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  tileEmoji: { fontSize: 24 },
  tileTitle: { color: colors.text, fontWeight: '800', fontSize: 13, marginTop: 4 },
  tileSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  voiceBox: { paddingLeft: spacing.sm, borderLeftWidth: 2, borderLeftColor: colors.border, marginVertical: 4 },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 6, borderRadius: radius.md },
  voiceRowOn: { backgroundColor: colors.accentSoft },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  logEmoji: { fontSize: 18 },
  session: { flex: 1, backgroundColor: '#05070B', paddingHorizontal: spacing.lg, paddingTop: 48, paddingBottom: 32 },
  sessionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sessionTitle: { color: '#C9D1DC', fontSize: 16, fontWeight: '700' },
  circleArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: SIZE * 1.25, height: SIZE * 1.25, borderRadius: SIZE, backgroundColor: colors.accent },
  circle: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.accent, opacity: 0.85 },
  circleText: { alignItems: 'center', paddingHorizontal: spacing.lg },
  circleDim: { opacity: 0.35 },
  poseName: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  poseSub: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontStyle: 'italic', marginTop: 4, textAlign: 'center' },
  blockTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  phase: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  phaseSoft: { color: 'rgba(255,255,255,0.85)', fontSize: 22, fontWeight: '600' },
  count: { color: '#FFFFFF', fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'] },
  caption: { color: '#C9D1DC', fontSize: 18, fontWeight: '600', textAlign: 'center', minHeight: 26 },
  clock: { color: '#6B7685', fontSize: 15, textAlign: 'center', marginTop: 4, fontVariant: ['tabular-nums'] },
  bar: { height: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: spacing.md },
  barFill: { height: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  controls: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
});
