import React, { useEffect, useState } from 'react';
import { microsOf } from '../nutrition/micros';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { recognizeText } from '../../modules/label-ocr';
import { addNutritionLog, CustomFood, saveCustomFood } from '../db/database';
import { LabelKey, parseNutritionLabel } from '../nutrition/labelParser';
import { colors, radius, spacing } from '../theme';
import { MEAL_TYPES, MealType } from '../types';
import { todayISO } from '../utils/format';
import { Button, Chip, Field } from './ui';

const FIELDS: { key: LabelKey; label: string; unit: string; dec: number; sub?: boolean; micro?: boolean }[] = [
  { key: 'kcal', label: 'Énergie', unit: 'kcal', dec: 0 },
  { key: 'lip', label: 'Matières grasses', unit: 'g', dec: 1 },
  { key: 'ags', label: 'dont AG saturés', unit: 'g', dec: 1, sub: true },
  { key: 'gluc', label: 'Glucides', unit: 'g', dec: 1 },
  { key: 'sucres', label: 'dont sucres', unit: 'g', dec: 1, sub: true },
  { key: 'fibres', label: 'Fibres', unit: 'g', dec: 1 },
  { key: 'prot', label: 'Protéines', unit: 'g', dec: 1 },
  { key: 'sel', label: 'Sel', unit: 'g', dec: 2 },
  { key: 'calcium', label: 'Calcium', unit: 'mg', dec: 0, micro: true },
  { key: 'fer', label: 'Fer', unit: 'mg', dec: 1, micro: true },
  { key: 'magnesium', label: 'Magnésium', unit: 'mg', dec: 0, micro: true },
  { key: 'potassium', label: 'Potassium', unit: 'mg', dec: 0, micro: true },
  { key: 'vitC', label: 'Vitamine C', unit: 'mg', dec: 1, micro: true },
  { key: 'vitD', label: 'Vitamine D', unit: 'µg', dec: 1, micro: true },
];

type Values = Partial<Record<LabelKey, string>>;

const toNum = (s: string | undefined): number | null => {
  if (s === undefined || s.trim() === '') return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number, dec: number) => (Math.round(n * 10 ** dec) / 10 ** dec).toFixed(dec).replace('.', ',');

interface Props {
  visible: boolean;
  /** Aliment déjà enregistré à rouvrir (choisir les grammes / corriger). */
  initial?: CustomFood | null;
  startWith?: 'camera' | 'library' | null;
  onClose: () => void;
  onChanged: () => void;
}

export default function LabelScanner({ visible, initial, startWith, onClose, onChanged }: Props) {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [name, setName] = useState('');
  const [values, setValues] = useState<Values>({});
  const [portion, setPortion] = useState('');
  const [grams, setGrams] = useState('100');
  const [meal, setMeal] = useState<MealType>('Collation');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<string[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPhotoUri(null);
    setWarnings([]);
    setRows([]);
    setShowRaw(false);
    setName(initial?.name ?? '');
    const v: Values = {};
    if (initial) for (const f of FIELDS) if (initial.per100[f.key] !== undefined) v[f.key] = String(initial.per100[f.key]);
    setValues(v);
    setPortion(initial?.portion_g ? String(initial.portion_g) : '');
    setGrams(initial?.portion_g ? String(initial.portion_g) : '100');
    if (startWith) scan(startWith);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const scan = async (source: 'camera' | 'library') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error('Autorisation refusée.');
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, quality: 1 };
      const res =
        source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setPhotoUri(asset.uri);
      setScanning(true);
      const ocr = await recognizeText(asset.uri);
      // Trace de diagnostic (logcat, tag ReactNativeJS) : mots + positions lus par l'OCR.
      const dump = JSON.stringify({ angle: ocr.angle, width: ocr.width, height: ocr.height, words: ocr.words });
      const parts = Math.ceil(dump.length / 3000);
      for (let k = 0; k < parts; k++) console.log(`[OCR ${k + 1}/${parts}] ${dump.slice(k * 3000, (k + 1) * 3000)}`);
      const parsed = parseNutritionLabel(ocr.words, ocr.angle);
      const v: Values = {};
      for (const f of FIELDS) {
        const n = parsed.per100[f.key];
        if (n !== undefined) v[f.key] = String(n).replace('.', ',');
      }
      setValues(v);
      setWarnings(parsed.warnings);
      setRows(parsed.rows);
      if (parsed.portionG) {
        setPortion(String(parsed.portionG));
        setGrams(String(parsed.portionG));
      }
    } catch (e) {
      Alert.alert('Lecture impossible', e instanceof Error ? e.message : String(e));
    } finally {
      setScanning(false);
    }
  };

  const g = toNum(grams) ?? 0;
  const per100Numbers = (): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const f of FIELDS) {
      const n = toNum(values[f.key]);
      if (n !== null) out[f.key] = n;
    }
    return out;
  };
  const amount = (k: LabelKey) => ((toNum(values[k]) ?? 0) * g) / 100;
  const foodName = () => name.trim() || 'Aliment scanné';

  const addToJournal = async () => {
    if (toNum(values.kcal) === null) {
      Alert.alert('Énergie manquante', 'Indique au moins les kcal pour 100 g.');
      return;
    }
    if (g <= 0) {
      Alert.alert('Quantité manquante', 'Indique la quantité consommée en grammes.');
      return;
    }
    setBusy(true);
    try {
      await addNutritionLog({
        date: todayISO(),
        meal_type: meal,
        food_name: `${foodName()} (${fmt(g, 0)} g)`,
        calories: Math.round(amount('kcal')),
        protein_g: Math.round(amount('prot') * 10) / 10,
        carbs_g: Math.round(amount('gluc') * 10) / 10,
        fats_g: Math.round(amount('lip') * 10) / 10,
        micros: microsOf(Object.fromEntries(Object.keys(values).map((key) => [key, toNum(values[key as LabelKey])])), g / 100),
      });
      onChanged();
      onClose();
    } catch (e) {
      Alert.alert('Erreur', String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!name.trim()) {
      Alert.alert('Nom manquant', 'Donne un nom à l’aliment (ex. Fromage blanc 0 %).');
      return;
    }
    try {
      await saveCustomFood(name.trim(), per100Numbers(), toNum(portion), initial?.id);
      onChanged();
      Alert.alert('Aliment enregistré ✅', `« ${name.trim()} » est dans « Mes aliments ».`);
    } catch (e) {
      Alert.alert('Erreur', String(e));
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <Text style={styles.title}>{initial ? initial.name : 'Scanner une étiquette'}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.photoRow}>
            {photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} /> : null}
            <View style={styles.flex}>
              <Button label="📷 Photographier l'étiquette" small onPress={() => scan('camera')} disabled={scanning} />
              <Button
                label="🖼️ Depuis la galerie"
                small
                variant="secondary"
                onPress={() => scan('library')}
                disabled={scanning}
                style={styles.mt6}
              />
            </View>
          </View>
          {!photoUri && !initial ? (
            <Text style={styles.hint}>
              Cadre le tableau « Valeurs nutritionnelles » bien à plat, net et sans reflet, puis recadre-le au plus près.
            </Text>
          ) : null}
          {scanning ? (
            <View style={styles.row}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.hint}>  Lecture de l'étiquette…</Text>
            </View>
          ) : null}

          {warnings.map((w) => (
            <View key={w} style={styles.warn}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
              <Text style={styles.warnText}>{w}</Text>
            </View>
          ))}

          <Field label="Nom de l'aliment" placeholder="Ex. Fromage blanc 0 %" value={name} onChangeText={setName} />

          <Text style={styles.section}>Valeurs pour 100 g (modifiables)</Text>
          <View style={styles.card}>
            {FIELDS.map((f) => (
              <View key={f.key} style={styles.valRow}>
                <Text style={[styles.valLabel, f.sub && styles.sub, f.micro && styles.micro]}>{f.label}</Text>
                <TextInput
                  style={[styles.valInput, values[f.key] === undefined && styles.valEmpty]}
                  keyboardType="decimal-pad"
                  value={values[f.key] ?? ''}
                  onChangeText={(t) => setValues((prev) => ({ ...prev, [f.key]: t }))}
                  placeholder="—"
                  placeholderTextColor={colors.textDim}
                  selectTextOnFocus
                />
                <Text style={styles.valUnit}>{f.unit}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.section}>Quantité consommée</Text>
          <View style={styles.qtyRow}>
            <Field
              label="Grammes"
              keyboardType="decimal-pad"
              value={grams}
              onChangeText={setGrams}
              containerStyle={styles.flex}
            />
            <Field
              label="Portion (g)"
              keyboardType="decimal-pad"
              value={portion}
              onChangeText={setPortion}
              containerStyle={[styles.flex, styles.ml8]}
            />
          </View>
          {toNum(portion) ? (
            <View style={styles.chips}>
              {[0.5, 1, 2].map((m) => (
                <Chip
                  key={m}
                  label={`${m === 0.5 ? '½' : m} portion${m > 1 ? 's' : ''}`}
                  selected={Math.abs(g - (toNum(portion) ?? 0) * m) < 0.01}
                  onPress={() => setGrams(String((toNum(portion) ?? 0) * m))}
                />
              ))}
            </View>
          ) : null}

          <View style={styles.totalCard}>
            <Text style={styles.totalKcal}>{fmt(amount('kcal'), 0)} kcal</Text>
            <Text style={styles.totalMacros}>
              P {fmt(amount('prot'), 1)} g · G {fmt(amount('gluc'), 1)} g · L {fmt(amount('lip'), 1)} g · Sel{' '}
              {fmt(amount('sel'), 2)} g
            </Text>
            <Text style={styles.totalFor}>pour {fmt(g, 0)} g</Text>
          </View>

          <Text style={styles.section}>Repas</Text>
          <View style={styles.chips}>
            {MEAL_TYPES.map((m) => (
              <Chip key={m} label={m} selected={meal === m} onPress={() => setMeal(m)} />
            ))}
          </View>
          <Button label="Ajouter au journal du jour" variant="success" onPress={addToJournal} loading={busy} />
          <Button
            label={initial ? '💾 Mettre à jour dans Mes aliments' : '💾 Enregistrer dans Mes aliments'}
            variant="secondary"
            onPress={save}
            style={styles.mt8}
          />

          {rows.length > 0 ? (
            <>
              <Button
                label={showRaw ? 'Masquer le texte lu' : 'Voir le texte lu'}
                variant="ghost"
                small
                onPress={() => setShowRaw((s) => !s)}
                style={styles.mt8}
              />
              {showRaw ? <Text style={styles.raw}>{rows.join('\n')}</Text> : null}
            </>
          ) : null}
          <Text style={styles.source}>Lecture du texte : Google ML Kit, sur le téléphone (hors-ligne).</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', flex: 1, marginRight: spacing.sm },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  photoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  photo: { width: 96, height: 96, borderRadius: radius.md, marginRight: spacing.md },
  flex: { flex: 1 },
  ml8: { marginLeft: spacing.sm },
  mt6: { marginTop: 6 },
  mt8: { marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  hint: { color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm },
  warn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: 6,
  },
  warnText: { color: colors.warning, fontSize: 12, marginLeft: 6, flex: 1 },
  section: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  valRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  valLabel: { flex: 1, color: colors.text, fontSize: 14 },
  sub: { color: colors.textMuted, paddingLeft: spacing.md },
  micro: { color: colors.textMuted },
  valInput: {
    width: 86,
    backgroundColor: colors.background,
    color: colors.text,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 5,
    paddingHorizontal: 8,
    textAlign: 'right',
    fontSize: 15,
  },
  valEmpty: { borderStyle: 'dashed' },
  valUnit: { color: colors.textMuted, width: 38, marginLeft: 6, fontSize: 13 },
  qtyRow: { flexDirection: 'row' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  totalCard: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  totalKcal: { color: colors.success, fontSize: 26, fontWeight: '800' },
  totalMacros: { color: colors.text, fontSize: 13, marginTop: 2 },
  totalFor: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  raw: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: 'monospace',
    backgroundColor: colors.card,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  source: { color: colors.textDim, fontSize: 10, textAlign: 'center', marginTop: spacing.md },
});
