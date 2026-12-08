import React from 'react';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';

export interface Series {
  /** x : position (ex. index du jour), y : valeur ; null = trou. */
  points: { x: number; y: number | null }[];
  color: string;
  width?: number;
  dots?: boolean;
  line?: boolean;
  dashed?: boolean;
}

interface Props {
  series: Series[];
  width: number;
  height?: number;
  /** Libellés sous l'axe : x → texte. */
  xLabels?: { x: number; label: string }[];
  /** Ligne horizontale de référence (objectif). */
  reference?: number | null;
  format?: (v: number) => string;
}

/** Courbe simple en SVG (poids, records, volumes…). */
export default function LineChart({ series, width, height = 170, xLabels = [], reference = null, format = (v) => v.toFixed(1) }: Props) {
  const all = series.flatMap((s) => s.points.filter((p) => p.y !== null).map((p) => p.y as number));
  if (reference !== null) all.push(reference);
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  if (!all.length || !xs.length) return <Svg width={width} height={height} />;
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (max - min < 1e-6) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.12;
  min -= pad;
  max += pad;
  const left = 40;
  const top = 8;
  const bottom = xLabels.length ? 18 : 6;
  const plotW = width - left - 6;
  const plotH = height - top - bottom;
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const sx = (x: number) => left + (x1 === x0 ? plotW / 2 : ((x - x0) / (x1 - x0)) * plotW);
  const sy = (y: number) => top + plotH - ((y - min) / (max - min)) * plotH;
  const grid = [0, 0.5, 1].map((f) => min + pad + (max - min - 2 * pad) * f);
  return (
    <Svg width={width} height={height}>
      {grid.map((g, i) => (
        <React.Fragment key={i}>
          <Line x1={left} x2={width - 6} y1={sy(g)} y2={sy(g)} stroke={colors.border} strokeWidth={1} />
          <SvgText x={left - 6} y={sy(g) + 4} fill={colors.textDim} fontSize={10} textAnchor="end">
            {format(g)}
          </SvgText>
        </React.Fragment>
      ))}
      {reference !== null ? (
        <Line x1={left} x2={width - 6} y1={sy(reference)} y2={sy(reference)} stroke={colors.text} strokeDasharray="4 4" opacity={0.6} />
      ) : null}
      {series.map((s, si) => {
        const pts = s.points.filter((p) => p.y !== null);
        return (
          <React.Fragment key={si}>
            {s.line !== false && pts.length > 1 ? (
              <Polyline
                points={pts.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y as number).toFixed(1)}`).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width ?? 2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={s.dashed ? '5 4' : undefined}
              />
            ) : null}
            {s.dots || pts.length === 1
              ? pts.map((p, i) => <Circle key={i} cx={sx(p.x)} cy={sy(p.y as number)} r={2.8} fill={s.color} />)
              : null}
          </React.Fragment>
        );
      })}
      {xLabels.map((l) => (
        <SvgText key={`${l.x}-${l.label}`} x={sx(l.x)} y={height - 3} fill={colors.textDim} fontSize={10} textAnchor="middle">
          {l.label}
        </SvgText>
      ))}
    </Svg>
  );
}
