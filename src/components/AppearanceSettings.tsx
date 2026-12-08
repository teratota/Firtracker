import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { reloadAppAsync } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import MascotView from './MascotView';
import { MASCOTS, MOVE_LABEL, RANDOM, badgesNeeded, isMascotUnlocked, mascotById, readMascotPref, saveMascotPref } from '../mascots';
import { Button, Card, SectionTitle } from './ui';
import {
  ACCENTS,
  buildColors,
  colors,
  MODES,
  radius,
  readSplashEnabled,
  saveSplashEnabled,
  saveThemePrefs,
  spacing,
  themePrefs,
  ThemeMode,
  ThemePrefs,
} from '../theme';

/** Réglages → Apparence : mode clair/sombre/AMOLED, couleur d'accent, animation de démarrage. */
export default function AppearanceSettings() {
  const [draft, setDraft] = useState<ThemePrefs>(themePrefs);
  const [splash, setSplash] = useState(readSplashEnabled());
  const [replay, setReplay] = useState(0);
  const [mascotPref, setMascotPref] = useState(readMascotPref());
  const shown = mascotById(mascotPref === RANDOM ? MASCOTS[0].id : mascotPref);
  const pickMascot = (id: string) => {
    setMascotPref(id);
    saveMascotPref(id);
    setReplay((r) => r + 1);
  };
  const changed = draft.mode !== themePrefs.mode || draft.accent !== themePrefs.accent;
  const p = buildColors(draft); // couleurs de l'aperçu

  const apply = async () => {
    try {
      saveThemePrefs(draft);
      await reloadAppAsync('Nouveau thème');
    } catch (e) {
      Alert.alert('Thème enregistré', 'Redémarre l’appli pour appliquer le nouveau thème.\n' + String(e));
    }
  };

  return (
    <>
      <SectionTitle>Apparence</SectionTitle>
      <Card>
        <Text style={styles.label}>Mode</Text>
        <View style={styles.modes}>
          {MODES.map((m) => {
            const c = buildColors({ mode: m.key as ThemeMode, accent: draft.accent });
            const on = draft.mode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => setDraft((d) => ({ ...d, mode: m.key }))}
                style={[styles.mode, { borderColor: on ? colors.accent : colors.border }]}
              >
                <View style={[styles.modePreview, { backgroundColor: c.background }]}>
                  <View style={[styles.modeCard, { backgroundColor: c.card, borderColor: c.border }]}>
                    <View style={[styles.modeLine, { backgroundColor: c.text, width: '70%' }]} />
                    <View style={[styles.modeLine, { backgroundColor: c.textDim, width: '45%' }]} />
                    <View style={[styles.modeBtn, { backgroundColor: c.accent }]} />
                  </View>
                </View>
                <Text style={[styles.modeName, on && { color: colors.accent }]}>{m.name}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Mascotte</Text>
        <View style={styles.mascots}>
          {MASCOTS.map((m) => {
            const on = mascotPref === m.id;
            const unlocked = isMascotUnlocked(m.id);
            return (
              <Pressable
                key={m.id}
                onPress={() =>
                  unlocked
                    ? pickMascot(m.id)
                    : Alert.alert(
                        `${m.name} 🔒`,
                        `Se débloque à ${badgesNeeded(m.id)} badge${badgesNeeded(m.id) > 1 ? 's' : ''}. Gagne des badges dans Accueil → Motivation.`
                      )
                }
                accessibilityLabel={`Mascotte ${m.name}${unlocked ? '' : ' verrouillée'}`}
                style={[styles.mascot, { borderColor: on ? colors.accent : 'transparent' }]}
              >
                {m.thumb ? (
                  <Image source={m.thumb} style={[styles.thumb, !unlocked && styles.lockedImg]} />
                ) : (
                  <MascotView mascot={m} color={colors.accent} size={50} still />
                )}
                {!unlocked ? <Text style={styles.lock}>🔒{badgesNeeded(m.id)}</Text> : null}
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => pickMascot(RANDOM)}
            accessibilityLabel="Mascotte surprise"
            style={[styles.mascot, { borderColor: mascotPref === RANDOM ? colors.accent : 'transparent' }]}
          >
            <Text style={styles.dice}>🎲</Text>
          </Pressable>
        </View>
        <Text style={styles.accentName}>
          {mascotPref === RANDOM ? 'Une mascotte différente à chaque ouverture' : `${shown.name} · ${MOVE_LABEL[shown.move]}`}
        </Text>

        <Text style={styles.label}>Couleur</Text>
        <View style={styles.swatches}>
          {ACCENTS.map((a) => {
            const on = draft.accent === a.key;
            const col = draft.mode === 'light' ? a.light : a.dark;
            return (
              <Pressable
                key={a.key}
                onPress={() => setDraft((d) => ({ ...d, accent: a.key }))}
                accessibilityLabel={a.name}
                style={[styles.swatchRing, { borderColor: on ? col : 'transparent' }]}
              >
                <View style={[styles.swatch, { backgroundColor: col }]}>
                  {on ? <Ionicons name="checkmark" size={18} color={p.onAccent} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.accentName}>{ACCENTS.find((a) => a.key === draft.accent)?.name}</Text>

        {/* Aperçu en direct */}
        <View style={[styles.preview, { backgroundColor: p.background, borderColor: p.border }]}>
          <Pressable onPress={() => setReplay((r) => r + 1)} accessibilityLabel="Rejouer l’animation">
            <MascotView
              key={`${shown.id}-${draft.mode}-${draft.accent}-${replay}`}
              mascot={shown}
              color={p.accent}
              size={110}
              maxReps={3}
            />
          </Pressable>
          <View style={styles.previewRight}>
            <Text style={[styles.previewTitle, { color: p.text }]}>Aujourd'hui</Text>
            <Text style={[styles.previewSub, { color: p.textMuted }]}>1 840 / 2 500 kcal</Text>
            <View style={[styles.track, { backgroundColor: p.cardAlt }]}>
              <View style={[styles.fill, { backgroundColor: p.accent }]} />
            </View>
            <View style={[styles.previewBtn, { backgroundColor: p.accent }]}>
              <Text style={[styles.previewBtnText, { color: p.onAccent }]}>Enregistrer</Text>
            </View>
          </View>
        </View>

        <Button
          label={changed ? 'Appliquer le thème' : 'Thème actuel'}
          onPress={apply}
          disabled={!changed}
          style={styles.apply}
        />
        <Text style={styles.hint}>L’appli redémarre en un instant pour appliquer le thème.</Text>

        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.switchLabel}>Animation au démarrage</Text>
            <Text style={styles.hint}>Ta mascotte s’entraîne pendant le chargement.</Text>
          </View>
          <Switch
            value={splash}
            onValueChange={(v) => {
              setSplash(v);
              saveSplashEnabled(v);
            }}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.card}
          />
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: spacing.sm, marginTop: spacing.xs },
  modes: { flexDirection: 'row', marginBottom: spacing.md },
  mode: { flex: 1, borderWidth: 2, borderRadius: radius.md, padding: 4, marginRight: 6, alignItems: 'center' },
  modePreview: { width: '100%', height: 64, borderRadius: radius.sm, padding: 6, justifyContent: 'center' },
  modeCard: { borderRadius: 6, borderWidth: 1, padding: 5 },
  modeLine: { height: 5, borderRadius: 3, marginBottom: 4 },
  modeBtn: { height: 8, borderRadius: 4, width: '55%' },
  modeName: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 5 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap' },
  swatchRing: { borderWidth: 2, borderRadius: radius.pill, padding: 3, marginRight: 6, marginBottom: 6 },
  swatch: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  mascots: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.xs, marginHorizontal: -2 },
  mascot: { borderWidth: 2, borderRadius: radius.pill, padding: 2, margin: 2 },
  thumb: { width: 50, height: 50 },
  dice: { fontSize: 32, width: 50, height: 50, lineHeight: 50, textAlign: 'center' },
  accentName: { color: colors.textMuted, fontSize: 12, marginBottom: spacing.md },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  previewRight: { flex: 1, marginLeft: spacing.md },
  previewTitle: { fontSize: 18, fontWeight: '800' },
  previewSub: { fontSize: 12, marginTop: 2 },
  track: { height: 8, borderRadius: radius.pill, marginTop: 8, overflow: 'hidden' },
  fill: { height: '100%', width: '74%', borderRadius: radius.pill },
  previewBtn: { marginTop: 10, borderRadius: radius.sm, paddingVertical: 7, alignItems: 'center' },
  previewBtnText: { fontWeight: '800', fontSize: 13 },
  apply: { marginTop: spacing.md },
  hint: { color: colors.textDim, fontSize: 11, marginTop: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  switchLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  lockedImg: { opacity: 0.25 },
  lock: { position: 'absolute', bottom: 2, right: 2, fontSize: 11, color: colors.text, fontWeight: '800' },
});
