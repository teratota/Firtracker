import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Card, Chip, Screen, SectionTitle } from '../components/ui';
import BoxingSession, { BoxingResult } from '../components/BoxingSession';
import CombatProto from '../components/CombatProto';
import TechniqueSheet from '../components/TechniqueSheet';
import StrikeSheet from '../components/StrikeSheet';
import { BoxStrike, BoxingConfig, boxingTitle, buildPlan, CALL_STYLES, comboSpeech, DEFAULT_BOXING, DISCIPLINES, GLOSSARY, LEVELS, levelHelp, roundTheme, STRIKES, strikeLabel, TEMPOS, themeLabel } from '../boxing/boxing';
import { CATEGORY_LABELS, MartialId, TechCategory, TECHNIQUES, techniquesOf } from '../martial/techniques';
import { liveAvailable } from '../../modules/pose-analysis';
import { getSettings, saveWorkout } from '../db/database';
import { estimateWorkoutKcal } from '../data/exercises';
import { colors, radius, spacing } from '../theme';
import { formatClock, todayISO } from '../utils/format';
import type { NewWorkoutSet } from '../types';

const KEY = 'fittracker.boxing';

interface Prefs extends BoxingConfig {
  voice: boolean;
  listen: boolean;
  camera: boolean;
}

const DEFAULT_PREFS: Prefs = { ...DEFAULT_BOXING, voice: true, listen: true, camera: false };

function readPrefs(): Prefs {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Coach sac de frappe : réglages, lancement de la séance guidée, bilan et enregistrement. */
export default function BoxingScreen() {
  const navigation = useNavigation<any>();
  const [p, setP] = useState<Prefs>(readPrefs);
  const [open, setOpen] = useState(false);
  const [fight, setFight] = useState(false);
  const [result, setResult] = useState<BoxingResult | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [tech, setTech] = useState<MartialId | null>(null);
  const [strike, setStrike] = useState<BoxStrike | null>(null);
  const martial = p.discipline !== 'boxe';
  // Pas de numéros en karaté / kung-fu : on retombe sur les noms.
  const style = martial && p.style === 'numeros' ? 'noms' : p.style;
  const disc = DISCIPLINES.find((d) => d.id === p.discipline)!;

  const update = (patch: Partial<Prefs>) => {
    const next = { ...p, ...patch };
    setP(next);
    Storage.setItemSync(KEY, JSON.stringify(next));
  };

  const config: BoxingConfig = useMemo(
    () => ({ discipline: p.discipline, level: p.level, rounds: p.rounds, roundSec: p.roundSec, restSec: p.restSec, tempo: p.tempo, style, stance: p.stance, kicks: p.kicks, defense: p.defense }),
    [p.discipline, p.level, p.rounds, p.roundSec, p.restSec, p.tempo, style, p.stance, p.kicks, p.defense]
  );
  const preview = useMemo(() => buildPlan(config, 42), [config]);
  const examples = preview.calls.filter((c) => c.kind === 'combo' && c.combo!.length >= 2).slice(3, 6);

  const save = async (r: BoxingResult) => {
    const st = await getSettings();
    const sets: NewWorkoutSet[] = [];
    let left = r.workSec;
    for (let i = 1; left > 5 && i <= config.rounds; i++) {
      const s = Math.min(config.roundSec, left);
      left -= s;
      sets.push({ exercise_name: 'Sac de frappe', set_number: i, reps: null, weight_kg: null, distance_km: null, duration_minutes: Math.round((s / 60) * 10) / 10 });
    }
    if (!sets.length) return Alert.alert('Trop court', 'Moins de 5 secondes boxées : rien à enregistrer.');
    const notes = [
      `Coach ${martial ? disc.label.toLowerCase() + ' au sac' : 'sac de frappe'} · ${LEVELS.find((l) => l.id === config.level)?.label}`,
      `${r.roundsDone}/${config.rounds} rounds`,
      `${r.strikesCalled} coups demandés`,
      r.hits !== null ? `~${r.hits} coups détectés` : null,
      r.guardPct !== null ? `garde haute ${r.guardPct} %` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    await saveWorkout(
      {
        title: boxingTitle(config),
        category: 'Cardio',
        date: todayISO(),
        notes,
        calories: Math.round(estimateWorkoutKcal(sets, { weightKg: st.body_weight_kg, restSec: Math.min(st.rest_seconds, config.restSec) })),
      },
      sets
    );
    Alert.alert('Séance enregistrée', `« ${boxingTitle(config)} » est dans ton historique.`);
    setResult(null);
  };

  const step = (label: string, value: number, display: string, onChange: (v: number) => void, delta: number, min: number, max: number) => (
    <View style={styles.stepper} key={label}>
      <Text style={[styles.muted, styles.flex]}>{label}</Text>
      <Pressable onPress={() => onChange(Math.max(min, value - delta))} hitSlop={8} style={styles.stepBtn} accessibilityLabel={`${label} moins`}>
        <Ionicons name="remove" size={18} color={colors.accent} />
      </Pressable>
      <Text style={styles.stepVal}>{display}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + delta))} hitSlop={8} style={styles.stepBtn} accessibilityLabel={`${label} plus`}>
        <Ionicons name="add" size={18} color={colors.accent} />
      </Pressable>
    </View>
  );
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void, sub?: string) => (
    <View style={styles.stepper} key={label}>
      <View style={styles.flex}>
        <Text style={styles.muted}>{label}</Text>
        {sub ? <Text style={styles.small}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.border }} />
    </View>
  );

  return (
    <Screen title="Sac de frappe" subtitle={disc.subtitle}>
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      <View style={styles.discRow}>
        {DISCIPLINES.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => update({ discipline: d.id })}
            style={[styles.disc, p.discipline === d.id && styles.discOn]}
            accessibilityLabel={d.label}
            accessibilityState={{ selected: p.discipline === d.id }}
          >
            <Text style={styles.discEmoji}>{d.emoji}</Text>
            <Text style={[styles.discText, p.discipline === d.id && styles.discTextOn]}>{d.label}</Text>
          </Pressable>
        ))}
      </View>

      {result ? (
        <Card style={styles.mb}>
          <Text style={styles.title}>{result.completed ? `Séance terminée ${disc.emoji}` : 'Séance arrêtée'}</Text>
          <View style={styles.statsRow}>
            <Stat value={`${result.roundsDone}/${config.rounds}`} label="rounds" />
            <Stat value={formatClock(result.workSec)} label="boxé" />
            <Stat value={String(result.strikesCalled)} label="coups demandés" />
          </View>
          {result.hits !== null || result.guardPct !== null ? (
            <View style={styles.statsRow}>
              {result.hits !== null ? <Stat value={`~${result.hits}`} label="coups détectés" /> : null}
              {result.guardPct !== null ? <Stat value={`${result.guardPct} %`} label="garde haute" /> : null}
            </View>
          ) : null}
          {result.guardPct !== null ? (
            <Text style={styles.small}>
              {result.guardPct >= 85
                ? 'Garde solide, les mains reviennent bien au visage.'
                : result.guardPct >= 65
                  ? 'Garde correcte, mais les mains traînent parfois en bas : ramène-les au menton après chaque coup.'
                  : 'Garde souvent basse : pense « frappe, et retour au menton » à chaque coup, même fatigué.'}
            </Text>
          ) : null}
          <View style={[styles.row, styles.mt]}>
            <Button label="Fermer" variant="secondary" onPress={() => setResult(null)} style={styles.flex} />
            <Button label="Enregistrer" onPress={() => save(result).catch((e) => Alert.alert('Erreur', String(e)))} style={styles.flex} />
          </View>
        </Card>
      ) : null}

      <Button label={`${disc.emoji}  Démarrer · ${formatClock(preview.total)}`} variant="success" onPress={() => setOpen(true)} style={styles.mb} />
      {liveAvailable && !martial ? (
        <Button label="🥊  Combat réel en 3D (prototype)" variant="secondary" onPress={() => setFight(true)} style={styles.mb} />
      ) : null}

      <SectionTitle>Niveau</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {LEVELS.map((l) => (
            <Chip key={l.id} label={l.label} selected={p.level === l.id} onPress={() => update({ level: l.id })} />
          ))}
        </View>
        <Text style={styles.small}>{levelHelp(p.level, p.discipline)}</Text>
        <Text style={[styles.muted, styles.mt]}>Rythme des consignes</Text>
        <View style={[styles.chips, styles.mtXs]}>
          {TEMPOS.map((t) => (
            <Chip key={t.id} label={t.label} selected={p.tempo === t.id} onPress={() => update({ tempo: t.id })} />
          ))}
        </View>
        <Text style={styles.small}>Rounds : {Array.from({ length: p.rounds }, (_, i) => themeLabel(roundTheme(config, i + 1), style, p.discipline)).join(' · ')}</Text>
      </Card>

      <SectionTitle>Rounds</SectionTitle>
      <Card>
        {step('Rounds', p.rounds, String(p.rounds), (rounds) => update({ rounds }), 1, 1, 15)}
        {step('Durée d’un round', p.roundSec, formatClock(p.roundSec), (roundSec) => update({ roundSec }), 30, 30, 300)}
        {step('Repos', p.restSec, formatClock(p.restSec), (restSec) => update({ restSec }), 15, 0, 180)}
      </Card>

      <SectionTitle>Consignes</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {CALL_STYLES.filter((cs) => !martial || cs.id !== 'numeros').map((cs) => (
            <Chip
              key={cs.id}
              label={martial && cs.id === 'noms' ? (p.discipline === 'karate' ? 'Noms japonais' : 'Noms chinois') : martial && cs.id === 'simple' ? 'En français' : cs.label}
              selected={style === cs.id}
              onPress={() => update({ style: cs.id })}
            />
          ))}
        </View>
        <Text style={styles.small}>
          {martial
            ? style === 'simple'
              ? 'Chaque technique est décrite en français : « coup de poing droit », « coup de pied de face », « blocage haut »…'
              : p.discipline === 'karate'
                ? 'Le vocabulaire des dojos : oi-zuki, mae-geri, age-uke… Ouvre le wiki ci-dessous pour apprendre chaque technique.'
                : 'Les noms chinois : chong quan, tan tui, pak sao… Ouvre le wiki ci-dessous pour apprendre chaque technique.'
            : CALL_STYLES.find((cs) => cs.id === p.style)?.help}
        </Text>
        {style === 'simple' ? (
          <View style={[styles.chips, styles.mtXs]}>
            <Chip label="Droitier (gauche devant)" selected={p.stance !== 'gaucher'} onPress={() => update({ stance: 'droitier' })} />
            <Chip label="Gaucher (droite devant)" selected={p.stance === 'gaucher'} onPress={() => update({ stance: 'gaucher' })} />
          </View>
        ) : null}
        {examples.length ? (
          <Text style={styles.small}>
            Exemples : {examples.map((c) => `« ${martial ? c.combo!.map((s) => strikeLabel(s, style, 'display', p.stance)).join(', ') : comboSpeech(c.combo!, style, p.stance)} »`).join(', ')}
          </Text>
        ) : null}
        {martial
          ? toggle('Blocages', p.defense, (defense) => update({ defense }), 'Blocage puis contre-attaque dans les enchaînements')
          : toggle('Défense', p.defense, (defense) => update({ defense }), 'Esquives, retraits, parades dans les enchaînements')}
        {martial ? null : toggle('Coups de pied et genou', p.kicks, (kicks) => update({ kicks }), 'Low kick, middle, teep, genou (kick-boxing, boxe thaï)')}
        {toggle('Annonces vocales', p.voice, (voice) => update({ voice }))}
        {toggle('Commandes vocales', p.listen, (listen) => update({ listen }), 'Dis « pause », « reprends » ou « stop », sans enlever les gants')}
        {liveAvailable && !martial
          ? toggle('Vérifier ma garde (caméra)', p.camera, (camera) => update({ camera }), 'Pose le téléphone à 2–3 m, de face ou de côté : rappel « garde haute » si une main reste basse, coups comptés (estimation)')
          : null}
      </Card>

      {martial ? <MartialWiki discipline={p.discipline as 'karate' | 'kungfu'} onOpen={setTech} /> : null}

      {martial ? null : (
        <Pressable onPress={() => setShowHelp(!showHelp)} style={styles.helpHead} accessibilityLabel="Aide-mémoire des coups">
          <SectionTitle>Aide-mémoire des coups</SectionTitle>
          <Ionicons name={showHelp ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
        </Pressable>
      )}
      {showHelp && !martial ? (
        <Card>
          {GLOSSARY.filter((g) => (p.kicks || !STRIKES[g.strike].kick) && (p.defense || !STRIKES[g.strike].defense)).map((g) => (
            <Pressable key={g.strike} style={styles.glossRow} onPress={() => setStrike(g.strike)} accessibilityLabel={`Animation ${STRIKES[g.strike].short}`}>
              <Text style={styles.glossName}>
                {STRIKES[g.strike].number ? `${STRIKES[g.strike].number} · ` : ''}
                {p.style === 'simple' ? strikeLabel(g.strike, 'simple', 'display', p.stance) : STRIKES[g.strike].short}
              </Text>
              <Text style={[styles.small, styles.flex]}>
                {g.text}
                {p.style === 'simple' && strikeLabel(g.strike, 'simple', 'display', p.stance) !== STRIKES[g.strike].short ? ` En club : « ${STRIKES[g.strike].short} ».` : ''}
              </Text>
              <Ionicons name="play-circle-outline" size={20} color={colors.accent} style={styles.glossPlay} />
            </Pressable>
          ))}
          <Text style={[styles.small, styles.mt]}>Touche un coup pour voir son animation en 3D. Avant = bras ou jambe de devant dans ta garde (le gauche pour un droitier). Les rafales : frappe sans t’arrêter jusqu’au signal.</Text>
        </Card>
      ) : null}

      <StrikeSheet strike={strike} stance={p.stance} onClose={() => setStrike(null)} />
      <TechniqueSheet id={tech} stance={p.stance} onClose={() => setTech(null)} />

      <CombatProto visible={fight} stance={p.stance} onClose={() => setFight(false)} />

      <BoxingSession
        visible={open}
        config={config}
        voice={p.voice}
        listen={p.listen}
        camera={p.camera && !martial}
        onClose={() => setOpen(false)}
        onDone={(r) => {
          setOpen(false);
          setResult(r);
        }}
      />
    </Screen>
  );
}

const CATEGORY_ORDER: TechCategory[] = ['poing', 'main', 'coude', 'pied', 'genou', 'blocage'];

/** Wiki : toutes les techniques de la discipline, par catégorie ; un appui ouvre la fiche animée. */
function MartialWiki({ discipline, onOpen }: { discipline: 'karate' | 'kungfu'; onOpen: (id: MartialId) => void }) {
  const ids = techniquesOf(discipline);
  return (
    <>
      <SectionTitle>Wiki des techniques</SectionTitle>
      <Text style={[styles.small, styles.wikiIntro]}>Touche une technique pour voir son animation, ses étapes et les erreurs à éviter.</Text>
      {CATEGORY_ORDER.map((cat) => {
        const list = ids.filter((id) => TECHNIQUES[id].category === cat);
        if (!list.length) return null;
        return (
          <Card key={cat} style={styles.wikiCard}>
            <Text style={styles.wikiCat}>{CATEGORY_LABELS[cat]}</Text>
            {list.map((id) => {
              const t = TECHNIQUES[id];
              return (
                <Pressable key={id} onPress={() => onOpen(id)} style={styles.wikiRow} accessibilityLabel={`Fiche ${t.name}`}>
                  <View style={styles.flex}>
                    <Text style={styles.wikiName}>
                      {t.name} <Text style={styles.wikiNative}>{t.native}</Text>
                    </Text>
                    <Text style={styles.wikiMeaning} numberOfLines={1}>
                      {t.meaning} · {t.style}
                    </Text>
                  </View>
                  <Ionicons name="play-circle-outline" size={22} color={colors.accent} />
                </Pressable>
              );
            })}
          </Card>
        );
      })}
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.sm },
  mtXs: { marginTop: spacing.xs },
  mb: { marginBottom: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.sm },
  stepBtn: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 6 },
  stepVal: { color: colors.text, fontSize: 16, fontWeight: '800', minWidth: 64, textAlign: 'center' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.md },
  stat: { alignItems: 'center', flex: 1 },
  statVal: { color: colors.text, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textDim, fontSize: 11 },
  helpHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glossRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, alignItems: 'flex-start' },
  discRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  disc: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.border },
  discOn: { borderColor: colors.accent, backgroundColor: colors.cardAlt },
  discEmoji: { fontSize: 22 },
  discText: { color: colors.textMuted, fontWeight: '700', fontSize: 13, marginTop: 2 },
  discTextOn: { color: colors.text },
  wikiIntro: { marginTop: 0, marginBottom: spacing.sm },
  wikiCard: { marginBottom: spacing.sm },
  wikiCat: { color: colors.textDim, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  wikiRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  wikiName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  wikiNative: { color: colors.textMuted, fontWeight: '400', fontSize: 13 },
  wikiMeaning: { color: colors.textDim, fontSize: 12, marginTop: 1 },
  glossPlay: { marginTop: 4 },
  glossName: { color: colors.text, fontWeight: '800', width: 120, fontSize: 13, marginTop: 6 },
});
