import { useWindowDimensions } from 'react-native';

/**
 * Vrai sur les petits écrans presque carrés, comme l'écran externe du Galaxy Z Flip
 * (≈ 4 pouces, fenêtre d'environ 340 × 380 dp) : on y réduit titres, marges et barre d'onglets.
 */
export function isCompactSize(width: number, height: number): boolean {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return long < 560 || (short < 420 && long / short < 1.35);
}

export function useCompact(): boolean {
  const { width, height } = useWindowDimensions();
  return isCompactSize(width, height);
}
