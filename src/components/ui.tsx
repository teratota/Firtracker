import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  DimensionValue,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AmbientGlow from './AmbientGlow';
import { currentMascot } from '../mascots';
import { colors, radius, spacing } from '../theme';
import { useCompact } from '../hooks/useCompact';
import { SvgXml } from 'react-native-svg';
import { LOGO_H_RATIO, logoHorizontalSvg } from '../brand/logo';
import { fmt } from '../utils/format';

/* ------------------------------ Screen ------------------------------ */

interface ScreenProps {
  title: string;
  subtitle?: string;
  header?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}

/** Hauteur réservée en bas pour la barre d'onglets flottante. */
export const TAB_BAR_SPACE = 120;
export const TAB_BAR_SPACE_COMPACT = 76;

/** Avatar en haut à droite (mascotte) : ouvre les Réglages, comme le profil de Samsung Health. */
/** Logo FitTracker (SVG) ; le mot « TRACKER » prend la couleur du texte du thème. */
const BrandLogo = React.memo(function BrandLogo({ height }: { height: number }) {
  const xml = React.useMemo(() => logoHorizontalSvg(colors.text), []);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="FitTracker" style={{ flexShrink: 1 }}>
      <SvgXml xml={xml} width={height * LOGO_H_RATIO} height={height} />
    </View>
  );
});

function HeaderAvatar({ compact }: { compact?: boolean }) {
  const nav = useNavigation<any>();
  const m = currentMascot();
  return (
    <Pressable
      onPress={() => nav.navigate('Settings')}
      accessibilityLabel="Réglages"
      hitSlop={8}
      style={({ pressed }) => [styles.avatar, compact && styles.avatarCompact, { opacity: pressed ? 0.7 : 1 }]}
    >
      {m.thumb ? (
        <Image source={m.thumb} style={compact ? styles.avatarCompact : styles.avatarImg} />
      ) : (
        <Ionicons name="person" size={22} color={colors.onAccent} />
      )}
    </Pressable>
  );
}

export function Screen({ title, subtitle, header, children, refreshing, onRefresh }: ScreenProps) {
  const compact = useCompact();
  return (
    <View style={styles.screen}>
      <AmbientGlow />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <View style={[styles.topBar, compact && styles.topBarCompact]}>
          <BrandLogo height={compact ? 22 : 30} />
          <HeaderAvatar compact={compact} />
        </View>
        {header ? <View style={styles.fixedHeader}>{header}</View> : null}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, compact && styles.scrollContentCompact]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={onRefresh}
                tintColor={colors.accent}
                colors={[colors.accent]}
                progressBackgroundColor={colors.card}
              />
            ) : undefined
          }
        >
          <View style={[styles.screenHeader, compact && styles.screenHeaderCompact]}>
            <Text style={[styles.h1, compact && styles.h1Compact]}>{title}</Text>
            {subtitle && !compact ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/* ------------------------------- Card ------------------------------- */

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function EmptyText({ children }: { children: React.ReactNode }) {
  return <Text style={styles.empty}>{children}</Text>;
}

/* ------------------------------ Button ------------------------------ */

type Variant = 'primary' | 'success' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps {
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  variant?: Variant;
  small?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

const variantStyles: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
  success: { bg: colors.success, fg: colors.onSuccess, border: colors.success },
  secondary: { bg: colors.cardAlt, fg: colors.text, border: colors.cardAlt },
  danger: { bg: 'transparent', fg: colors.danger, border: colors.danger },
  ghost: { bg: 'transparent', fg: colors.accent, border: 'transparent' },
};

export function Button({ label, onPress, onLongPress, variant = 'primary', small, disabled, loading, style }: ButtonProps) {
  const v = variantStyles[variant];
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} size="small" />
      ) : (
        <Text style={[styles.buttonText, small && styles.buttonTextSmall, { color: v.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/* ------------------------------- Chip ------------------------------- */

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        { opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

/* ------------------------------- Field ------------------------------ */

interface FieldProps extends TextInputProps {
  label?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Field({ label, containerStyle, style, ...props }: FieldProps) {
  return (
    <View style={[styles.field, containerStyle]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textDim}
        selectionColor={colors.accent}
        style={[styles.input, style]}
        {...props}
      />
    </View>
  );
}

/* ---------------------------- ProgressBar --------------------------- */

interface ProgressBarProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: string;
}

export function ProgressBar({ label, current, target, unit, color }: ProgressBarProps) {
  const pct = target > 0 ? (current / target) * 100 : 0;
  const width = Math.min(100, Math.max(0, pct));
  const over = pct > 100;
  return (
    <View style={styles.progressBlock}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressValues}>
          <Text style={{ color: over ? colors.warning : color, fontWeight: '700' }}>{Math.round(pct)}%</Text>
          {'  '}
          {fmt(current)} / {fmt(target)} {unit}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${width}%` as DimensionValue, backgroundColor: over ? colors.warning : color }]} />
      </View>
    </View>
  );
}

/* ------------------------------- Badge ------------------------------ */

export function Badge({ label, color = colors.accent }: { label: string; color?: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

/* ------------------------------ Styles ------------------------------ */

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  brand: { color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.3 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 44, height: 44 },
  // Écran externe du Z Flip (petit écran carré)
  topBarCompact: { paddingHorizontal: spacing.md, paddingTop: 4, paddingBottom: 2 },
  brandCompact: { fontSize: 18 },
  avatarCompact: { width: 32, height: 32, borderRadius: 16 },
  screenHeaderCompact: { paddingTop: 2, paddingBottom: spacing.sm },
  h1Compact: { fontSize: 22 },
  scrollContentCompact: { paddingHorizontal: spacing.sm, paddingBottom: TAB_BAR_SPACE_COMPACT },
  screenHeader: { paddingHorizontal: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  fixedHeader: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_SPACE },
  h1: { color: colors.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: colors.textMuted, fontSize: 18, lineHeight: 25, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingHorizontal: 22,
    paddingVertical: 20,
    marginBottom: spacing.md,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  empty: { color: colors.textDim, fontStyle: 'italic', paddingVertical: spacing.sm },
  button: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  buttonSmall: { paddingVertical: 6, paddingHorizontal: spacing.md, minHeight: 36, borderRadius: radius.pill },
  buttonText: { fontSize: 15, fontWeight: '700' },
  buttonTextSmall: { fontSize: 13 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: 'transparent',
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  chipSelected: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: '600', fontSize: 14 },
  chipTextSelected: { color: colors.background },
  field: { marginBottom: spacing.sm },
  fieldLabel: { color: colors.textMuted, fontSize: 12, marginBottom: 4, fontWeight: '600' },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  progressBlock: { marginBottom: spacing.md },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressLabel: { color: colors.text, fontWeight: '700', fontSize: 15 },
  progressValues: { color: colors.textMuted, fontSize: 13 },
  progressTrack: { height: 8, backgroundColor: colors.cardAlt, borderRadius: radius.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.pill },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center' },
  muted: { color: colors.textMuted, fontSize: 13 },
  text: { color: colors.text, fontSize: 15 },
  linkTiles: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  linkTile: { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 12, minHeight: 104 },
  linkEmoji: { fontSize: 26 },
  linkTitle: { color: colors.text, fontWeight: '800', fontSize: 14, marginTop: 4 },
  linkSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
});

/* ------------------------------ LinkTiles ------------------------------ */

/** Rangée de raccourcis (emoji + titre + sous-titre) vers d'autres écrans. */
export function LinkTiles({ items }: { items: { emoji: string; title: string; sub: string; onPress: () => void }[] }) {
  return (
    <View style={styles.linkTiles}>
      {items.map((it) => (
        <Pressable
          key={it.title}
          onPress={it.onPress}
          accessibilityLabel={it.title}
          style={({ pressed }) => [styles.linkTile, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.linkEmoji}>{it.emoji}</Text>
          <Text style={styles.linkTitle} numberOfLines={2}>
            {it.title}
          </Text>
          <Text style={styles.linkSub} numberOfLines={2}>
            {it.sub}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
