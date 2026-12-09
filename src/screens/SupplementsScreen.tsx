import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Chip, EmptyText, Field, Screen, SectionTitle } from '../components/ui';
import SupplementsCard from '../components/SupplementsCard';
import {
  archiveSupplement,
  getStreaks,
  getSupplements,
  PRESETS,
  saveSupplement,
  SLOTS,
  SlotId,
  Supplement,
  SupplementKind,
} from '../supplements/supplements';
import { colors, radius, spacing } from '../theme';
import { todayISO } from '../utils/format';

interface Draft {
  id?: number;
  name: string;
  dose: string;
  kind: SupplementKind;
  slots: SlotId[];
  reminder: boolean;
}

const EMPTY: Draft = { name: '', dose: '', kind: 'complément', slots: ['matin'], reminder: true };

/** Compléments et médicaments : prises du jour, séries, rappels. */
export default function SupplementsScreen() {
  const navigation = useNavigation<any>();
  const [list, setList] = useState<Supplement[]>([]);
  const [streaks, setStreaks] = useState<Record<number, number>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async () => {
    const l = await getSupplements();
    setList(l);
    setStreaks(await getStreaks(l));
    setRefresh(Date.now());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load])
  );

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return Alert.alert('Nom manquant', 'Donne un nom au complément ou au médicament.');
    if (!draft.slots.length) return Alert.alert('Moment de prise', 'Choisis au moins un moment de la journée.');
    await saveSupplement({ ...draft, name: draft.name.trim(), dose: draft.dose.trim() || null });
    setDraft(null);
    await load();
  };

  const remove = (s: Supplement) => {
    Alert.alert('Retirer', `Retirer « ${s.name} » de la liste ? L'historique des prises est gardé.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          await archiveSupplement(s.id);
          await load();
        },
      },
    ]);
  };

  return (
    <Screen title="Compléments" subtitle="Compléments et médicaments du quotidien">
      <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Accueil</Text>
      </Pressable>

      {list.length ? (
        <>
          <SectionTitle>Aujourd'hui</SectionTitle>
          <SupplementsCard date={todayISO()} onOpen={() => undefined} refreshKey={refresh} />
        </>
      ) : null}

      <SectionTitle right={draft ? null : <Button label="＋ Ajouter" small onPress={() => setDraft(EMPTY)} />}>Ma liste</SectionTitle>
      {draft ? (
        <Card>
          {!draft.id ? (
            <View style={styles.chips}>
              {PRESETS.map((p) => (
                <Chip
                  key={p.name}
                  label={p.name}
                  selected={draft.name === p.name}
                  onPress={() => setDraft({ ...draft, name: p.name, dose: p.dose, slots: p.slots, kind: 'complément' })}
                />
              ))}
            </View>
          ) : null}
          <Field label="Nom" placeholder="Ex. Créatine, Doliprane…" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
          <Field label="Dose (optionnel)" placeholder="Ex. 5 g, 1 comprimé" value={draft.dose} onChangeText={(dose) => setDraft({ ...draft, dose })} />
          <Text style={styles.label}>Type</Text>
          <View style={styles.chips}>
            {(['complément', 'médicament'] as const).map((k) => (
              <Chip key={k} label={k === 'complément' ? 'Complément' : 'Médicament'} selected={draft.kind === k} onPress={() => setDraft({ ...draft, kind: k })} />
            ))}
          </View>
          <Text style={styles.label}>Quand</Text>
          <View style={styles.chips}>
            {SLOTS.map((s) => (
              <Chip
                key={s.id}
                label={`${s.emoji} ${s.label}`}
                selected={draft.slots.includes(s.id)}
                onPress={() =>
                  setDraft({ ...draft, slots: draft.slots.includes(s.id) ? draft.slots.filter((x) => x !== s.id) : [...draft.slots, s.id] })
                }
              />
            ))}
          </View>
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={styles.title}>Rappel</Text>
              <Text style={styles.small}>
                {SLOTS.filter((s) => draft.slots.includes(s.id))
                  .map((s) => `${s.label} ${s.h}h${s.m ? String(s.m).padStart(2, '0') : ''}`)
                  .join(' · ') || 'Choisis un moment'}
              </Text>
            </View>
            <Switch value={draft.reminder} onValueChange={(reminder) => setDraft({ ...draft, reminder })} trackColor={{ true: colors.accent, false: colors.border }} />
          </View>
          <View style={styles.row}>
            <Button label="Annuler" variant="ghost" onPress={() => setDraft(null)} style={styles.flex} />
            <Button label="Enregistrer" onPress={() => save().catch((e) => Alert.alert('Erreur', String(e)))} style={styles.flex} />
          </View>
        </Card>
      ) : null}

      {list.length === 0 && !draft ? (
        <EmptyText>Ajoute tes compléments (créatine, vitamine D…) ou médicaments : tu les coches chaque jour et l'appli te le rappelle.</EmptyText>
      ) : null}
      {list.map((s) => (
        <Card key={s.id}>
          <Pressable
            onPress={() => setDraft({ id: s.id, name: s.name, dose: s.dose ?? '', kind: s.kind, slots: s.slots, reminder: s.reminder })}
            onLongPress={() => remove(s)}
            delayLongPress={400}
            accessibilityLabel={`Modifier ${s.name}`}
            style={styles.itemRow}
          >
            <Text style={styles.emoji}>{s.kind === 'médicament' ? '💊' : '🧪'}</Text>
            <View style={styles.flex}>
              <Text style={styles.title}>
                {s.name}
                {s.dose ? <Text style={styles.muted}> · {s.dose}</Text> : null}
              </Text>
              <Text style={styles.small}>
                {SLOTS.filter((x) => s.slots.includes(x.id))
                  .map((x) => x.label)
                  .join(', ')}
                {s.reminder ? ' · 🔔' : ''}
              </Text>
            </View>
            {streaks[s.id] ? <Text style={styles.streak}>🔥 {streaks[s.id]} j</Text> : null}
          </Pressable>
        </Card>
      ))}
      {list.length ? <Text style={styles.small}>Touche pour modifier, appui long pour retirer.</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm },
  label: { color: colors.textMuted, fontSize: 12, marginBottom: 6, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emoji: { fontSize: 24 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.textMuted, fontWeight: '400' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  streak: { color: colors.warning, fontWeight: '800', backgroundColor: colors.warningSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
});
