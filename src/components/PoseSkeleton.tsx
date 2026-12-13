import React from 'react';
import { Circle, G, Line } from 'react-native-svg';
import { FULL_BONES, LEFT_POINTS, Side } from '../form/analysis';

const LIME = '#a3e635';
const OTHER = '#e2e8f0';

/**
 * Squelette complet (33 points ML Kit : visage, deux bras avec mains, deux jambes avec pieds)
 * dessiné dans un <Svg>. Le côté analysé est en vert (ou couleur d'alerte), l'autre en blanc.
 */
export function PoseSkeleton({
  points,
  k,
  ox = 0,
  oy = 0,
  side,
  colorOf,
  minVis = 0.4,
}: {
  points: number[];
  /** Mise à l'échelle et décalage (repère de l'image → repère de la vue). */
  k: number;
  ox?: number;
  oy?: number;
  /** Côté analysé (null : les deux côtés comptent). */
  side: Side | null;
  /** Couleur d'alerte d'un point (indice ML Kit), sinon null. */
  colorOf?: (i: number) => string | null;
  minVis?: number;
}) {
  if (!points || points.length < 33 * 4) return null;
  const x = (i: number) => ox + points[i * 4] * k;
  const y = (i: number) => oy + points[i * 4 + 1] * k;
  const ok = (i: number) => (points[i * 4 + 3] ?? 0) >= minVis;
  const left = new Set(LEFT_POINTS);
  const isMain = (i: number) => side === null || (side === 'left' ? left.has(i) : !left.has(i) && i !== 0);
  const color = (i: number) => colorOf?.(i) ?? (isMain(i) ? LIME : OTHER);
  return (
    <G>
      {FULL_BONES.map(([a, b]) => {
        if (!ok(a) || !ok(b)) return null;
        const main = isMain(a) && isMain(b);
        const c = colorOf?.(b) ?? colorOf?.(a) ?? (main ? LIME : OTHER);
        return (
          <Line
            key={`${a}-${b}`}
            x1={x(a)}
            y1={y(a)}
            x2={x(b)}
            y2={y(b)}
            stroke={c}
            strokeWidth={a < 11 && b < 11 ? 2 : main ? 4 : 3}
            strokeOpacity={main ? 1 : 0.75}
            strokeLinecap="round"
          />
        );
      })}
      {points.length >= 33 * 4
        ? Array.from({ length: 33 }, (_, i) =>
            ok(i) ? (
              <Circle
                key={i}
                cx={x(i)}
                cy={y(i)}
                r={i < 11 || i >= 17 && i <= 22 ? 2.5 : 4}
                fill="#0f172a"
                stroke={color(i)}
                strokeWidth={1.5}
              />
            ) : null
          )
        : null}
    </G>
  );
}
