import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';
import { hhmm, Night, scoreColor, SleepDay, STAGE_INFO, Stage } from '../sleep/sleep';

/** Anneau de score (0–100). */
export function ScoreRing({ score, size = 76, label }: { score: number | null; size?: number; label?: string }) {
  const stroke = size * 0.11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  const col = score === null ? colors.textDim : scoreColor(score);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', top: 0, left: 0 }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardAlt} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={col}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ color: colors.text, fontSize: size * 0.3, fontWeight: '800' }}>{score ?? '—'}</Text>
      {label ? <Text style={{ color: colors.textMuted, fontSize: size * 0.12, marginTop: -2 }}>{label}</Text> : null}
    </View>
  );
}

/** Barre empilée des phases (proportions). */
export function StageBar({ night, height = 10 }: { night: Night; height?: number }) {
  const parts: { st: Stage; v: number }[] = night.hasStages
    ? [
        { st: 'deep', v: night.deep_min },
        { st: 'light', v: night.light_min },
        { st: 'rem', v: night.rem_min },
        { st: 'awake', v: night.awake_min },
      ]
    : [{ st: 'sleep', v: night.duration_min }];
  const total = parts.reduce((t, p) => t + p.v, 0) || 1;
  return (
    <View style={[styles.stageBar, { height, borderRadius: height / 2 }]}>
      {parts
        .filter((p) => p.v > 0)
        .map((p) => (
          <View key={p.st} style={{ flex: p.v / total, backgroundColor: STAGE_INFO[p.st].color }} />
        ))}
    </View>
  );
}

/** Hypnogramme : phases au fil de la nuit (éveil en haut, profond en bas). */
export function Hypnogram({ night, width, height = 150 }: { night: Night; width: number; height?: number }) {
  const t0 = new Date(night.start_time).getTime();
  const t1 = new Date(night.end_time).getTime();
  const span = Math.max(t1 - t0, 1);
  const left = 54;
  const top = 6;
  const bottom = 20;
  const plotW = width - left - 6;
  const rowH = (height - top - bottom) / 4;
  const levels: Stage[] = ['awake', 'rem', 'light', 'deep'];
  const segs = night.segments.length ? night.segments : [{ s: 0, e: span, st: 'sleep' as Stage }];
  // Graduations horaires.
  const ticks: { x: number; label: string }[] = [];
  const firstHour = new Date(t0);
  firstHour.setMinutes(0, 0, 0);
  for (let t = firstHour.getTime() + 3600000; t < t1; t += 3600000) {
    const h = new Date(t).getHours();
    if (span > 6 * 3600000 && h % 2) continue;
    ticks.push({ x: left + ((t - t0) / span) * plotW, label: `${h}h` });
  }
  return (
    <Svg width={width} height={height}>
      {levels.map((st, i) => (
        <React.Fragment key={st}>
          <Line x1={left} x2={width - 6} y1={top + rowH * (i + 0.5)} y2={top + rowH * (i + 0.5)} stroke={colors.border} strokeWidth={1} />
          <SvgText x={0} y={top + rowH * (i + 0.5) + 4} fill={colors.textMuted} fontSize={11}>
            {STAGE_INFO[st].label}
          </SvgText>
        </React.Fragment>
      ))}
      {segs.map((sg, i) => {
        const lvl = STAGE_INFO[sg.st].level;
        const x = left + (sg.s / span) * plotW;
        const w = Math.max(1, ((sg.e - sg.s) / span) * plotW);
        return (
          <Rect
            key={i}
            x={x}
            y={top + rowH * lvl + rowH * 0.15}
            width={w}
            height={rowH * 0.7}
            rx={2}
            fill={STAGE_INFO[sg.st].color}
          />
        );
      })}
      {ticks.map((t) => (
        <SvgText key={t.label + t.x} x={t.x} y={height - 4} fill={colors.textDim} fontSize={10} textAnchor="middle">
          {t.label}
        </SvgText>
      ))}
      <SvgText x={left} y={height - 4} fill={colors.textDim} fontSize={10} textAnchor="start">
        {ticks.length ? '' : hhmm(night.start_time)}
      </SvgText>
    </Svg>
  );
}

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Barres de durée par nuit avec la ligne d'objectif. */
export function SleepBars({
  days,
  goalMin,
  width,
  height = 150,
  selected,
}: {
  days: SleepDay[];
  goalMin: number;
  width: number;
  height?: number;
  selected?: string;
}) {
  const max = Math.max(goalMin * 1.3, ...days.map((d) => d.night?.duration_min ?? 0), 60);
  const bottom = 16;
  const plotH = height - bottom - 4;
  const n = days.length;
  const gap = n > 14 ? 2 : 6;
  const bw = (width - gap * (n - 1)) / n;
  const gy = 4 + plotH * (1 - goalMin / max);
  return (
    <Svg width={width} height={height}>
      {days.map((d, i) => {
        const v = d.night?.duration_min ?? 0;
        const h = (v / max) * plotH;
        const x = i * (bw + gap);
        const col = d.score === null ? colors.cardAlt : scoreColor(d.score);
        const [y, m, dd] = d.date.split('-').map(Number);
        const letter = n > 14 ? (dd % 5 === 0 ? String(dd) : '') : DAY_LETTERS[new Date(y, m - 1, dd).getDay()];
        return (
          <React.Fragment key={d.date}>
            <Rect x={x} y={4 + plotH - Math.max(h, 2)} width={bw} height={Math.max(h, 2)} rx={Math.min(4, bw / 2)} fill={col} opacity={selected && selected !== d.date ? 0.55 : 1} />
            {letter ? (
              <SvgText x={x + bw / 2} y={height - 2} fill={selected === d.date ? colors.text : colors.textDim} fontSize={10} textAnchor="middle">
                {letter}
              </SvgText>
            ) : null}
          </React.Fragment>
        );
      })}
      <Line x1={0} x2={width} y1={gy} y2={gy} stroke={colors.text} strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  stageBar: { flexDirection: 'row', overflow: 'hidden', backgroundColor: colors.cardAlt },
});
