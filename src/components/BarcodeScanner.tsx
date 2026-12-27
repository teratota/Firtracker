import React, { useCallback, useEffect, useRef, useState } from 'react';
import { microsOf } from '../nutrition/micros';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  addNutritionLog,
  addShoppingItem,
  getScannedProduct,
  saveCustomFood,
  saveScannedProduct,
} from '../db/database';
import { computeHealthScore, HealthScore, NUTRISCORE_COLORS } from '../nutrition/healthScore';
import { allergenInfo } from '../nutrition/allergens';
import { fetchOffProduct, isValidBarcode, OffError, OffProduct, searchOffByName } from '../nutrition/openFoodFacts';
import { aisleFor } from '../shopping/aisles';
import { alpha, colors, radius, spacing } from '../theme';
import { MEAL_TYPES, MealType } from '../types';
import { todayISO } from '../utils/format';
import { Button, Chip, Field } from './ui';
import MascotBubble from './MascotBubble';
import AlternativesSection from './AlternativesSection';
import MascotView from './MascotView';
import { currentMascot } from '../mascots';
import { scanReaction } from '../mascots/reactions';

interface Props {
  visible: boolean;
  /** Ouvre directement la fiche d'un produit déjà scanné. */
  initialCode?: string | null;
  onClose: () => void;
  onChanged: () => void;
  /** Produit introuvable : bascule vers la photo du tableau nutritionnel. */
  onLabelFallback?: () => void;
}

type Phase =
  | { kind: 'scan' }
  | { kind: 'loading'; code: string }
  | { kind: 'product'; product: OffProduct; score: HealthScore; cachedAt?: string }
  | { kind: 'error'; code: string; notFound: boolean; message: string }
  | { kind: 'results'; query: string; items: { product: OffProduct; score: HealthScore }[] };

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Les produits dont le nom contient les mots cherchés passent devant (l'ordre de popularité est gardé). */
function rankByName(list: OffProduct[], query: string): OffProduct[] {
  const words = norm(query).split(/\s+/).filter((w) => w.length > 1);
  const hits = (p: OffProduct) => {
    const name = norm(`${p.name} ${p.brand ?? ''}`);
    return words.filter((w) => name.includes(w)).length;
  };
  return list
    .map((p, i) => ({ p, i, h: hits(p) }))
    .sort((a, b) => b.h - a.h || a.i - b.i)
    .map((x) => x.p);
}

const mealForNow = (): MealType => {
  const h = new Date().getHours();
  return h < 10 ? 'Petit-déj' : h < 15 ? 'Déjeuner' : h < 18 ? 'Collation' : 'Dîner';
};
const f1 = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

export default function BarcodeScanner({ visible, initialCode, onClose, onChanged, onLabelFallback }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>({ kind: 'scan' });
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const handled = useRef(false);
  const lastResults = useRef<Extract<Phase, { kind: 'results' }> | null>(null);

  const lookup = useCallback(async (code: string, forceNetwork = false) => {
    handled.current = true;
    setPhase({ kind: 'loading', code });
    const cached = await getScannedProduct(code).catch(() => null);
    if (cached && !forceNetwork) {
      try {
        let product: OffProduct = JSON.parse(cached.product_json);
        let cachedAt: string | undefined = cached.scanned_at;
        if (!product.traces) {
          // Fiche enregistrée avant l'ajout des traces d'allergènes : on la complète si on a du réseau.
          const fresh = await fetchOffProduct(code, 5000).catch(() => null);
          if (fresh) {
            product = fresh;
            cachedAt = undefined;
          }
        }
        const score = computeHealthScore(product);
        setPhase({ kind: 'product', product, score, cachedAt });
        await saveScannedProduct(code, product.name, product.brand, score.score, JSON.stringify(product));
        return;
      } catch {
        // cache illisible : on retente en ligne
      }
    }
    try {
      const product = await fetchOffProduct(code);
      const score = computeHealthScore(product);
      await saveScannedProduct(code, product.name, product.brand, score.score, JSON.stringify(product));
      setPhase({ kind: 'product', product, score });
    } catch (e) {
      const notFound = e instanceof OffError && e.kind === 'notfound';
      setPhase({
        kind: 'error',
        code,
        notFound,
        message: notFound
          ? 'Ce produit n’est pas encore dans Open Food Facts.'
          : 'Impossible de joindre Open Food Facts. Vérifie ta connexion (les produits déjà scannés restent disponibles hors-ligne).',
      });
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    handled.current = false;
    setTorch(false);
    setManual('');
    if (initialCode) lookup(initialCode);
    else setPhase({ kind: 'scan' });
  }, [visible, initialCode, lookup]);

  useEffect(() => {
    if (visible && !initialCode && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [visible, initialCode, permission, requestPermission]);

  const onScanned = ({ data }: { data: string }) => {
    if (handled.current) return;
    const code = data.replace(/\D/g, '');
    if (!isValidBarcode(code)) return; // lecture partielle : on attend la suivante
    lookup(code);
  };

  const searchByName = async (query: string) => {
    handled.current = true;
    setPhase({ kind: 'loading', code: `« ${query} »` });
    try {
      const found = await searchOffByName(query);
      const res: Extract<Phase, { kind: 'results' }> = {
        kind: 'results',
        query,
        items: rankByName(found, query).map((product) => ({ product, score: computeHealthScore(product) })),
      };
      lastResults.current = res;
      setPhase(res);
    } catch (e) {
      setPhase({
        kind: 'error',
        code: query,
        notFound: false,
        message: 'Impossible de joindre Open Food Facts. Vérifie ta connexion.',
      });
    }
  };

  const openProduct = async (product: OffProduct, score: HealthScore) => {
    setPhase({ kind: 'product', product, score });
    await saveScannedProduct(product.code, product.name, product.brand, score.score, JSON.stringify(product)).catch(
      () => undefined
    );
  };

  const submitManual = () => {
    const text = manual.trim();
    const digits = text.replace(/[\s-]/g, '');
    if (/^\d+$/.test(digits)) {
      if (!isValidBarcode(digits)) {
        Alert.alert('Code invalide', 'Saisis les 8 ou 13 chiffres sous le code-barres, ou le nom du produit.');
        return;
      }
      lookup(digits);
      return;
    }
    if (text.length < 2) {
      Alert.alert('Recherche', 'Tape au moins 2 lettres (ex. « skyr », « Nutella »).');
      return;
    }
    searchByName(text);
  };

  const rescan = () => {
    handled.current = false;
    lastResults.current = null;
    setManual('');
    setPhase({ kind: 'scan' });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          {phase.kind === 'product' && lastResults.current ? (
            <Pressable onPress={() => setPhase(lastResults.current!)} hitSlop={12} accessibilityLabel="Retour aux résultats">
              <Ionicons name="arrow-back" size={26} color={colors.text} />
            </Pressable>
          ) : (
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer">
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          )}
          <Text style={styles.title}>{phase.kind === 'results' ? 'Résultats' : 'Scanner un produit'}</Text>
          {phase.kind === 'scan' ? (
            <Pressable onPress={() => setTorch((t) => !t)} hitSlop={12} accessibilityLabel="Lampe">
              <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={24} color={colors.text} />
            </Pressable>
          ) : (
            <Pressable onPress={rescan} hitSlop={12} accessibilityLabel="Scanner un autre produit">
              <Ionicons name="barcode-outline" size={26} color={colors.accent} />
            </Pressable>
          )}
        </View>

        {phase.kind === 'scan' ? (
          <ScrollView contentContainerStyle={styles.scanBody} keyboardShouldPersistTaps="handled">
            <View style={styles.cameraBox}>
              {permission?.granted ? (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  enableTorch={torch}
                  barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
                  onBarcodeScanned={onScanned}
                />
              ) : (
                <View style={styles.noCam}>
                  <Ionicons name="camera-outline" size={40} color={colors.textDim} />
                  <Text style={styles.noCamText}>Autorise l’appareil photo pour scanner les codes-barres.</Text>
                  <Button label="Autoriser" small onPress={requestPermission} style={{ marginTop: spacing.sm }} />
                </View>
              )}
              <View pointerEvents="none" style={styles.frame}>
                <View style={[styles.corner, styles.tl]} />
                <View style={[styles.corner, styles.tr]} />
                <View style={[styles.corner, styles.bl]} />
                <View style={[styles.corner, styles.br]} />
                <View style={styles.laser} />
              </View>
            </View>
            <Text style={styles.hint}>Vise le code-barres de l’emballage : la fiche s’ouvre toute seule.</Text>
            <View style={styles.manualRow}>
              <Field
                label="Pas de code-barres ? Cherche par nom ou code"
                value={manual}
                onChangeText={setManual}
                placeholder="Skyr, Nutella, 3017624010701…"
                returnKeyType="search"
                containerStyle={styles.flex}
                onSubmitEditing={submitManual}
              />
              <Button label="Chercher" onPress={submitManual} style={styles.manualBtn} />
            </View>
            <Text style={styles.source}>Données : Open Food Facts (base ouverte, licence ODbL)</Text>
          </ScrollView>
        ) : phase.kind === 'results' ? (
          <ResultsList
            query={phase.query}
            items={phase.items}
            onOpen={openProduct}
            onNewSearch={rescan}
          />
        ) : phase.kind === 'loading' ? (
          <View style={styles.center}>
            <MascotView mascot={currentMascot()} color={colors.accent} size={150} />
            <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} />
            <Text style={styles.hint}>Je cherche le produit {phase.code}…</Text>
          </View>
        ) : phase.kind === 'error' ? (
          <View style={styles.center}>
            <MascotBubble
              mood="bof"
              title={phase.notFound ? 'Produit inconnu' : 'Hors connexion'}
              text={phase.message}
              size={110}
              tint={colors.warning}
            />
            <Text style={styles.errCode}>{/^\d+$/.test(phase.code) ? `Code ${phase.code}` : `Recherche « ${phase.code} »`}</Text>
            {phase.notFound && onLabelFallback ? (
              <Button label="📷 Photographier l’étiquette" onPress={onLabelFallback} style={styles.errBtn} />
            ) : null}
            {!phase.notFound ? <Button
                label="Réessayer"
                onPress={() => (/^\d+$/.test(phase.code) ? lookup(phase.code, true) : searchByName(phase.code))}
                style={styles.errBtn}
              /> : null}
            <Button label="Scanner un autre produit" variant="secondary" onPress={rescan} style={styles.errBtn} />
          </View>
        ) : (
          <ProductSheet
            key={phase.product.code}
            product={phase.product}
            score={phase.score}
            cachedAt={phase.cachedAt}
            onRefresh={() => lookup(phase.product.code, true)}
            onOpen={(code) => lookup(code)}
            onChanged={onChanged}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

/* ---------------------------- Résultats par nom ---------------------------- */

function ResultsList({
  query,
  items,
  onOpen,
  onNewSearch,
}: {
  query: string;
  items: { product: OffProduct; score: HealthScore }[];
  onOpen: (p: OffProduct, s: HealthScore) => void;
  onNewSearch: () => void;
}) {
  const [sort, setSort] = useState<'pop' | 'score'>('pop');
  const list = sort === 'score' ? [...items].sort((a, b) => b.score.score - a.score.score) : items;
  return (
    <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
      <Text style={styles.resTitle}>
        {items.length ? `${items.length} résultat${items.length > 1 ? 's' : ''} pour « ${query} »` : `Aucun résultat pour « ${query} »`}
      </Text>
      {items.length > 1 ? (
        <View style={styles.chips}>
          <Chip label="Les plus scannés" selected={sort === 'pop'} onPress={() => setSort('pop')} />
          <Chip label="Mieux notés" selected={sort === 'score'} onPress={() => setSort('score')} />
        </View>
      ) : null}
      {list.map(({ product: p, score: s }) => (
        <Pressable
          key={p.code}
          onPress={() => onOpen(p, s)}
          accessibilityLabel={`Résultat ${p.name}`}
          style={({ pressed }) => [styles.resRow, { opacity: pressed ? 0.75 : 1 }]}
        >
          {p.imageUrl ? (
            <Image source={{ uri: p.imageUrl }} style={styles.resImg} resizeMode="contain" />
          ) : (
            <View style={[styles.resImg, styles.photoEmpty]}>
              <Ionicons name="image-outline" size={22} color={colors.textDim} />
            </View>
          )}
          <View style={styles.flex}>
            <Text style={styles.resName} numberOfLines={2}>
              {p.name}
            </Text>
            <Text style={styles.resBrand} numberOfLines={1}>
              {[p.brand, p.quantity].filter(Boolean).join(' · ') || p.code}
            </Text>
            <View style={styles.resScore}>
              <View style={[styles.resDot, { backgroundColor: s.color }]} />
              <Text style={styles.resScoreText}>
                {s.score}/100 · <Text style={{ color: s.color }}>{s.label}</Text>
              </Text>
              {p.nutriscoreGrade ? (
                <View style={[styles.resNs, { backgroundColor: NUTRISCORE_COLORS[p.nutriscoreGrade] }]}>
                  <Text style={styles.nsSmall}>{p.nutriscoreGrade.toUpperCase()}</Text>
                </View>
              ) : null}
            </View>
            <AllergensLine product={p} />
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
        </Pressable>
      ))}
      <Button label="Nouvelle recherche" variant="secondary" onPress={onNewSearch} style={{ marginTop: spacing.md }} />
      <Text style={styles.source}>Données : Open Food Facts</Text>
    </ScrollView>
  );
}

/* -------------------------------- Allergènes ------------------------------- */

function AllergensLine({ product }: { product: OffProduct }) {
  const { contains, traces, status } = allergenInfo(product);
  const text =
    status === 'none'
      ? 'Allergènes : aucun déclaré'
      : status === 'unknown'
        ? 'Allergènes : non renseignés'
        : [
            contains.length ? `Contient : ${contains.join(', ')}` : '',
            traces.length ? `Traces : ${traces.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join(' · ');
  return <Text style={styles.resAllerg}>{text}</Text>;
}

function AllergensCard({ product }: { product: OffProduct }) {
  const { contains, traces, status } = allergenInfo(product);
  const chips = (names: string[], trace: boolean) => (
    <View style={styles.allergChips}>
      {names.map((n) => (
        <View key={n} style={[styles.allergChip, trace && styles.allergTrace]}>
          <Text style={styles.allergText}>{n}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.allergBox}>
      <View style={styles.allergHead}>
        <Ionicons
          name={status === 'listed' ? 'warning' : 'information-circle-outline'}
          size={20}
          color={status === 'listed' ? colors.warning : colors.textMuted}
        />
        <Text style={styles.allergTitle}>Allergènes</Text>
      </View>
      {contains.length ? (
        <>
          <Text style={styles.allergSub}>Contient</Text>
          {chips(contains, false)}
        </>
      ) : null}
      {traces.length ? (
        <>
          <Text style={styles.allergSub}>Peut contenir des traces de</Text>
          {chips(traces, true)}
        </>
      ) : null}
      {status === 'none' ? <Text style={styles.allergSub}>Aucun allergène déclaré sur la fiche.</Text> : null}
      {status === 'unknown' ? (
        <Text style={styles.allergSub}>Aucune information sur la fiche : le produit peut quand même en contenir.</Text>
      ) : null}
      <Text style={styles.allergNote}>
        Données saisies par la communauté, parfois incomplètes. En cas d’allergie, vérifie toujours l’emballage.
      </Text>
    </View>
  );
}

/* ------------------------------ Fiche produit ------------------------------ */

function ProductSheet({
  product: p,
  score: s,
  cachedAt,
  onRefresh,
  onOpen,
  onChanged,
}: {
  product: OffProduct;
  score: HealthScore;
  cachedAt?: string;
  onRefresh: () => void;
  onOpen: (code: string) => void;
  onChanged: () => void;
}) {
  const [grams, setGrams] = useState(String(p.servingG ? Math.round(p.servingG) : 100));
  const [meal, setMeal] = useState<MealType>(mealForNow());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const v = p.per100;
  const unit = p.isBeverage ? 'ml' : 'g';
  const g = Number(grams.replace(',', '.'));
  const k = Number.isFinite(g) && g > 0 ? g / 100 : 0;
  const shortName = p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.name} (${p.brand})` : p.name;
  const hasNutrition = v.kcal !== undefined;
  const reaction = scanReaction({ code: p.code, score: s.score, capped: s.capped, negatives: s.negatives.map((n) => n.label) });

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      setDone(what);
      onChanged();
    } catch (e) {
      Alert.alert('Erreur', String(e));
    } finally {
      setBusy(false);
    }
  };

  const logIt = () => {
    if (!k) {
      Alert.alert('Quantité', 'Indique une quantité en grammes.');
      return;
    }
    run(`✅ ${Math.round(g)} ${unit} ajoutés au ${meal.toLowerCase()}`, async () => {
      await addNutritionLog({
        date: todayISO(),
        meal_type: meal,
        food_name: `${shortName} · ${Math.round(g)} ${unit}`,
        calories: Math.round((v.kcal ?? 0) * k),
        protein_g: Math.round((v.prot ?? 0) * k * 10) / 10,
        carbs_g: Math.round((v.gluc ?? 0) * k * 10) / 10,
        fats_g: Math.round((v.lip ?? 0) * k * 10) / 10,
        micros: microsOf(v, k),
      });
    });
  };

  const nutriRows: [string, string, number | undefined, number][] = [
    ['Énergie', 'kcal', v.kcal, 0],
    ['Matières grasses', 'g', v.lip, 1],
    ['dont saturées', 'g', v.ags, 1],
    ['Glucides', 'g', v.gluc, 1],
    ['dont sucres', 'g', v.sucres, 1],
    ['Fibres', 'g', v.fibres, 1],
    ['Protéines', 'g', v.prot, 1],
    ['Sel', 'g', v.sel, 2],
  ];

  const riskColor = { eleve: '#E0443E', modere: '#F0932B', faible: '#7CC242' } as const;
  const riskLabel = { eleve: 'À éviter', modere: 'À limiter', faible: 'Sans risque connu' } as const;

  return (
    <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
      <View style={styles.topRow}>
        {p.imageUrl ? (
          <Image source={{ uri: p.imageUrl }} style={styles.photo} resizeMode="contain" />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]}>
            <Ionicons name="image-outline" size={30} color={colors.textDim} />
          </View>
        )}
        <View style={styles.flex}>
          <Text style={styles.pName} numberOfLines={3}>
            {p.name}
          </Text>
          <Text style={styles.pBrand} numberOfLines={1}>
            {[p.brand, p.quantity].filter(Boolean).join(' · ') || p.code}
          </Text>
          <View style={styles.scoreRow}>
            <View style={[styles.scoreDot, { backgroundColor: s.color }]} />
            <Text style={styles.scoreNum}>{s.score}/100</Text>
          </View>
          <Text style={[styles.scoreLabel, { color: s.color }]}>{s.label}</Text>
        </View>
      </View>

      <AllergensCard product={p} />

      {/* Réaction de la mascotte */}
      <MascotBubble
        key={p.code}
        mood={reaction.mood}
        title={`${s.label} · ${s.score}/100`}
        text={s.score < 50 ? `${reaction.text} Je t’ai trouvé mieux juste en dessous 👇` : reaction.text}
        tint={s.color}
        size={104}
        style={styles.reaction}
      />

      {s.score < 50 ? <AlternativesSection product={p} score={s} onOpen={onOpen} /> : null}

      {/* Jauge */}
      <View style={styles.gauge}>
        <View style={[styles.gaugeFill, { width: `${Math.max(3, s.score)}%`, backgroundColor: s.color }]} />
      </View>
      <View style={styles.badges}>
        {p.nutriscoreGrade ? (
          <View style={styles.nsRow} accessibilityLabel={`Nutri-Score ${p.nutriscoreGrade.toUpperCase()}`}>
            {['a', 'b', 'c', 'd', 'e'].map((l) => (
              <View
                key={l}
                style={[
                  styles.nsCell,
                  { backgroundColor: NUTRISCORE_COLORS[l], opacity: l === p.nutriscoreGrade ? 1 : 0.35 },
                  l === p.nutriscoreGrade && styles.nsOn,
                ]}
              >
                <Text style={styles.nsText}>{l.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.badgeMuted}>Nutri-Score non calculé</Text>
        )}
        {p.nova ? (
          <View style={[styles.nova, { backgroundColor: ['#038141', '#FECB02', '#EE8100', '#E63E11'][p.nova - 1] }]}>
            <Text style={styles.novaText}>NOVA {p.nova}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.breakdown}>
        Nutrition {s.nutrition}/60 · Additifs {s.additivesScore}/30 · Bio {s.organic ? 10 : 0}/10
        {s.capped ? ' · plafonnée à 49 (additif à éviter)' : ''}
        {s.partial ? ' · données incomplètes' : ''}
      </Text>

      {s.negatives.length ? (
        <>
          <Text style={styles.h}>Défauts</Text>
          {s.negatives.map((pt) => (
            <View key={pt.label} style={styles.pointRow}>
              <Ionicons name={pt.icon as any} size={20} color={colors.danger} />
              <Text style={styles.pointLabel}>{pt.label}</Text>
              <Text style={styles.pointDetail}>{pt.detail}</Text>
              <View style={[styles.pointDot, { backgroundColor: colors.danger }]} />
            </View>
          ))}
        </>
      ) : null}
      {s.positives.length ? (
        <>
          <Text style={styles.h}>Qualités</Text>
          {s.positives.map((pt) => (
            <View key={pt.label} style={styles.pointRow}>
              <Ionicons name={pt.icon as any} size={20} color={colors.success} />
              <Text style={styles.pointLabel}>{pt.label}</Text>
              <Text style={styles.pointDetail}>{pt.detail}</Text>
              <View style={[styles.pointDot, { backgroundColor: colors.success }]} />
            </View>
          ))}
        </>
      ) : null}

      {s.additives.length ? (
        <>
          <Text style={styles.h}>Additifs ({s.additives.length})</Text>
          {s.additives.map((a) => (
            <View key={a.code} style={styles.addRow}>
              <View style={[styles.riskDot, { backgroundColor: riskColor[a.risk] }]} />
              <Text style={styles.addCode}>{a.code}</Text>
              <Text style={styles.addName} numberOfLines={1}>
                {a.name}
              </Text>
              <Text style={[styles.addRisk, { color: riskColor[a.risk] }]}>{riskLabel[a.risk]}</Text>
            </View>
          ))}
        </>
      ) : null}

      {hasNutrition ? (
        <>
          <Text style={styles.h}>Pour 100 {unit}</Text>
          <View style={styles.table}>
            {nutriRows
              .filter((r) => r[2] !== undefined)
              .map(([label, u, val, dec]) => (
                <View key={label} style={styles.tRow}>
                  <Text style={[styles.tLabel, label.startsWith('dont') && styles.tSub]}>{label}</Text>
                  <Text style={styles.tVal}>
                    {dec === 0 ? Math.round(val!) : (Math.round(val! * 10 ** dec) / 10 ** dec).toString().replace('.', ',')} {u}
                  </Text>
                </View>
              ))}
          </View>
        </>
      ) : (
        <Text style={styles.breakdown}>Valeurs nutritionnelles absentes de la base pour ce produit.</Text>
      )}

      {p.ingredients ? (
        <Pressable onPress={() => setShowAll((x) => !x)}>
          <Text style={styles.h}>Ingrédients</Text>
          <Text style={styles.ingr} numberOfLines={showAll ? undefined : 3}>
            {p.ingredients}
          </Text>
        </Pressable>
      ) : null}

      {/* Actions */}
      <View style={styles.actions}>
        <Text style={styles.h}>Ajouter au journal</Text>
        <View style={styles.chips}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={m} selected={meal === m} onPress={() => setMeal(m)} />
          ))}
        </View>
        <View style={styles.qtyRow}>
          <Field
            label={`Quantité (${unit})`}
            value={grams}
            onChangeText={setGrams}
            keyboardType="decimal-pad"
            containerStyle={styles.qtyField}
          />
          <Text style={styles.qtyKcal}>
            {hasNutrition ? `${Math.round((v.kcal ?? 0) * k)} kcal\n${f1((v.prot ?? 0) * k)}P · ${f1((v.gluc ?? 0) * k)}G · ${f1((v.lip ?? 0) * k)}L` : '—'}
          </Text>
        </View>
        <Button label="Ajouter au journal" onPress={logIt} loading={busy} disabled={!hasNutrition} />
        <View style={styles.twoBtns}>
          <Button
            label="🏷️ Mes aliments"
            variant="secondary"
            small
            style={styles.flex}
            disabled={!hasNutrition || busy}
            onPress={() =>
              run('🏷️ Enregistré dans Mes aliments', async () => {
                await saveCustomFood(shortName, v, p.servingG ? Math.round(p.servingG) : null);
              })
            }
          />
          <Button
            label="🛒 Courses"
            variant="secondary"
            small
            style={styles.flex}
            disabled={busy}
            onPress={() =>
              run('🛒 Ajouté à la liste de courses', async () => {
                await addShoppingItem(shortName, p.quantity, aisleFor(`${p.name} ${p.categories.join(' ')}`));
              })
            }
          />
        </View>
        {done ? <Text style={styles.done}>{done}</Text> : null}
      </View>

      <Text style={styles.source}>
        Données Open Food Facts · code {p.code}
        {cachedAt ? ` · enregistré le ${new Date(cachedAt).toLocaleDateString('fr-FR')}` : ''}
      </Text>
      {cachedAt ? <Button label="Actualiser depuis Open Food Facts" variant="ghost" small onPress={onRefresh} /> : null}
      <Text style={styles.disclaimer}>
        Note indicative calculée par FitTracker (Nutri-Score, additifs, bio) : utile pour comparer des produits, ce n’est
        pas un avis médical.
      </Text>
    </ScrollView>
  );
}

const C = 26;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  scanBody: { padding: spacing.lg, paddingTop: 0 },
  cameraBox: {
    height: 320,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noCam: { alignItems: 'center', padding: spacing.lg },
  noCamText: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  frame: { position: 'absolute', width: '78%', height: 150 },
  corner: { position: 'absolute', width: C, height: C, borderColor: colors.accent },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  laser: { position: 'absolute', left: 12, right: 12, top: '50%', height: 2, backgroundColor: alpha('#FF3B30', 0.85) },
  hint: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
  manualRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.lg },
  manualBtn: { marginLeft: spacing.sm, marginBottom: 2 },
  source: { color: colors.textDim, fontSize: 11, textAlign: 'center', marginTop: spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  errTitle: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: spacing.md },
  errText: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  errCode: { color: colors.textDim, marginTop: spacing.sm, fontVariant: ['tabular-nums'] },
  errBtn: { alignSelf: 'stretch', marginTop: spacing.md },
  sheet: { padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xl * 2 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  photo: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: '#fff', marginRight: spacing.md },
  photoEmpty: { backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  pName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  pBrand: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  scoreDot: { width: 16, height: 16, borderRadius: 8, marginRight: 8 },
  scoreNum: { color: colors.text, fontSize: 22, fontWeight: '900' },
  scoreLabel: { fontSize: 14, fontWeight: '800', marginTop: 1 },
  reaction: { marginTop: spacing.md },
  resTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.sm },
  resRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: spacing.sm,
  },
  resImg: { width: 64, height: 64, borderRadius: 12, backgroundColor: '#fff' },
  resName: { color: colors.text, fontWeight: '700', fontSize: 14 },
  resBrand: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
  resScore: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  resDot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  resScoreText: { color: colors.text, fontWeight: '800', fontSize: 13 },
  resNs: { borderRadius: 4, paddingHorizontal: 5, marginLeft: 8 },
  nsSmall: { color: '#fff', fontWeight: '900', fontSize: 11 },
  gauge: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, marginTop: spacing.md, overflow: 'hidden' },
  gaugeFill: { height: '100%', borderRadius: 4 },
  badges: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  nsRow: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.md },
  nsCell: { width: 24, height: 28, alignItems: 'center', justifyContent: 'center' },
  nsOn: { width: 32, height: 38, borderRadius: 6, borderWidth: 2, borderColor: '#fff' },
  nsText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  badgeMuted: { color: colors.textDim, fontSize: 12, marginRight: spacing.md },
  nova: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 },
  novaText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  breakdown: { color: colors.textDim, fontSize: 11, marginTop: spacing.sm },
  h: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: spacing.lg, marginBottom: spacing.sm },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pointLabel: { color: colors.text, fontSize: 15, flex: 1, marginLeft: spacing.sm },
  pointDetail: { color: colors.textMuted, fontSize: 13, marginRight: spacing.sm },
  pointDot: { width: 10, height: 10, borderRadius: 5 },
  addRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  riskDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  addCode: { color: colors.text, fontWeight: '800', width: 58 },
  addName: { color: colors.textMuted, flex: 1 },
  addRisk: { fontSize: 12, fontWeight: '700', marginLeft: 6 },
  table: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: spacing.md },
  tRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  tLabel: { color: colors.text },
  tSub: { color: colors.textMuted, paddingLeft: spacing.md },
  tVal: { color: colors.text, fontWeight: '700' },
  ingr: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  allergBox: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  allergHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  allergTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  allergSub: { color: colors.textMuted, fontSize: 12, marginTop: spacing.sm },
  allergChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  allergChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: alpha(colors.danger, 0.15),
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  allergTrace: { borderColor: colors.warning, borderStyle: 'dashed', backgroundColor: 'transparent' },
  allergText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  allergNote: { color: colors.textDim, fontSize: 11, marginTop: spacing.sm, lineHeight: 15 },
  resAllerg: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  actions: { marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  qtyRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.sm },
  qtyField: { width: 130, marginRight: spacing.md },
  qtyKcal: { color: colors.textMuted, fontSize: 13, flex: 1, marginBottom: 6 },
  twoBtns: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  done: { color: colors.success, fontWeight: '700', marginTop: spacing.sm, textAlign: 'center' },
  disclaimer: { color: colors.textDim, fontSize: 11, textAlign: 'center', marginTop: spacing.sm, lineHeight: 15 },
});
