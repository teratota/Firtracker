import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Alternative, findAlternatives } from '../nutrition/alternatives';
import { HealthScore, NUTRISCORE_COLORS } from '../nutrition/healthScore';
import { OffProduct } from '../nutrition/openFoodFacts';
import { colors, radius, spacing } from '../theme';

interface Props {
  product: OffProduct;
  score: HealthScore;
  onOpen: (code: string) => void;
}

/** « Mieux dans le même rayon » : produits proches, nettement mieux notés. */
export default function AlternativesSection({ product, score, onOpen }: Props) {
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading');
  const [items, setItems] = useState<Alternative[]>([]);

  useEffect(() => {
    let alive = true;
    setState('loading');
    findAlternatives(product, score)
      .then((r) => {
        if (!alive) return;
        setItems(r.items);
        setState('done');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [product, score]);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Ionicons name="swap-horizontal" size={20} color={colors.success} />
        <Text style={styles.title}>Mieux dans le même rayon</Text>
      </View>
      {product.categoryName ? <Text style={styles.sub}>Catégorie : {product.categoryName}</Text> : null}

      {state === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.success} />
          <Text style={styles.muted}>Je cherche de meilleures options…</Text>
        </View>
      ) : state === 'error' ? (
        <Text style={styles.muted}>Alternatives indisponibles hors connexion.</Text>
      ) : items.length === 0 ? (
        <Text style={styles.muted}>Pas d’alternative nettement mieux notée trouvée dans cette catégorie.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {items.map(({ product: p, score: s }) => (
            <Pressable
              key={p.code}
              onPress={() => onOpen(p.code)}
              accessibilityLabel={`Alternative ${p.name}, ${s.score} sur 100`}
              style={({ pressed }) => [styles.card, { opacity: pressed ? 0.8 : 1 }]}
            >
              {p.imageUrl ? (
                <Image source={{ uri: p.imageUrl }} style={styles.img} resizeMode="contain" />
              ) : (
                <View style={[styles.img, styles.imgEmpty]}>
                  <Ionicons name="image-outline" size={26} color={colors.textDim} />
                </View>
              )}
              <Text style={styles.name} numberOfLines={2}>
                {p.name}
              </Text>
              <Text style={styles.brand} numberOfLines={1}>
                {p.brand ?? ' '}
              </Text>
              <View style={styles.scoreRow}>
                <View style={[styles.dot, { backgroundColor: s.color }]} />
                <Text style={styles.score}>{s.score}</Text>
                <Text style={[styles.label, { color: s.color }]}>{s.label}</Text>
              </View>
              <View style={styles.meta}>
                {p.nutriscoreGrade ? (
                  <View style={[styles.ns, { backgroundColor: NUTRISCORE_COLORS[p.nutriscoreGrade] }]}>
                    <Text style={styles.nsText}>{p.nutriscoreGrade.toUpperCase()}</Text>
                  </View>
                ) : null}
                <Text style={styles.gain}>+{s.score - score.score} pts</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  sub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  center: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: spacing.md },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: spacing.sm },
  row: { paddingVertical: spacing.sm, gap: 10 },
  card: { width: 150, backgroundColor: colors.card, borderRadius: radius.md, padding: 10 },
  img: { width: '100%', height: 90, borderRadius: 12, backgroundColor: '#fff' },
  imgEmpty: { backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontWeight: '700', fontSize: 13, marginTop: 8, minHeight: 34 },
  brand: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 5 },
  score: { color: colors.text, fontWeight: '900', fontSize: 15, marginRight: 5 },
  label: { fontSize: 11, fontWeight: '800' },
  meta: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
  ns: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  nsText: { color: '#fff', fontWeight: '900', fontSize: 11 },
  gain: { color: colors.success, fontWeight: '800', fontSize: 12 },
});
