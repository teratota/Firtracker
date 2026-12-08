import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

/**
 * Widget Android de l'écran d'accueil (aussi utilisable sur l'écran externe du Z Flip via Good Lock).
 * Rendu par le système à partir de ce JSX : uniquement des composants du widget, pas de hooks.
 */

export interface WidgetData {
  steps: number;
  stepsGoal: number;
  kcalLeft: number;
  sleep: string;
  waterL: string;
  waterPct: number;
  streak: number;
  dark: boolean;
}

type Hex = `#${string}`;
const C = (dark: boolean): Record<'bg' | 'card' | 'text' | 'muted' | 'green' | 'cyan' | 'water', Hex> => ({
  bg: dark ? '#14171c' : '#ffffff',
  card: dark ? '#1f242c' : '#eef2f6',
  text: dark ? '#ffffff' : '#0b1f44',
  muted: dark ? '#9aa4b2' : '#5b6575',
  green: '#22c55e',
  cyan: '#19C3F0',
  water: '#38bdf8',
});

function Tile({ value, label, color, c }: { value: string; label: string; color: Hex; c: ReturnType<typeof C> }) {
  return (
    <FlexWidget
      style={{ flex: 1, backgroundColor: c.card, borderRadius: 14, padding: 8, marginHorizontal: 3, justifyContent: 'center' }}
      clickAction="OPEN_APP"
    >
      <TextWidget text={value} style={{ fontSize: 17, color, fontWeight: 'bold' }} />
      <TextWidget text={label} style={{ fontSize: 11, color: c.muted }} />
    </FlexWidget>
  );
}

export function FitWidget({ d }: { d: WidgetData }) {
  const c = C(d.dark);
  const pct = Math.min(100, Math.round((d.steps / Math.max(d.stepsGoal, 1)) * 100));
  return (
    <FlexWidget
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 22, padding: 10, flexDirection: 'column' }}
      accessibilityLabel="FitTracker"
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 6 }}>
        <TextWidget text="FIT" style={{ fontSize: 14, color: c.cyan, fontWeight: 'bold' }} />
        <TextWidget text="TRACKER" style={{ fontSize: 14, color: c.text, fontWeight: 'bold' }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={d.streak > 0 ? `🔥 ${d.streak} j` : ''} style={{ fontSize: 13, color: c.text }} />
        <FlexWidget
          style={{ backgroundColor: c.cyan, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 8 }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'fittracker://scan' }}
          accessibilityLabel="Scanner un produit"
        >
          <TextWidget text="▣ Scanner" style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flex: 1 }}>
        <Tile c={c} value={d.steps.toLocaleString('fr-FR')} label={`pas · ${pct} %`} color={c.green} />
        <Tile c={c} value={`${d.kcalLeft}`} label="kcal restantes" color={c.text} />
        <Tile c={c} value={d.sleep} label="sommeil" color="#818cf8" />
        <Tile c={c} value={d.waterL} label={`eau · ${d.waterPct} %`} color={c.water} />
      </FlexWidget>
    </FlexWidget>
  );
}
