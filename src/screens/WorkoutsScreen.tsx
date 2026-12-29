import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { celebrate } from '../components/MascotCelebration';
import { workoutLine } from '../mascots/reactions';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  addRoutine,
  deleteRoutine,
  deleteWorkout,
  getRecentHealthActivities,
  getRecentWorkouts,
  getRoutines,
  getSettings,
  getLastPerformances,
  DEFAULT_BODY_WEIGHT,
  DEFAULT_REST_SECONDS,
  parseRoutineSets,
  saveWorkout,
} from '../db/database';
import RestTimer from '../components/RestTimer';
import PlateLine from '../components/PlateLine';
import { refreshWidget } from '../widget/widgetTask';
import { activePains } from '../pain/store';
import { Pain, riskFor, zoneOf } from '../pain/zones';
import ExercisePicker from '../components/ExercisePicker';
import WorkoutGenerator from '../components/WorkoutGenerator';
import GuidedSession from '../components/GuidedSession';
import CoachSheet from '../components/CoachSheet';
import PlannedRoutes from '../components/PlannedRoutes';
import { achievementsAfterWorkout } from '../motivation/achievements';
import { setWatchDraft } from '../wear/wearSync';
import { AiSession, sessionToSets } from '../ai/coach';
import ExerciseGuideSheet from '../components/ExerciseGuideSheet';
import MusclesSummary from '../components/MusclesSummary';
import { GeneratedWorkout } from '../workouts/generator';
import { LoadKind, overloadHint, Performance } from '../workouts/overload';
import { dayNotes, deloadWeight, findProgram, nextSession, NextSession, ProgramTemplate, sessionSets, totalSessions } from '../programs/programs';
import { markProgramSession, readProgram } from '../programs/store';
import { loadSleepOverview, Recovery } from '../sleep/sleep';
import { cardioMet, ExerciseDef, estimateSetKcal, estimateWorkoutKcal, findExercise } from '../data/exercises';
import HealthActivityCard from '../components/HealthActivityCard';
import { syncActivities } from '../health/activities';
import type { ActivitiesSync } from '../health/activities';
import { HealthStatus, installHealthConnect, requestStepsAccess } from '../health/steps';
import WorkoutCard, { CATEGORY_COLORS } from '../components/WorkoutCard';
import { LinkTiles, Button, Card, Chip, EmptyText, Field, Screen, SectionTitle } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import {
  HealthActivity,
  NewWorkoutSet,
  RoutineTemplate,
  WORKOUT_CATEGORIES,
  WorkoutCategory,
  WorkoutWithSets,
} from '../types';
import { numToInput, parseDecimal, parseInteger, todayISO } from '../utils/format';

interface DraftSet {
  key: string;
  exercise_name: string;
  reps: string;
  weight: string;
  dist: string;
  min: string;
}

type DraftField = Exclude<keyof DraftSet, 'key'>;

let keySeq = 0;
const newKey = (): string => `set_${Date.now()}_${keySeq++}`;

const emptySet = (name = ''): DraftSet => ({
  key: newKey(),
  exercise_name: name,
  reps: '',
  weight: '',
  dist: '',
  min: '',
});

const normalize = (name: string): string => name.trim().toLowerCase();

/** Numéro de série calculé par exercice, dans l'ordre d'affichage. */
function computeSetNumbers(sets: DraftSet[]): number[] {
  const counts = new Map<string, number>();
  return sets.map((s) => {
    const k = normalize(s.exercise_name);
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    return n;
  });
}

/** Regroupe les séries consécutives d'un même exercice (un bloc par exercice). */
function groupSets(sets: DraftSet[]): { name: string; sets: DraftSet[] }[] {
  const groups: { name: string; sets: DraftSet[] }[] = [];
  for (const s of sets) {
    const last = groups[groups.length - 1];
    if (last && s.exercise_name.trim() && normalize(last.name) === normalize(s.exercise_name)) last.sets.push(s);
    else groups.push({ name: s.exercise_name, sets: [s] });
  }
  return groups;
}

function toDraft(s: NewWorkoutSet): DraftSet {
  return {
    key: newKey(),
    exercise_name: s.exercise_name,
    reps: numToInput(s.reps),
    weight: numToInput(s.weight_kg),
    dist: numToInput(s.distance_km),
    min: numToInput(s.duration_minutes),
  };
}

export default function WorkoutsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WorkoutCategory>('Musculation');
  const [notes, setNotes] = useState('');
  const [sets, setSets] = useState<DraftSet[]>([emptySet()]);
  const [routines, setRoutines] = useState<RoutineTemplate[]>([]);
  const [recent, setRecent] = useState<WorkoutWithSets[]>([]);
  const [activeRoutineId, setActiveRoutineId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [healthActs, setHealthActs] = useState<HealthActivity[]>([]);
  const [hcStatus, setHcStatus] = useState<HealthStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [weightKg, setWeightKg] = useState(DEFAULT_BODY_WEIGHT);
  const [restSec, setRestSec] = useState(DEFAULT_REST_SECONDS);
  /** null = fermé ; 'new' = ajoute un exercice ; sinon clé de la série à renommer. */
  const [pickerTarget, setPickerTarget] = useState<string | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [hcInfo, setHcInfo] = useState<ActivitiesSync | null>(null);
  const [hcHelp, setHcHelp] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [pendingGuided, setPendingGuided] = useState(false);
  useEffect(() => {
    if (pendingGuided) {
      setPendingGuided(false);
      setTimeout(() => setGuided(true), 350);
    }
  }, [pendingGuided]);
  const [guided, setGuided] = useState(false);
  const [guideName, setGuideName] = useState<string | null>(null);
  const [perfs, setPerfs] = useState<Map<string, Performance>>(new Map());
  const [form, setForm] = useState<Recovery | null>(null);
  const [pains, setPains] = useState<Pain[]>([]);
  const [program, setProgram] = useState<{ t: ProgramTemplate; next: NextSession | null; done: number } | null>(null);
  /** Séance du programme chargée dans le formulaire (cochée à l'enregistrement). */
  const [programKey, setProgramKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [r, w, h, st, pf] = await Promise.all([
      getRoutines(),
      getRecentWorkouts(10),
      getRecentHealthActivities(15),
      getSettings(),
      getLastPerformances(),
    ]);
    setPerfs(pf);
    setPains(activePains());
    loadSleepOverview(todayISO(), 7)
      .then((o) => setForm(o.recovery))
      .catch(() => setForm(null));
    const prog = await readProgram();
    const t = prog ? findProgram(prog.templateId) : null;
    setProgram(t && prog ? { t, next: nextSession(t, prog), done: prog.done.length } : null);
    setWeightKg(st.body_weight_kg);
    setRestSec(st.rest_seconds);
    setRoutines(r);
    setRecent(w);
    setHealthActs(h);
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await syncActivities(30);
      setHcStatus(res.status);
      setHcInfo(res);
      if (res.status === 'ok') setHealthActs(await getRecentHealthActivities(15));
      return res;
    } finally {
      setSyncing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Workouts load error', e));
      sync().catch((e) => console.warn('Activities sync error', e));
    }, [load, sync])
  );

  const connectHealth = async () => {
    const s = await requestStepsAccess();
    if (s === 'unavailable' || s === 'update_required') {
      installHealthConnect();
      return;
    }
    await sync();
  };

  /* ----------------------------- Formulaire ----------------------------- */

  const updateSet = (key: string, field: DraftField, value: string) => {
    setSets((prev) => prev.map((s) => (s.key === key ? { ...s, [field]: value } : s)));
  };

  const addExercise = () => setSets((prev) => [...prev, emptySet()]);

  /** Dernière charge utilisée par exercice (historique récent), pour pré-remplir. */
  const lastWeights = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of recent) for (const st of w.sets) {
      const k = normalize(st.exercise_name);
      if (st.weight_kg && !m.has(k)) m.set(k, st.weight_kg);
    }
    return m;
  }, [recent]);
  const lastWeight = useCallback((name: string) => lastWeights.get(normalize(name)) ?? null, [lastWeights]);

  /** 3 séries pré-remplies (10 reps ou 1 min, dernière charge connue). */
  const defaultSeries = (ex: ExerciseDef): DraftSet[] => {
    // Suggestion de surcharge progressive d'après la dernière séance, sinon dernière charge connue.
    const kind: LoadKind = ex.equipment === 'Poids du corps' ? 'corps' : ex.equipment === 'Barre' || ex.equipment === 'Machine' ? 'barre' : 'petit';
    const next = ex.timed ? null : overloadHint(perfs.get(normalize(ex.name)), kind)?.next ?? null;
    const kg = ex.equipment === 'Poids du corps' || ex.timed ? '' : numToInput(next?.weight ?? lastWeight(ex.name));
    return [1, 2, 3].map(() => ({
      ...emptySet(ex.name),
      reps: ex.timed ? '' : String(next?.reps ?? 10),
      min: ex.timed ? '1' : '',
      weight: kg,
    }));
  };

  const pickExercise = (ex: ExerciseDef) => {
    const target = pickerTarget;
    setPickerTarget(null);
    setSets((prev) => {
      if (target && target !== 'new') {
        // Renomme tout le bloc (toutes les séries de l'exercice).
        const keys = new Set(groupSets(prev).find((g) => g.sets.some((x) => x.key === target))?.sets.map((x) => x.key));
        return prev.map((s) => (keys.has(s.key) ? { ...s, exercise_name: ex.name } : s));
      }
      // Remplace la ligne vide de départ, sinon ajoute l'exercice à la fin.
      const kept = prev.filter((x) => x.exercise_name.trim() || x.reps || x.weight || x.dist || x.min);
      return [...kept, ...defaultSeries(ex)];
    });
  };

  /** Charge la prochaine séance du programme, avec la charge suggérée pour chaque exercice. */
  const loadProgramSession = useCallback(() => {
    if (!program?.next) return;
    const { next, t } = program;
    const drafts = sessionSets(next.day, next.deload).map((st) => {
      const d = toDraft(st);
      const def = findExercise(st.exercise_name);
      if (!def || def.timed || def.equipment === 'Poids du corps') return d;
      const kind: LoadKind = def.equipment === 'Barre' || def.equipment === 'Machine' ? 'barre' : 'petit';
      const h = overloadHint(perfs.get(normalize(st.exercise_name)), kind)?.next;
      const kg = h?.weight ?? lastWeight(st.exercise_name);
      return { ...d, weight: kg ? numToInput(next.deload ? deloadWeight(kg) : kg) : '' };
    });
    setTitle(`${t.name} · S${next.week} ${next.day.name}${next.deload ? ' (décharge)' : ''}`);
    setCategory(next.day.category ?? 'Musculation');
    const guide = dayNotes(next.day);
    if (guide) setNotes(guide);
    setSets(drafts.length ? drafts : [emptySet()]);
    setActiveRoutineId(null);
    setProgramKey(next.key);
  }, [program, perfs, lastWeight]);

  // Bouton « Faire cette séance » de l'écran Programme.
  const loadReq = route.params?.loadProgram as number | undefined;
  const [handledReq, setHandledReq] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (loadReq && loadReq !== handledReq && program?.next) {
      setHandledReq(loadReq);
      loadProgramSession();
    }
  }, [loadReq, handledReq, program, loadProgramSession]);

  const applyGenerated = (w: GeneratedWorkout) => {
    setGenOpen(false);
    setTitle(w.title);
    setCategory(w.category);
    setSets(w.sets.map(toDraft));
    setActiveRoutineId(null);
  };

  const renameGroup = (keys: string[], name: string) => {
    const k = new Set(keys);
    setSets((prev) => prev.map((s) => (k.has(s.key) ? { ...s, exercise_name: name } : s)));
  };

  /** Applique la suggestion de surcharge progressive à toutes les séries du bloc. */
  const applyHint = (keys: string[], reps: number, weight: number | null) => {
    const k = new Set(keys);
    setSets((prev) =>
      prev.map((s) => (k.has(s.key) ? { ...s, reps: String(reps), weight: weight !== null ? numToInput(weight) : s.weight } : s))
    );
  };

  const removeGroup = (keys: string[]) => {
    const k = new Set(keys);
    setSets((prev) => {
      const next = prev.filter((s) => !k.has(s.key));
      return next.length ? next : [emptySet()];
    });
  };

  const calorieParams = { weightKg, restSec };
  const draftToSetLike = (s: DraftSet) => ({
    exercise_name: s.exercise_name,
    reps: parseInteger(s.reps),
    distance_km: parseDecimal(s.dist),
    duration_minutes: parseDecimal(s.min),
  });
  const draftKcal = estimateWorkoutKcal(
    sets.filter((s) => s.exercise_name.trim()).map(draftToSetLike),
    calorieParams
  );

  const addSeriesAfter = (key: string) => {
    setSets((prev) => {
      const idx = prev.findIndex((s) => s.key === key);
      if (idx < 0) return prev;
      const src = prev[idx];
      const copy: DraftSet = { ...src, key: newKey() };
      let insertAt = idx + 1;
      while (insertAt < prev.length && normalize(prev[insertAt].exercise_name) === normalize(src.exercise_name)) {
        insertAt++;
      }
      const next = [...prev];
      next.splice(insertAt, 0, copy);
      return next;
    });
  };

  const removeSet = (key: string) => {
    setSets((prev) => (prev.length <= 1 ? [emptySet()] : prev.filter((s) => s.key !== key)));
  };

  const resetForm = () => {
    setTitle('');
    setNotes('');
    setCategory('Musculation');
    setSets([emptySet()]);
    setActiveRoutineId(null);
    setProgramKey(null);
  };

  const buildSets = (list: DraftSet[] = sets): NewWorkoutSet[] => {
    const valid = list.filter((s) => s.exercise_name.trim() !== '');
    const numbers = computeSetNumbers(valid);
    return valid.map((s, i) => ({
      exercise_name: s.exercise_name.trim(),
      set_number: numbers[i],
      reps: parseInteger(s.reps),
      weight_kg: parseDecimal(s.weight),
      distance_km: parseDecimal(s.dist),
      duration_minutes: parseDecimal(s.min),
    }));
  };

  // La séance en préparation est envoyée à la montre (si une Galaxy Watch est liée).
  useEffect(() => {
    setWatchDraft(title, buildSets(sets));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, sets]);

  const validate = (list: DraftSet[] = sets, requireTitle = true): NewWorkoutSet[] | null => {
    if (requireTitle && !title.trim()) {
      Alert.alert('Titre manquant', 'Donne un titre à ta séance.');
      return null;
    }
    const built = buildSets(list);
    if (built.length === 0) {
      Alert.alert('Aucun exercice', 'Ajoute au moins un exercice avec un nom.');
      return null;
    }
    return built;
  };

  const handleSaveWorkout = async (list: DraftSet[] = sets, note?: string) => {
    const built = validate(list, list === sets);
    if (!built) return;
    setSaving(true);
    try {
      const workoutId = await saveWorkout(
        {
          title: title.trim() || 'Séance guidée',
          category,
          date: todayISO(),
          notes: [notes.trim(), note].filter(Boolean).join(' · ') || null,
          calories: Math.round(estimateWorkoutKcal(built, calorieParams)),
        },
        built
      );
      if (programKey && list === sets) await markProgramSession(programKey);
      refreshWidget().catch(() => undefined);
      resetForm();
      await load();
      const kcal = Math.round(estimateWorkoutKcal(built, calorieParams));
      const extra = await achievementsAfterWorkout(workoutId);
      celebrate({
        mood: 'joie',
        title: extra.title ?? workoutLine(String(Date.now())),
        text: [
          `${built.length} série${built.length > 1 ? 's' : ''} enregistrée${built.length > 1 ? 's' : ''} · ≈ ${kcal} kcal brûlées`,
          ...extra.lines,
        ].join('\n'),
        duration: extra.lines.length ? 5000 : undefined,
      });
    } catch (e) {
      Alert.alert('Erreur', `Impossible d'enregistrer la séance.\n${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRoutine = async () => {
    const built = validate();
    if (!built) return;
    try {
      await addRoutine(title.trim(), category, built);
      await load();
      Alert.alert('Routine sauvegardée', `« ${title.trim()} » est disponible en 1 clic.`);
    } catch (e) {
      Alert.alert('Erreur', `Impossible de sauver la routine.\n${String(e)}`);
    }
  };

  /* ------------------------------ Routines ------------------------------ */

  const applyRoutine = (r: RoutineTemplate) => {
    const parsed = parseRoutineSets(r);
    setTitle(r.name);
    setCategory(WORKOUT_CATEGORIES.includes(r.category) ? r.category : 'Musculation');
    setSets(parsed.length ? parsed.map(toDraft) : [emptySet()]);
    setActiveRoutineId(r.id);
    setProgramKey(null);
  };

  const confirmDeleteRoutine = (r: RoutineTemplate) => {
    Alert.alert('Supprimer la routine', `Supprimer « ${r.name} » ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteRoutine(r.id);
          if (activeRoutineId === r.id) setActiveRoutineId(null);
          await load();
        },
      },
    ]);
  };

  const confirmDeleteWorkout = (w: WorkoutWithSets) => {
    Alert.alert('Supprimer la séance', `Supprimer « ${w.title} » et toutes ses séries ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteWorkout(w.id);
          await load();
        },
      },
    ]);
  };


  return (
    <Screen title="Entraînement" header={<RestTimer />}>
      <LinkTiles
        items={[
          { emoji: '🏆', title: 'Records', sub: 'Progression et volume', onPress: () => navigation.navigate('Progress') },
          { emoji: '📡', title: 'Sortie GPS', sub: 'Course, vélo en direct', onPress: () => navigation.navigate('Run') },
          { emoji: '🧘', title: 'Échauffement', sub: 'Étirements guidés', onPress: () => navigation.navigate('Mobility') },
          { emoji: '🏠', title: 'Matériel', sub: 'Mon équipement', onPress: () => navigation.navigate('HomeGym') },
        ]}
      />

      <View style={styles.toolRow}>
        <Pressable
          onPress={() => navigation.navigate('Intervals')}
          accessibilityLabel="Minuteur d'intervalles"
          style={({ pressed }) => [styles.toolBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>⏱️</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Intervalles</Text>
            <Text style={styles.hint}>Tabata, EMOM, circuit</Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('Pain')}
          accessibilityLabel="Journal des douleurs"
          style={({ pressed }) => [styles.toolBtn, pains.length ? styles.toolBtnWarn : null, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>🩹</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Douleurs</Text>
            <Text style={styles.hint}>{pains.length ? `${pains.length} en cours` : 'Aucune en cours'}</Text>
          </View>
        </Pressable>
      </View>
      <View style={styles.toolRow}>
        <Pressable
          onPress={() => navigation.navigate('FormCheck')}
          accessibilityLabel="Analyse de mouvement par vidéo"
          style={({ pressed }) => [styles.toolBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>🎥</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Analyse de technique</Text>
            <Text style={styles.hint}>Filme une série : squelette, vitesse de barre, score et conseils</Text>
          </View>
        </Pressable>
      </View>
      <View style={styles.toolRow}>
        <Pressable
          onPress={() => navigation.navigate('Boxing')}
          accessibilityLabel="Coach sac de frappe"
          style={({ pressed }) => [styles.toolBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>🥊</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Sac de frappe</Text>
            <Text style={styles.hint}>Coach boxe : rounds et enchaînements annoncés à la voix</Text>
          </View>
        </Pressable>
      </View>
      <View style={styles.toolRow}>
        <Pressable
          onPress={() => navigation.navigate('Meditation')}
          accessibilityLabel="Mode détente"
          style={({ pressed }) => [styles.toolBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>🧘‍♂️</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Mode détente</Text>
            <Text style={styles.hint}>Méditation, sophrologie, yoga et Pilates guidés à la voix</Text>
          </View>
        </Pressable>
      </View>

      {/* Programme en cours */}
      {program ? (
        <Card>
          <View style={styles.progHead}>
            <Text style={styles.progEmoji}>📅</Text>
            <View style={styles.flex}>
              <Text style={styles.progTitle}>{program.t.name}</Text>
              <Text style={styles.hint}>
                {program.next
                  ? `Semaine ${program.next.week}/${program.t.weeks} · séance ${program.next.day.name}${program.next.deload ? ' · décharge' : ''} · ${program.done}/${totalSessions(program.t)} faites`
                  : 'Programme terminé 🎉'}
              </Text>
            </View>
            <Button label="Voir" variant="ghost" small onPress={() => navigation.navigate('Program')} />
          </View>
          {program.next ? (
            programKey === program.next.key ? (
              <Text style={[styles.hint, styles.progLoaded]}>Séance chargée ci-dessous : elle sera cochée à l'enregistrement.</Text>
            ) : (
              <Button label="Charger la séance du jour" small onPress={loadProgramSession} style={styles.progBtn} />
            )
          ) : null}
        </Card>
      ) : (
        <Pressable
          onPress={() => navigation.navigate('Program')}
          accessibilityLabel="Choisir un programme"
          style={({ pressed }) => [styles.progEmpty, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.progEmoji}>📅</Text>
          <View style={styles.flex}>
            <Text style={styles.progTitle}>Suivre un programme</Text>
            <Text style={styles.hint}>Full body, PPL, maison, triathlon… sur 6 à 12 semaines</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      )}

      {/* Routines en 1 clic */}
      <SectionTitle right={<Text style={styles.hint}>Appui long = supprimer</Text>}>Routines en 1 clic</SectionTitle>
      {routines.length === 0 ? (
        <EmptyText>Aucune routine. Crée une séance puis « Sauver comme routine ».</EmptyText>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.routineList}>
          {routines.map((r) => {
            const count = parseRoutineSets(r).length;
            const active = activeRoutineId === r.id;
            const c = CATEGORY_COLORS[r.category] ?? colors.accent;
            return (
              <Pressable
                key={r.id}
                onPress={() => applyRoutine(r)}
                onLongPress={() => confirmDeleteRoutine(r)}
                delayLongPress={400}
                style={({ pressed }) => [
                  styles.routineCard,
                  { borderColor: active ? c : colors.border, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.routineCategory, { color: c }]}>{r.category}</Text>
                <Text style={styles.routineName} numberOfLines={2}>
                  {r.name}
                </Text>
                <Text style={styles.routineMeta}>
                  {count} série{count > 1 ? 's' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Sorties course & vélo planifiées sur carte */}
      <PlannedRoutes />

      {/* Saisie de séance */}
      <SectionTitle right={<Button label="Vider" variant="ghost" small onPress={resetForm} />}>
        Nouvelle séance
      </SectionTitle>
      <Card>
        {form ? (
          <Pressable
            onPress={() => navigation.navigate('Sleep')}
            accessibilityLabel="Forme du jour"
            style={[styles.formBox, { borderColor: form.level === 'repos' ? colors.danger : form.level === 'léger' ? colors.warning : colors.success }]}
          >
            <Text style={styles.formScore}>{form.score}</Text>
            <View style={styles.flex}>
              <Text style={styles.progTitle}>Forme du jour · {form.label}</Text>
              <Text style={styles.hint}>{form.advice}</Text>
              {form.heart?.note ? <Text style={styles.hint}>❤️ {form.heart.note}</Text> : null}
            </View>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setCoachOpen(true)}
          accessibilityLabel="Coach IA"
          style={({ pressed }) => [styles.coachBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.genEmoji}>🤖</Text>
          <View style={styles.flex}>
            <Text style={styles.coachTitle}>Coach IA</Text>
            <Text style={styles.coachSub}>Séance sur mesure, programme de la semaine, questions</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>

        <Pressable
          onPress={() => setGenOpen(true)}
          accessibilityLabel="Créer ma séance automatiquement"
          style={({ pressed }) => [styles.genBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.genEmoji}>✨</Text>
          <View style={styles.flex}>
            <Text style={styles.genTitle}>Créer ma séance automatiquement</Text>
            <Text style={styles.genSub}>Objectif, zone, durée, matériel → séance prête</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.onAccent} />
        </Pressable>

        {sets.some((x) => x.exercise_name.trim()) ? (
          <Pressable
            onPress={() => setGuided(true)}
            accessibilityLabel="Démarrer la séance guidée"
            style={({ pressed }) => [styles.startBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="play" size={22} color={colors.onSuccess} />
            <Text style={styles.startText}>
              Démarrer en mode guidé · {groupSets(sets).filter((g) => g.name.trim()).length} exercices
            </Text>
          </Pressable>
        ) : null}

        <Field label="Titre" placeholder="Ex. Push day, Fractionné…" value={title} onChangeText={setTitle} />
        <Text style={styles.fieldLabel}>Catégorie</Text>
        <View style={styles.chips}>
          {WORKOUT_CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>

        {groupSets(sets).map((g, gi) => {
          const def = findExercise(g.name);
          const timed = !!def?.timed;
          const cardio = !def && (category === 'Cardio' || cardioMet(g.name) !== null);
          const has = (f: DraftField) => g.sets.some((x) => x[f]);
          const cols: { f: DraftField; label: string; pad: 'number-pad' | 'decimal-pad' }[] = [];
          if ((!timed && !cardio) || has('reps')) cols.push({ f: 'reps', label: 'Reps', pad: 'number-pad' });
          if ((!timed && !cardio) || has('weight')) cols.push({ f: 'weight', label: 'Kg', pad: 'decimal-pad' });
          if (cardio || has('dist')) cols.push({ f: 'dist', label: 'Km', pad: 'decimal-pad' });
          if (timed || cardio || has('min')) cols.push({ f: 'min', label: 'Min', pad: 'decimal-pad' });
          const keys = g.sets.map((x) => x.key);
          const kcal = g.name.trim()
            ? g.sets.reduce((t, x) => t + estimateSetKcal(draftToSetLike(x), calorieParams), 0)
            : 0;
          const kind: LoadKind =
            !def || def.equipment === 'Poids du corps' ? (def ? 'corps' : 'petit') : def.equipment === 'Barre' || def.equipment === 'Machine' ? 'barre' : 'petit';
          const hint = g.name.trim() && !timed && !cardio ? overloadHint(perfs.get(normalize(g.name)), kind) : null;
          const applied =
            !!hint?.next &&
            g.sets.every((x) => parseInteger(x.reps) === hint.next!.reps && (hint.next!.weight === null || parseDecimal(x.weight) === hint.next!.weight));
          return (
            <View key={g.sets[0].key} style={styles.setBox}>
              <View style={styles.nameRow}>
                <Text style={styles.exIndex}>{gi + 1}</Text>
                <Field
                  placeholder="Nom de l'exercice"
                  value={g.name}
                  onChangeText={(v) => renameGroup(keys, v)}
                  containerStyle={styles.nameField}
                  style={styles.nameInput}
                />
                <Pressable
                  onPress={() => setPickerTarget(g.sets[0].key)}
                  hitSlop={6}
                  accessibilityLabel="Choisir dans la bibliothèque"
                  style={({ pressed }) => [styles.libBtn, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Ionicons name="list" size={20} color={colors.accent} />
                </Pressable>
                {def ? (
                  <Pressable
                    onPress={() => setGuideName(def.name)}
                    hitSlop={6}
                    accessibilityLabel={`Tuto ${def.name}`}
                    style={({ pressed }) => [styles.libBtn, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Ionicons name="information-circle-outline" size={22} color={colors.accent} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => removeGroup(keys)}
                  hitSlop={6}
                  accessibilityLabel="Retirer l'exercice"
                  style={({ pressed }) => [styles.libBtn, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Ionicons name="trash-outline" size={19} color={colors.danger} />
                </Pressable>
              </View>

              {hint ? (
                <View style={[styles.hintBox, hint.increase && styles.hintBoxUp]}>
                  <Ionicons name={hint.increase ? 'trending-up' : 'time-outline'} size={16} color={hint.increase ? colors.success : colors.textMuted} />
                  <View style={styles.flex}>
                    <Text style={styles.hintLast}>La dernière fois : {hint.last}</Text>
                    <Text style={styles.hintText}>{hint.text}</Text>
                  </View>
                  {hint.next && !applied ? (
                    <Pressable
                      onPress={() => applyHint(keys, hint.next!.reps, hint.next!.weight)}
                      hitSlop={6}
                      accessibilityLabel="Appliquer la suggestion"
                      style={({ pressed }) => [styles.hintBtn, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={styles.hintBtnText}>Appliquer</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {(() => {
                const risk = g.name.trim() ? riskFor(g.name, pains) : null;
                return risk ? (
                  <Text style={styles.painWarn}>
                    🩹 Sollicite ta zone douloureuse ({zoneOf(risk.zone).label.toLowerCase()}) : allège ou remplace cet exercice.
                  </Text>
                ) : null;
              })()}
              {def?.equipment === 'Barre' ? (
                <PlateLine kg={Math.max(0, ...g.sets.map((x) => parseDecimal(x.weight) ?? 0)) || null} />
              ) : null}

              <View style={styles.colHead}>
                <Text style={[styles.colLabel, styles.colSet]}>Série</Text>
                {cols.map((c) => (
                  <Text key={c.f} style={[styles.colLabel, styles.colField]}>
                    {c.label}
                  </Text>
                ))}
                <View style={styles.colDel} />
              </View>
              {g.sets.map((x, si) => (
                <View key={x.key} style={styles.serieRow}>
                  <Text style={[styles.serieNum, styles.colSet]}>{si + 1}</Text>
                  {cols.map((c) => (
                    <Field
                      key={c.f}
                      containerStyle={styles.colField}
                      style={styles.serieInput}
                      keyboardType={c.pad}
                      placeholder="—"
                      value={x[c.f]}
                      onChangeText={(v) => updateSet(x.key, c.f, v)}
                    />
                  ))}
                  <Pressable
                    onPress={() => removeSet(x.key)}
                    hitSlop={8}
                    accessibilityLabel={`Retirer la série ${si + 1}`}
                    style={styles.colDel}
                  >
                    <Ionicons name="remove-circle-outline" size={20} color={colors.textDim} />
                  </Pressable>
                </View>
              ))}
              <View style={styles.exFooter}>
                <Pressable
                  onPress={() => addSeriesAfter(g.sets[g.sets.length - 1].key)}
                  hitSlop={6}
                  accessibilityLabel="Ajouter une série"
                  style={styles.addSerie}
                >
                  <Ionicons name="add" size={18} color={colors.accent} />
                  <Text style={styles.addSerieText}>Série</Text>
                </Pressable>
                {kcal > 0 ? (
                  <Text style={styles.setKcal}>
                    {def ? '' : 'Hors bibliothèque · '}≈ {Math.round(kcal)} kcal
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}

        <View style={styles.addRow}>
          <Button
            label="＋ Ajouter un exercice"
            variant="primary"
            onPress={() => setPickerTarget('new')}
            style={styles.addHalf}
          />
          <Button label="Saisie libre" variant="secondary" onPress={addExercise} style={styles.addHalfLast} />
        </View>

        <MusclesSummary names={sets.filter((x) => x.exercise_name.trim()).map((x) => x.exercise_name)} />

        {draftKcal > 0 ? (
          <View style={styles.totalKcal}>
            <Text style={styles.totalKcalLabel}>Dépense estimée de la séance</Text>
            <Text style={styles.totalKcalValue}>≈ {Math.round(draftKcal)} kcal</Text>
          </View>
        ) : null}

        <Field
          label="Notes (optionnel)"
          placeholder="Ressenti, RPE, météo…"
          value={notes}
          onChangeText={setNotes}
          multiline
          style={styles.notes}
        />

        <Button
          label="▶  Démarrer la séance guidée"
          onPress={() => {
            if (!sets.some((x) => x.exercise_name.trim())) {
              Alert.alert('Aucun exercice', 'Ajoute au moins un exercice (ou crée ta séance automatiquement).');
              return;
            }
            setGuided(true);
          }}
          style={styles.routineBtn}
        />
        <Button label="Enregistrer sans guidage" variant="success" onPress={() => handleSaveWorkout()} loading={saving} style={styles.routineBtn} />
        <Button label="Sauver comme routine" variant="secondary" onPress={handleSaveRoutine} style={styles.routineBtn} />
      </Card>

      {/* Activités Samsung Health (via Health Connect) */}
      <SectionTitle
        right={<Button label={syncing ? 'Synchro…' : 'Synchroniser'} variant="ghost" small onPress={sync} disabled={syncing} />}
      >
        Activités Samsung Health
      </SectionTitle>
      {hcStatus === 'no_permission' || hcStatus === 'unavailable' || hcStatus === 'update_required' ? (
        <Card>
          <EmptyText>
            {hcStatus === 'no_permission'
              ? "Autorise FitTracker à lire tes activités dans Health Connect pour récupérer les séances de ta montre."
              : "Health Connect est nécessaire pour récupérer les séances de ta montre."}
          </EmptyText>
          <Button
            label={hcStatus === 'no_permission' ? "Autoriser l'accès aux activités" : 'Installer Health Connect'}
            onPress={connectHealth}
          />
        </Card>
      ) : null}
      {hcInfo && hcInfo.status !== 'no_permission' ? (
        <Pressable onPress={() => setHcHelp((v) => !v)} accessibilityLabel="Diagnostic de la synchronisation">
          <Text style={styles.hcInfo}>
            {hcInfo.status === 'ok'
              ? `Health Connect : ${hcInfo.found ?? 0} activité${(hcInfo.found ?? 0) > 1 ? 's' : ''} sur 30 jours` +
                (hcInfo.lastStart ? ` · dernière le ${new Date(hcInfo.lastStart).toLocaleDateString('fr-FR')}` : '') +
                (hcInfo.sources && Object.keys(hcInfo.sources).length
                  ? ` · ${Object.entries(hcInfo.sources).map(([k, v]) => `${k} ${v}`).join(', ')}`
                  : '')
              : `Synchronisation en erreur${hcInfo.error ? ` : ${hcInfo.error.slice(0, 80)}` : ''}`}
            {'  '}
            <Text style={styles.hcLink}>{hcHelp ? 'Masquer' : 'Une activité manque ?'}</Text>
          </Text>
          {hcHelp ? (
            <View style={styles.hcHelp}>
              <Text style={styles.hcHelpText}>
                FitTracker lit les séances que Samsung Health copie dans Health Connect. Si une course n’apparaît pas :
              </Text>
              <Text style={styles.hcHelpText}>
                1. Samsung Health › ⋮ › Paramètres › Health Connect : vérifie que « Exercice » est autorisé en écriture.
              </Text>
              <Text style={styles.hcHelpText}>
                2. Ouvre Samsung Health pour forcer la synchro (la montre doit être synchronisée avec le téléphone).
              </Text>
              <Text style={styles.hcHelpText}>3. Reviens ici et appuie sur « Synchroniser ».</Text>
              <Button label="Synchroniser" small onPress={() => sync()} loading={syncing} style={{ marginTop: spacing.sm }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {healthActs.length === 0 && hcStatus !== 'no_permission' && hcStatus !== 'unavailable' ? (
        <Card>
          <EmptyText>
            {hcStatus === 'error'
              ? 'Synchronisation impossible pour le moment.'
              : 'Aucune activité sur les 30 derniers jours. Vérifie que Samsung Health partage les « Activités » avec Health Connect.'}
          </EmptyText>
        </Card>
      ) : (
        healthActs.map((a) => <HealthActivityCard key={a.id} activity={a} />)
      )}

      <CoachSheet
        visible={coachOpen}
        onClose={() => setCoachOpen(false)}
        onUseSession={(ai: AiSession, startGuided: boolean) => {
          setCoachOpen(false);
          setTitle(ai.title);
          setCategory(ai.category);
          setSets(sessionToSets(ai).map(toDraft));
          setActiveRoutineId(null);
          if (startGuided) setPendingGuided(true);
        }}
      />
      <GuidedSession
        visible={guided}
        title={title}
        sets={sets}
        restSec={restSec}
        onClose={() => setGuided(false)}
        onFinish={(doneSets, minutes) => {
          setGuided(false);
          handleSaveWorkout(doneSets as DraftSet[], `séance guidée · ${minutes} min`);
        }}
      />
      <ExerciseGuideSheet name={guideName} onClose={() => setGuideName(null)} />
      <WorkoutGenerator
        visible={genOpen}
        onClose={() => setGenOpen(false)}
        onUse={applyGenerated}
        lastWeight={lastWeight}
      />
      <ExercisePicker
        visible={pickerTarget !== null}
        weightKg={weightKg}
        onClose={() => setPickerTarget(null)}
        onPick={pickExercise}
      />

      {/* Historique */}
      <SectionTitle right={<Text style={styles.hint}>Appui long = supprimer</Text>}>Historique récent</SectionTitle>
      {recent.length === 0 ? (
        <Card>
          <EmptyText>Aucune séance pour l'instant.</EmptyText>
        </Card>
      ) : (
        recent.map((w) => <WorkoutCard key={w.id} workout={w} onLongPress={() => confirmDeleteWorkout(w)} />)
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hcInfo: { color: colors.textDim, fontSize: 12, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  hcLink: { color: colors.accent, fontWeight: '700' },
  hcHelp: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  hcHelpText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  genEmoji: { fontSize: 26 },
  coachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  coachTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  coachSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.success,
    borderRadius: radius.pill,
    paddingVertical: 14,
    marginBottom: spacing.md,
  },
  startText: { color: colors.onSuccess, fontWeight: '800', fontSize: 15 },
  genTitle: { color: colors.onAccent, fontSize: 16, fontWeight: '800' },
  genSub: { color: colors.onAccent, opacity: 0.85, fontSize: 12, marginTop: 2 },
  exIndex: { color: colors.accent, fontWeight: '900', fontSize: 16, width: 22, marginTop: 12 },
  nameInput: { fontWeight: '700', fontSize: 15, paddingHorizontal: 10 },
  colHead: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs, marginBottom: 2 },
  colLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  colSet: { width: 40, textAlign: 'center' },
  colField: { flex: 1, marginHorizontal: 3, marginBottom: 0 },
  colDel: { width: 28, alignItems: 'center' },
  serieRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  serieNum: { color: colors.text, fontWeight: '800', fontSize: 15 },
  serieInput: { textAlign: 'center', paddingVertical: 8, fontWeight: '700' },
  exFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  addSerie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addSerieText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  hint: { color: colors.textDim, fontSize: 11 },
  progHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progEmoji: { fontSize: 24 },
  toolRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  toolBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: 'transparent' },
  toolBtnWarn: { borderColor: colors.warning },
  painWarn: { color: colors.warning, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  formBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  formScore: { color: colors.text, fontSize: 24, fontWeight: '800', minWidth: 40, textAlign: 'center' },
  progEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  progTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  progLoaded: { marginTop: spacing.sm },
  progBtn: { marginTop: spacing.sm },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    marginBottom: 8,
  },
  hintBoxUp: { borderColor: colors.success },
  hintLast: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  hintText: { color: colors.text, fontSize: 12, marginTop: 1 },
  hintBtn: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  hintBtnText: { color: colors.onAccent, fontSize: 12, fontWeight: '700' },
  routineList: { marginBottom: spacing.sm },
  routineCard: {
    width: 150,
    minHeight: 96,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: spacing.md,
    marginRight: spacing.sm,
    justifyContent: 'space-between',
  },
  routineCategory: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  routineName: { color: colors.text, fontSize: 15, fontWeight: '700', marginVertical: 4 },
  routineMeta: { color: colors.textMuted, fontSize: 12 },
  fieldLabel: { color: colors.textMuted, fontSize: 12, marginBottom: 6, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  setBox: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  setHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  setTitle: { color: colors.accent, fontWeight: '700', fontSize: 14 },
  setActions: { flexDirection: 'row' },
  removeBtn: { marginLeft: 6, minWidth: 38 },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, marginRight: 6, marginBottom: 0 },
  metricLast: { marginRight: 0 },
  addRow: { flexDirection: 'row', marginBottom: spacing.md },
  addHalf: { flex: 1, marginRight: 6 },
  addHalfLast: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start' },
  nameField: { flex: 1 },
  libBtn: {
    marginLeft: 3,
    width: 38,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  setKcal: { color: colors.success, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  totalKcal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  totalKcalLabel: { color: colors.text, fontWeight: '600' },
  totalKcalValue: { color: colors.success, fontWeight: '800', fontSize: 18 },
  notes: { minHeight: 60, textAlignVertical: 'top' },
  routineBtn: { marginTop: spacing.sm },
});
