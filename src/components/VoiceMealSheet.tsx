import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { isVoiceCommandsActive } from '../hooks/useVoiceCommands';
import { Button, Chip } from './ui';
import { addNutritionLog } from '../db/database';
import { Food, nutrientsFor, searchFoods, searchFoodsAny } from '../nutrition/foods';
import { microsOf } from '../nutrition/micros';
import { parseSpokenMeal } from '../nutrition/voiceParser';
import { MEAL_TYPES, MealType } from '../types';
import { colors, radius, spacing } from '../theme';
import { todayISO } from '../utils/format';

interface Props {
  visible: boolean;
  defaultMeal: MealType;
  onClose: () => void;
  onChanged: () => void;
}

interface Line {
  key: string;
  spoken: string;
  said: string;
  grams: string;
  options: Food[];
  food: Food | null;
}

const shortName = (f: Food) => f.name.split(',')[0];

function match(food: string): Food[] {
  const strict = searchFoods(food, 4);
  return strict.length ? strict : searchFoodsAny([food], 4);
}

/** « Dis ton repas » : reconnaissance vocale → aliments Ciqual et grammes, à vérifier avant l'ajout. */
export default function VoiceMealSheet({ visible, defaultMeal, onClose, onChanged }: Props) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [meal, setMeal] = useState<MealType>(defaultMeal);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);

  // Les événements de reconnaissance sont globaux : on ignore ceux des commandes vocales de séance.
  useSpeechRecognitionEvent('result', (e) => {
    if (isVoiceCommandsActive()) return;
    const t = e.results[0]?.transcript ?? '';
    setText(t);
    if (e.isFinal) analyze(t);
  });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (e) => {
    if (isVoiceCommandsActive()) return;
    setListening(false);
    if (e.error !== 'no-speech' && e.error !== 'aborted')
      Alert.alert('Saisie vocale', `La reconnaissance vocale n'a pas marché (${e.error}). Tu peux aussi taper ton repas.`);
  });

  const analyze = (t: string) => {
    setLines(
      parseSpokenMeal(t).map((it, i) => {
        const options = match(it.food);
        return { key: `${Date.now()}-${i}`, spoken: it.food, said: it.said, grams: String(it.grams), options, food: options[0] ?? null };
      })
    );
  };

  const listen = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) return Alert.alert('Micro', 'Autorise le micro pour dicter ton repas.');
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable())
      return Alert.alert('Saisie vocale', "Aucun service de reconnaissance vocale sur ce téléphone (appli Google). Tape ton repas à la place.");
    setText('');
    setLines([]);
    setListening(true);
    ExpoSpeechRecognitionModule.start({
      lang: 'fr-FR',
      interimResults: true,
      continuous: false,
      requiresOnDeviceRecognition: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
    });
  };

  const total = useMemo(
    () =>
      lines.reduce((t, l) => {
        const g = Number(l.grams.replace(',', '.'));
        return l.food && g > 0 ? t + (nutrientsFor(l.food, g).kcal ?? 0) : t;
      }, 0),
    [lines]
  );

  const save = async () => {
    const ok = lines.filter((l) => l.food && Number(l.grams.replace(',', '.')) > 0);
    if (!ok.length) return Alert.alert('Rien à ajouter', 'Aucun aliment reconnu.');
    setBusy(true);
    try {
      for (const l of ok) {
        const g = Number(l.grams.replace(',', '.'));
        const n = nutrientsFor(l.food!, g);
        await addNutritionLog({
          date: todayISO(),
          meal_type: meal,
          food_name: `${shortName(l.food!)} (${Math.round(g)} g)`,
          calories: Math.round(n.kcal ?? 0),
          protein_g: Math.round((n.prot ?? 0) * 10) / 10,
          carbs_g: Math.round((n.gluc ?? 0) * 10) / 10,
          fats_g: Math.round((n.lip ?? 0) * 10) / 10,
          micros: microsOf(n),
        });
      }
      onChanged();
      setText('');
      setLines([]);
      onClose();
    } catch (e) {
      Alert.alert('Erreur', String(e));
    } finally {
      setBusy(false);
    }
  };

  const updateLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <View style={styles.head}>
          <Text style={styles.h1}>🎤 Dis ton repas</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => listen().catch((e) => Alert.alert('Saisie vocale', String(e)))}
            accessibilityLabel={listening ? 'Arrêter' : 'Parler'}
            style={[styles.mic, listening && styles.micOn]}
          >
            <Ionicons name={listening ? 'stop' : 'mic'} size={40} color={colors.onAccent} />
          </Pressable>
          <Text style={styles.hint}>
            {listening ? 'Je t’écoute…' : 'Ex. « 150 g de riz, un steak haché et une pomme »'}
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            onEndEditing={() => analyze(text)}
            placeholder="… ou tape-le ici"
            placeholderTextColor={colors.textDim}
            multiline
            style={styles.input}
          />
          {text && !lines.length && !listening ? <Button label="Analyser" variant="secondary" small onPress={() => analyze(text)} /> : null}

          {lines.map((l) => (
            <View key={l.key} style={styles.line}>
              <View style={styles.lineHead}>
                <Text style={styles.spoken} numberOfLines={1}>
                  « {l.spoken} » <Text style={styles.said}>({l.said})</Text>
                </Text>
                <Pressable onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} hitSlop={8} accessibilityLabel="Retirer">
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
              {l.options.length ? (
                <View style={styles.chips}>
                  {l.options.map((f) => (
                    <Chip key={f.code} label={shortName(f)} selected={l.food?.code === f.code} onPress={() => updateLine(l.key, { food: f })} />
                  ))}
                </View>
              ) : (
                <Text style={styles.warn}>Aliment introuvable dans Ciqual : il ne sera pas ajouté.</Text>
              )}
              <View style={styles.gramsRow}>
                <Text style={styles.said}>{l.food ? l.food.name : ''}</Text>
                <TextInput
                  value={l.grams}
                  onChangeText={(g) => updateLine(l.key, { grams: g })}
                  keyboardType="decimal-pad"
                  style={styles.grams}
                />
                <Text style={styles.said}>g</Text>
              </View>
            </View>
          ))}

          {lines.length ? (
            <>
              <View style={styles.chips}>
                {MEAL_TYPES.map((m) => (
                  <Chip key={m} label={m} selected={meal === m} onPress={() => setMeal(m)} />
                ))}
              </View>
              <Button
                label={busy ? 'Ajout…' : `Ajouter au journal · ${Math.round(total)} kcal`}
                onPress={() => save()}
                disabled={busy}
                style={styles.mt}
              />
              {busy ? <ActivityIndicator color={colors.accent} /> : null}
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.background, paddingTop: 40 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  h1: { color: colors.text, fontSize: 22, fontWeight: '800' },
  body: { padding: spacing.lg, gap: spacing.sm },
  mic: { alignSelf: 'center', width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  micOn: { backgroundColor: colors.danger },
  hint: { color: colors.textMuted, textAlign: 'center', fontSize: 13 },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.md, padding: spacing.md, minHeight: 70, textAlignVertical: 'top', fontSize: 15 },
  line: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: 6 },
  lineHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spoken: { flex: 1, color: colors.text, fontWeight: '700' },
  said: { color: colors.textDim, fontSize: 12, fontWeight: '400', flexShrink: 1 },
  warn: { color: colors.warning, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gramsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grams: { marginLeft: 'auto', width: 70, backgroundColor: colors.cardAlt, color: colors.text, borderRadius: radius.sm, paddingVertical: 4, textAlign: 'center', fontWeight: '700' },
  mt: { marginTop: spacing.sm },
});
