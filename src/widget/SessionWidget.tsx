import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

/** Widget « séance du jour » : prochaine séance du programme et forme du jour, bouton Démarrer. */

export interface SessionWidgetData {
  /** « Full body 3 jours » ou null sans programme. */
  program: string | null;
  /** « Semaine 2 · séance B » */
  session: string;
  /** « Squats · Développé couché · Rowing barre » */
  exercises: string;
  formScore: number | null;
  formLabel: string;
  formLevel: 'repos' | 'léger' | 'normal' | 'intense' | null;
  dark: boolean;
}

type Hex = `#${string}`;

export function SessionWidget({ d }: { d: SessionWidgetData }) {
  const bg: Hex = d.dark ? '#14171c' : '#ffffff';
  const card: Hex = d.dark ? '#1f242c' : '#eef2f6';
  const text: Hex = d.dark ? '#ffffff' : '#0b1f44';
  const muted: Hex = d.dark ? '#9aa4b2' : '#5b6575';
  const formColor: Hex =
    d.formLevel === 'repos' ? '#ef4444' : d.formLevel === 'léger' ? '#f59e0b' : d.formLevel ? '#22c55e' : muted;
  return (
    <FlexWidget
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: bg, borderRadius: 22, padding: 12, flexDirection: 'column' }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'fittracker://seance' }}
      accessibilityLabel="Séance du jour"
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text="📅 Séance du jour" style={{ fontSize: 13, color: muted, fontWeight: 'bold' }} />
        <FlexWidget style={{ flex: 1 }} />
        {d.formScore !== null ? (
          <FlexWidget style={{ backgroundColor: card, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 }}>
            <TextWidget text={`Forme ${d.formScore} · ${d.formLabel}`} style={{ fontSize: 12, color: formColor, fontWeight: 'bold' }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
      <TextWidget text={d.program ?? 'Pas de programme en cours'} style={{ fontSize: 12, color: muted, marginTop: 6 }} maxLines={1} />
      <TextWidget text={d.session} style={{ fontSize: 18, color: text, fontWeight: 'bold', marginTop: 2 }} maxLines={1} />
      <TextWidget text={d.exercises} style={{ fontSize: 12, color: muted, marginTop: 2 }} maxLines={2} />
      <FlexWidget style={{ flex: 1 }} />
      <FlexWidget
        style={{ backgroundColor: '#22c55e', borderRadius: 14, paddingVertical: 6, width: 'match_parent', alignItems: 'center' }}
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'fittracker://seance' }}
      >
        <TextWidget text={d.program ? '▶  Démarrer' : '✨  Créer ma séance'} style={{ fontSize: 14, color: '#ffffff', fontWeight: 'bold' }} />
      </FlexWidget>
    </FlexWidget>
  );
}
