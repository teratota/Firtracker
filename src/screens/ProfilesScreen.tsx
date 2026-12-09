import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Field, Screen, SectionTitle } from '../components/ui';
import { activeProfileId, MAIN_PROFILE } from '../profiles/active';
import { addProfile, deleteProfile, getProfiles, Profile, PROFILE_EMOJIS, renameProfile, switchProfile } from '../profiles/profiles';
import { colors, radius, spacing } from '../theme';

/** Profils sur le même téléphone : chacun ses séances, repas, poids, objectifs et rappels. */
export default function ProfilesScreen() {
  const navigation = useNavigation<any>();
  const [list, setList] = useState<Profile[]>([]);
  const [edit, setEdit] = useState<{ id?: string; name: string; emoji: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const active = activeProfileId();

  const load = useCallback(async () => setList(await getProfiles()), []);
  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load])
  );

  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim()) return Alert.alert('Prénom', 'Donne un nom au profil.');
    if (edit.id) await renameProfile(edit.id, edit.name, edit.emoji);
    else await addProfile(edit.name, edit.emoji);
    setEdit(null);
    await load();
  };

  const choose = async (p: Profile) => {
    if (p.id === active || busy) return;
    setBusy(p.id);
    try {
      await switchProfile(p.id);
      // L'appli se recharge sur le nouveau profil (accueil).
    } catch (e) {
      Alert.alert('Profil', `Impossible de changer de profil.\n${String(e)}`);
      setBusy(null);
    }
  };

  const remove = (p: Profile) => {
    if (p.id === MAIN_PROFILE) return Alert.alert('Profil principal', 'Le profil principal ne peut pas être supprimé.');
    if (p.id === active) return Alert.alert('Profil actif', "Passe d'abord sur un autre profil pour supprimer celui-ci.");
    Alert.alert('Supprimer le profil', `Supprimer « ${p.name} » et toutes ses données (séances, repas, poids…) ? C'est définitif.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteProfile(p.id);
          await load();
        },
      },
    ]);
  };

  return (
    <Screen title="Profils" subtitle="Plusieurs personnes sur le même téléphone">
      <Pressable onPress={() => navigation.navigate('Settings')} style={styles.back} accessibilityLabel="Retour aux réglages">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Réglages</Text>
      </Pressable>

      <SectionTitle right={edit ? null : <Button label="＋ Ajouter" small onPress={() => setEdit({ name: '', emoji: PROFILE_EMOJIS[4] })} />}>
        Profils
      </SectionTitle>
      {list.map((p) => {
        const on = p.id === active;
        return (
          <Pressable
            key={p.id}
            onPress={() => choose(p)}
            onLongPress={() => remove(p)}
            delayLongPress={450}
            accessibilityLabel={`${p.name}${on ? ', profil actif' : ''}`}
            style={({ pressed }) => [styles.item, on && styles.itemOn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.emoji}>{p.emoji}</Text>
            <View style={styles.flex}>
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.small}>
                {on ? 'Profil actif' : 'Toucher pour passer sur ce profil'}
                {p.id === MAIN_PROFILE ? ' · Health Connect et montre' : ''}
              </Text>
            </View>
            {busy === p.id ? <ActivityIndicator color={colors.accent} /> : null}
            <Pressable onPress={() => setEdit({ id: p.id, name: p.name, emoji: p.emoji })} hitSlop={8} accessibilityLabel={`Renommer ${p.name}`}>
              <Ionicons name="create-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </Pressable>
        );
      })}

      {list.length > 1 && !edit ? (
        <Button label="🏆 Défi de la semaine entre profils" variant="secondary" onPress={() => navigation.navigate('Challenge')} style={styles.challengeBtn} />
      ) : null}

      {edit ? (
        <Card>
          <Field label="Prénom" placeholder="Ex. Léa" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <View style={styles.emojis}>
            {PROFILE_EMOJIS.map((e) => (
              <Pressable key={e} onPress={() => setEdit({ ...edit, emoji: e })} style={[styles.emojiBtn, edit.emoji === e && styles.emojiBtnOn]}>
                <Text style={styles.emojiSmall}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Button label="Annuler" variant="ghost" onPress={() => setEdit(null)} style={styles.flex} />
            <Button label="Enregistrer" onPress={() => save().catch((e) => Alert.alert('Erreur', String(e)))} style={styles.flex} />
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.small}>
          Chaque profil a ses propres séances, repas, poids, sommeil, objectifs, programme et rappels. L'apparence, les clés IA et
          le dossier de sauvegarde sont communs. Health Connect (pas, sommeil, montre) ne remplit que le profil principal. La
          sauvegarde automatique enregistre le profil actif. Appui long sur un profil pour le supprimer.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  challengeBtn: { marginBottom: spacing.md },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemOn: { borderColor: colors.accent },
  emoji: { fontSize: 30 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  emojiBtn: { padding: 8, borderRadius: radius.sm, backgroundColor: colors.cardAlt },
  emojiBtnOn: { backgroundColor: colors.accent },
  emojiSmall: { fontSize: 22 },
});
