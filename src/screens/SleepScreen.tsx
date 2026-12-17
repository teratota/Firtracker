import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import MascotBubble from '../components/MascotBubble';
import { Hypnogram, ScoreRing, SleepBars, StageBar } from '../components/SleepCharts';
import { deleteSleepNight, setSleepJournalFactor, SleepFactor } from '../db/database';
import { ensureClient } from '../health/steps';
import {
  addManualNight,
  bedtimeFor,
  fmtMin,
  hasSleepPermission,
  hhmm,
  JOURNAL_FACTORS,
  loadSleepOverview,
  minutesToClock,
  Night,
  requestSleepAccess,
  saveSleepPrefs,
  scoreLabel,
  shiftDay,
  SleepOverview,
  SleepPrefs,
  sleepScore,
  STAGE_INFO,
  syncSleep,
} from '../sleep/sleep';
import { applyBedtimeReminder, reminderMinutes } from '../sleep/reminder';
import { Mood } from '../mascots/reactions';
import { colors, radius, spacing } from '../theme';
import { formatLongDate, formatShortDate, todayISO } from '../utils/format';

type Access = 'ok' | 'no_permission' | 'unavailable' | 'unknown';

function nightMood(score: number | null, min: number, goal: number): { mood: Mood; text: string } {
  if (score === null) return { mood: 'dodo', text: 'Pas encore de nuit enregistrée… Ajoute-la ou porte ta montre cette nuit 😴' };
  if (score >= 85) return { mood: 'joie', text: `Nuit au top (${fmtMin(min)}) ! Batteries rechargées 🔋` };
  if (score >= 70) return { mood: 'content', text: `Bonne nuit de ${fmtMin(min)}. Continue comme ça 👍` };
  if (min < goal - 90) return { mood: 'fatigue', text: `Seulement ${fmtMin(min)}… Ce soir, on se couche plus tôt ? 🥱` };
  return { mood: 'bof', text: `Nuit un peu agitée (${fmtMin(min)}). Regarde ce qui a pu la perturber 🤔` };
}

export default function SleepScreen() {
  const navigation = useNavigation<any>();
  const [ov, setOv] = useState<SleepOverview | null>(null);
  const [range, setRange] = useState<7 | 30>(7);
  const [selected, setSelected] = useState<string | null>(null);
  const [access, setAccess] = useState<Access>('unknown');
  const [syncing, setSyncing] = useState(false);
  const [width, setWidth] = useState(320);
  const [showAdd, setShowAdd] = useState(false);
  const [addWake, setAddWake] = useState(0); // 0 = cette nuit, 1 = nuit d'avant…
  const [addBed, setAddBed] = useState(23 * 60);
  const [addUp, setAddUp] = useState(7 * 60);

  const reload = useCallback(async () => {
    const o = await loadSleepOverview(todayISO(), 30);
    setOv(o);
    setSelected((cur) => cur ?? o.lastNight?.date ?? todayISO());
    setAddUp(o.prefs.wakeMin);
    setAddBed(((bedtimeFor(o.prefs) % 1440) + 1440) % 1440);
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const client = await ensureClient().catch(() => 'unavailable' as const);
      if (client !== 'ok') setAccess('unavailable');
      else setAccess((await hasSleepPermission()) ? 'ok' : 'no_permission');
      await syncSleep(35);
      await reload();
    } finally {
      setSyncing(false);
    }
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
      sync().catch(() => undefined);
    }, [reload, sync])
  );

  const prefs = ov?.prefs;
  const days = ov?.days ?? [];
  const shown = range === 7 ? days.slice(-7) : days;
  const nightDates = days.filter((d) => d.night).map((d) => d.date);
  const day = days.find((d) => d.date === selected) ?? null;
  const night: Night | null = day?.night ?? null;
  const detail = useMemo(
    () => (night && prefs ? sleepScore(night, prefs.goalMin, ov?.regularity?.score ?? null) : null),
    [night, prefs, ov]
  );
  const mood = nightMood(day?.score ?? null, night?.duration_min ?? 0, prefs?.goalMin ?? 450);
  const naps = days.flatMap((d) => d.naps).reverse();
  const tonight = todayISO();
  const journalToday = ov?.journal[tonight];

  const moveNight = (dir: -1 | 1) => {
    if (!selected) return;
    const idx = nightDates.indexOf(selected);
    const next = idx === -1 ? nightDates[nightDates.length - 1] : nightDates[idx + dir];
    if (next) setSelected(next);
  };

  const updatePrefs = async (patch: Partial<SleepPrefs>) => {
    if (!ov) return;
    const p = { ...ov.prefs, ...patch };
    setOv({ ...ov, prefs: p });
    await saveSleepPrefs(p);
    if (p.reminder || 'reminder' in patch) {
      const ok = await applyBedtimeReminder(p);
      if (!ok && p.reminder) {
        Alert.alert('Notifications', 'Autorise les notifications de FitTracker pour recevoir le rappel du coucher.');
        const off = { ...p, reminder: false };
        setOv({ ...ov, prefs: off });
        await saveSleepPrefs(off);
      }
    }
  };

  const toggleFactor = async (k: SleepFactor) => {
    const cur = !!journalToday?.[k];
    await setSleepJournalFactor(tonight, k, !cur);
    await reload();
  };

  const askAccess = async () => {
    const r = await requestSleepAccess();
    if (r === 'ok') sync();
    else if (r === 'unavailable') setAccess('unavailable');
    else Alert.alert('Health Connect', "L'accès au sommeil n'a pas été accordé. Tu peux l'autoriser dans Health Connect → FitTracker.");
  };

  const saveManual = async () => {
    const wake = shiftDay(todayISO(), -addWake);
    await addManualNight(wake, addBed, addUp);
    setShowAdd(false);
    setSelected(wake);
    await reload();
  };

  const removeNight = (n: Night) => {
    if (n.source !== 'manuel') return;
    Alert.alert('Supprimer cette nuit ?', `${formatShortDate(n.date)} · ${fmtMin(n.duration_min)}`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          for (const id of n.id.split('+')) await deleteSleepNight(id);
          setSelected(null);
          await reload();
        },
      },
    ]);
  };

  const inner = Math.max(200, width - spacing.md * 2);

  return (
    <Screen title="Sommeil" subtitle="Nuits, récupération et habitudes" refreshing={syncing} onRefresh={sync}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
          <Ionicons name="chevron-back" size={18} color={colors.accent} />
          <Text style={styles.backText}>Accueil</Text>
        </Pressable>

        <MascotBubble key={`${mood.mood}-${selected}`} mood={mood.mood} text={mood.text} size={84} style={styles.bubble} />

        <Pressable
          onPress={() => navigation.navigate('Meditation', { program: 'sommeil', at: Date.now() })}
          accessibilityLabel="Méditation d'endormissement"
          style={({ pressed }) => [styles.medLink, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.medEmoji}>😴</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.medTitle}>Méditation d'endormissement</Text>
            <Text style={styles.medSub}>Respiration 4-7-8 et relâchement guidé, à écouter au lit</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
        </Pressable>

        {access === 'no_permission' ? (
          <Card>
            <Text style={styles.title}>Autoriser le sommeil de la montre</Text>
            <Text style={styles.muted}>
              Samsung Health envoie tes nuits (et leurs phases) à Health Connect. FitTracker a besoin de ton accord pour
              les lire.
            </Text>
            <Button label="Autoriser l'accès au sommeil" onPress={askAccess} style={styles.mt} />
          </Card>
        ) : access === 'unavailable' ? (
          <Card>
            <Text style={styles.muted}>
              Health Connect n'est pas disponible : ajoute tes nuits à la main ci-dessous.
            </Text>
          </Card>
        ) : null}

        {/* Nuit sélectionnée */}
        <View style={styles.nav}>
          <Pressable onPress={() => moveNight(-1)} style={styles.navBtn} accessibilityLabel="Nuit précédente">
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.navLabel}>{selected ? `Nuit du ${formatLongDate(shiftDay(selected, -1))}` : '—'}</Text>
          <Pressable onPress={() => moveNight(1)} style={styles.navBtn} accessibilityLabel="Nuit suivante">
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </View>

        {night && detail ? (
          <Card>
            <View style={styles.row}>
              <ScoreRing score={detail.score} size={96} label={scoreLabel(detail.score)} />
              <View style={styles.flex}>
                <Text style={styles.big}>{fmtMin(night.duration_min)}</Text>
                <Text style={styles.muted}>
                  Coucher {hhmm(night.start_time)} · Réveil {hhmm(night.end_time)}
                </Text>
                <Text style={styles.small}>
                  {night.source === 'manuel' ? '✍️ Saisie manuelle' : `⌚ ${night.origin ?? 'Montre'}`} · dans le lit {fmtMin(night.inBedMin)}
                </Text>
              </View>
            </View>
            <View style={styles.parts}>
              {detail.parts.map((p) => (
                <View key={p.label} style={styles.partRow}>
                  <Text style={styles.partLabel}>{p.label}</Text>
                  <View style={styles.partTrack}>
                    <View style={[styles.partFill, { width: `${(p.value / p.max) * 100}%` }]} />
                  </View>
                  <Text style={styles.partVal}>
                    {p.value}/{p.max}
                  </Text>
                </View>
              ))}
            </View>
            {night.hasStages ? (
              <>
                <Text style={[styles.title, styles.mt]}>Phases de la nuit</Text>
                <Hypnogram night={night} width={inner - spacing.md * 2} />
                <View style={styles.legend}>
                  {(['deep', 'light', 'rem', 'awake'] as const).map((st) => {
                    const v = night[`${st === 'awake' ? 'awake' : st}_min` as 'deep_min'];
                    const pct = Math.round((v / Math.max(night.inBedMin, 1)) * 100);
                    return (
                      <View key={st} style={styles.legendItem}>
                        <View style={[styles.dot, { backgroundColor: STAGE_INFO[st].color }]} />
                        <Text style={styles.legendText}>
                          {STAGE_INFO[st].label} {fmtMin(v)} ({pct} %)
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                <View style={styles.mt}>
                  <StageBar night={night} />
                </View>
                <Text style={styles.small}>Phases non disponibles pour cette nuit (saisie manuelle ou montre non portée).</Text>
              </>
            )}
            {night.source === 'manuel' ? (
              <Button label="Supprimer cette nuit" variant="ghost" small onPress={() => removeNight(night)} style={styles.mt} />
            ) : null}
          </Card>
        ) : (
          <Card>
            <EmptyText>Aucune nuit pour cette date.</EmptyText>
          </Card>
        )}

        {ov?.recovery ? (
          <>
            <SectionTitle>Forme du jour</SectionTitle>
            <Card>
              <View style={styles.row}>
                <ScoreRing score={ov.recovery.score} size={64} />
                <View style={styles.flex}>
                  <Text style={styles.title}>🔋 {ov.recovery.label}</Text>
                  <Text style={styles.muted}>{ov.recovery.advice}</Text>
                  {ov.recovery.heart ? (
                    <Text style={styles.small}>
                      ❤️ {ov.recovery.heart.rhr ? `FC repos ${Math.round(ov.recovery.heart.rhr)} bpm` : ''}
                      {ov.recovery.heart.rhrBase ? ` (moy. ${ov.recovery.heart.rhrBase})` : ''}
                      {ov.recovery.heart.rhr && ov.recovery.heart.hrv ? ' · ' : ''}
                      {ov.recovery.heart.hrv ? `VFC ${Math.round(ov.recovery.heart.hrv)} ms` : ''}
                      {ov.recovery.heart.hrvBase ? ` (moy. ${ov.recovery.heart.hrvBase})` : ''}
                    </Text>
                  ) : null}
                  {ov.recovery.heart?.note ? <Text style={styles.small}>{ov.recovery.heart.note}</Text> : null}
                  <Text style={styles.small}>
                    Sommeil de la nuit, dette de la semaine, {Math.round(ov.recovery.loadMin)} min d'entraînement sur 2 jours
                    {ov.recovery.heart ? ', FC repos et VFC de la montre' : ' (FC repos et VFC en plus si ta montre les envoie à Health Connect)'}.
                    Le coach IA et l'onglet Séances en tiennent compte.
                  </Text>
                </View>
              </View>
            </Card>
          </>
        ) : null}

        <SectionTitle
          right={
            <View style={styles.chips}>
              <Chip label="7 j" selected={range === 7} onPress={() => setRange(7)} />
              <Chip label="30 j" selected={range === 30} onPress={() => setRange(30)} />
            </View>
          }
        >
          Historique
        </SectionTitle>
        <Card>
          <SleepBars days={shown} goalMin={prefs?.goalMin ?? 450} width={inner - spacing.md * 2} selected={selected ?? undefined} />
          <Text style={styles.small}>Pointillés : objectif {fmtMin(prefs?.goalMin ?? 450)} · couleur = score de la nuit</Text>
          <View style={styles.stats}>
            <Stat label="Moyenne" value={ov?.avgMin != null ? fmtMin(ov.avgMin) : '—'} />
            <Stat label="Score moyen" value={ov?.avgScore != null ? String(Math.round(ov.avgScore)) : '—'} />
            <Stat label="Dette 7 j" value={ov ? fmtMin(ov.debtMin) : '—'} warn={(ov?.debtMin ?? 0) > 180} />
            <Stat
              label="Régularité"
              value={ov?.regularity ? `${ov.regularity.score}` : '—'}
              sub={ov?.regularity ? `± ${ov.regularity.spreadMin} min` : '3 nuits min.'}
            />
          </View>
        </Card>

        {prefs ? (
          <>
            <SectionTitle>Objectif et coucher</SectionTitle>
            <Card>
              <Stepper
                label="Objectif de sommeil"
                value={fmtMin(prefs.goalMin)}
                onMinus={() => updatePrefs({ goalMin: Math.max(300, prefs.goalMin - 15) })}
                onPlus={() => updatePrefs({ goalMin: Math.min(660, prefs.goalMin + 15) })}
              />
              <Stepper
                label="Heure de réveil"
                value={minutesToClock(prefs.wakeMin)}
                onMinus={() => updatePrefs({ wakeMin: (prefs.wakeMin - 15 + 1440) % 1440 })}
                onPlus={() => updatePrefs({ wakeMin: (prefs.wakeMin + 15) % 1440 })}
              />
              <Text style={styles.bedtime}>
                🛏️ Coucher conseillé : <Text style={styles.bedtimeStrong}>{minutesToClock(bedtimeFor(prefs))}</Text>
              </Text>
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <Text style={styles.title}>Rappel du coucher</Text>
                  <Text style={styles.small}>
                    {prefs.reminder
                      ? `Notification chaque soir à ${minutesToClock(reminderMinutes(prefs))}`
                      : 'Une notification avant l’heure conseillée'}
                  </Text>
                </View>
                <Switch
                  value={prefs.reminder}
                  onValueChange={(v) => updatePrefs({ reminder: v })}
                  trackColor={{ true: colors.accent, false: colors.cardAlt }}
                  accessibilityLabel="Rappel du coucher"
                />
              </View>
              {prefs.reminder ? (
                <View style={styles.chips}>
                  {[15, 30, 60].map((m) => (
                    <Chip key={m} label={`${m} min avant`} selected={prefs.reminderBefore === m} onPress={() => updatePrefs({ reminderBefore: m })} />
                  ))}
                </View>
              ) : null}
            </Card>
          </>
        ) : null}

        <SectionTitle>Journal du soir</SectionTitle>
        <Card>
          <Text style={styles.muted}>Ce soir, en un tap : ça sert à trouver ce qui perturbe tes nuits.</Text>
          <View style={[styles.chips, styles.mt]}>
            {JOURNAL_FACTORS.map((f) => (
              <Chip key={f.key} label={`${f.emoji} ${f.label}`} selected={!!journalToday?.[f.key]} onPress={() => toggleFactor(f.key)} />
            ))}
          </View>
        </Card>

        <SectionTitle>Ce qui influence ton sommeil</SectionTitle>
        <Card>
          {ov?.insights.length ? (
            ov.insights.slice(0, 6).map((i) => (
              <View key={i.label} style={styles.insight}>
                <Text style={styles.insightEmoji}>{i.emoji}</Text>
                <View style={styles.flex}>
                  <Text style={styles.title}>{i.label}</Text>
                  <Text style={styles.small}>
                    Score {i.withAvg} ({i.nWith} nuits) contre {i.withoutAvg} sans ({i.nWithout} nuits)
                  </Text>
                </View>
                <Text style={[styles.delta, { color: i.delta >= 0 ? colors.success : colors.warning }]}>
                  {i.delta > 0 ? '+' : ''}
                  {i.delta}
                </Text>
              </View>
            ))
          ) : (
            <EmptyText>
              Il faut au moins 2 nuits avec et 2 nuits sans chaque facteur (entraînement, dîner copieux, journal du soir)
              pour comparer. Continue à remplir, les tendances apparaîtront ici.
            </EmptyText>
          )}
        </Card>

        <SectionTitle>Siestes</SectionTitle>
        <Card>
          {naps.length ? (
            naps.slice(0, 8).map((n) => (
              <Text key={n.id} style={styles.napRow}>
                😴 {formatShortDate(n.date)} · {hhmm(n.start_time)} → {hhmm(n.end_time)} · {fmtMin(n.duration_min)}
              </Text>
            ))
          ) : (
            <EmptyText>Aucune sieste ces 30 derniers jours. Elles sont comptées à part, sans fausser le score des nuits.</EmptyText>
          )}
        </Card>

        <SectionTitle>Saisie manuelle</SectionTitle>
        <Card>
          {showAdd ? (
            <>
              <View style={styles.chips}>
                {[0, 1, 2].map((n) => (
                  <Chip
                    key={n}
                    label={n === 0 ? 'Cette nuit' : n === 1 ? 'Nuit d’avant' : formatShortDate(shiftDay(todayISO(), -n))}
                    selected={addWake === n}
                    onPress={() => setAddWake(n)}
                  />
                ))}
              </View>
              <Stepper
                label="Coucher"
                value={minutesToClock(addBed)}
                onMinus={() => setAddBed((v) => (v - 15 + 1440) % 1440)}
                onPlus={() => setAddBed((v) => (v + 15) % 1440)}
              />
              <Stepper
                label="Réveil"
                value={minutesToClock(addUp)}
                onMinus={() => setAddUp((v) => (v - 15 + 1440) % 1440)}
                onPlus={() => setAddUp((v) => (v + 15) % 1440)}
              />
              <Button label="Enregistrer la nuit" onPress={saveManual} style={styles.mt} />
            </>
          ) : (
            <Button label="Ajouter une nuit à la main" variant="secondary" onPress={() => setShowAdd(true)} />
          )}
        </Card>
      </View>
    </Screen>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, warn && { color: colors.warning }]}>{value}</Text>
      <Text style={styles.small}>{label}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Text style={[styles.muted, styles.flex]}>{label}</Text>
      <Pressable onPress={onMinus} style={styles.stepBtn} accessibilityLabel={`${label} moins`}>
        <Ionicons name="remove" size={18} color={colors.text} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable onPress={onPlus} style={styles.stepBtn} accessibilityLabel={`${label} plus`}>
        <Ionicons name="add" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  bubble: { marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  big: { color: colors.text, fontSize: 32, fontWeight: '800' },
  mt: { marginTop: spacing.sm },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 6,
    marginBottom: spacing.sm,
  },
  navBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardAlt },
  navLabel: { flex: 1, textAlign: 'center', color: colors.text, fontWeight: '700' },
  parts: { marginTop: spacing.md, gap: 6 },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partLabel: { color: colors.textMuted, fontSize: 12, width: 120 },
  partTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  partFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  partVal: { color: colors.textMuted, fontSize: 12, width: 42, textAlign: 'right' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: colors.textMuted, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stats: { flexDirection: 'row', marginTop: spacing.md },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 17, fontWeight: '800' },
  statSub: { color: colors.textDim, fontSize: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  stepValue: { color: colors.text, fontWeight: '700', minWidth: 64, textAlign: 'center' },
  bedtime: { color: colors.textMuted, marginTop: 8 },
  bedtimeStrong: { color: colors.text, fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, marginBottom: spacing.sm },
  insight: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  insightEmoji: { fontSize: 22 },
  delta: { fontSize: 18, fontWeight: '800', minWidth: 40, textAlign: 'right' },
  napRow: { color: colors.textMuted, paddingVertical: 3 },
  medLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  medEmoji: { fontSize: 24 },
  medTitle: { color: colors.text, fontWeight: '800', fontSize: 14 },
  medSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
