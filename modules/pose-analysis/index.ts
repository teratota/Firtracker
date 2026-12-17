import { createElement } from 'react';
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { EventSubscription, requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';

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

/* ------------------------------ Caméra en direct ------------------------------ */

export interface PoseEvent {
  /** Instant depuis le démarrage de la caméra (ms). */
  t: number;
  /** Taille de l'image analysée, déjà droite (et en miroir pour la caméra frontale, comme l'aperçu). */
  width: number;
  height: number;
  /** 33 points × [x, y, z, probabilité], dans le repère de l'image ; vide si personne n'est détecté. */
  points: number[];
  /** Durée de traitement de l'image (conversion + détection), en ms. */
  proc?: number;
}

interface NativeCamProps {
  facing: 'front' | 'back';
  active: boolean;
  fast?: boolean;
  style?: StyleProp<ViewStyle>;
  onPose?: (e: { nativeEvent: PoseEvent }) => void;
  onReady?: (e: { nativeEvent: { front: boolean } }) => void;
  onMountError?: (e: { nativeEvent: { message: string } }) => void;
}

let NativeCam: ComponentType<NativeCamProps> | null = null;
if (PoseAnalysis) {
  try {
    NativeCam = requireNativeViewManager<NativeCamProps>('PoseAnalysis');
  } catch {
    NativeCam = null;
  }
}

/** Analyse en direct possible (caméra + détection de pose dans la même build). */
export const liveAvailable = !!NativeCam;

/**
 * Aperçu caméra (cadré en entier, sans rognage) avec détection de pose image par image.
 * Les points reçus sont dans le repère de l'image : pour les dessiner, appliquer la même mise à
 * l'échelle « contenue » que l'aperçu (voir fitRect).
 */
export function PoseCamera(props: {
  facing: 'front' | 'back';
  active?: boolean;
  /** Détection rapide (modèle léger, image réduite) : pour le combat réel. */
  fast?: boolean;
  style?: StyleProp<ViewStyle>;
  onPose: (e: PoseEvent) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
}) {
  if (!NativeCam) return null;
  return createElement(NativeCam, {
    facing: props.facing,
    active: props.active ?? true,
    fast: props.fast ?? false,
    style: props.style,
    onPose: (e) => props.onPose(e.nativeEvent),
    onReady: () => props.onReady?.(),
    onMountError: (e) => props.onError?.(e.nativeEvent.message),
  });
}

/** Rectangle occupé par une image w×h affichée « contenue » dans une vue W×H (comme l'aperçu FIT_CENTER). */
export function fitRect(w: number, h: number, W: number, H: number) {
  const k = w > 0 && h > 0 ? Math.min(W / w, H / h) : 1;
  return { k, x: (W - w * k) / 2, y: (H - h * k) / 2 };
}
