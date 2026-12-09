import { EventSubscription, requireOptionalNativeModule } from 'expo-modules-core';

export interface PoseFrame {
  /** Instant de l'image dans la vidéo (ms). */
  t: number;
  /** Image JPEG extraite (file://), pour la relecture image par image. */
  uri: string;
  /** 33 points ML Kit × [x, y, z, probabilité d'être dans le cadre], à plat ; vide si personne n'est détecté. */
  points: number[];
}

export interface PoseVideo {
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  frames: PoseFrame[];
}

interface PoseAnalysisNative {
  analyzeVideo(uri: string, options: { fps?: number; maxSide?: number; maxDurationMs?: number }): Promise<PoseVideo>;
  cancel(): void;
  addListener(event: 'onProgress', cb: (e: { done: number; total: number }) => void): EventSubscription;
}

// Module absent (ancienne build, iOS…) : seule l'analyse de mouvement est indisponible.
const PoseAnalysis = requireOptionalNativeModule<PoseAnalysisNative>('PoseAnalysis');

export const poseAvailable = !!PoseAnalysis;

/** Extrait les images de la vidéo et détecte la pose sur chacune (sur l'appareil, hors-ligne). */
export async function analyzeVideo(
  uri: string,
  options: { fps?: number; maxSide?: number; maxDurationMs?: number },
  onProgress?: (done: number, total: number) => void
): Promise<PoseVideo> {
  if (!PoseAnalysis) throw new Error('Analyse de mouvement indisponible sur cet appareil.');
  const sub = onProgress ? PoseAnalysis.addListener('onProgress', (e) => onProgress(e.done, e.total)) : null;
  try {
    return await PoseAnalysis.analyzeVideo(uri, options);
  } finally {
    sub?.remove();
  }
}

export function cancelAnalysis() {
  PoseAnalysis?.cancel();
}
