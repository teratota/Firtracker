/**
 * Enregistrement des gestes du combat réel : les points bruts de la caméra pendant 10 s, dans un
 * fichier JSON à partager. Il sert à rejouer exactement tes mouvements sur l'avatar pour le régler.
 */
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export interface RecordedFrame {
  /** Instant de l'image (ms), taille de l'image, 33 points × [x, y, z, visibilité]. */
  t: number;
  w: number;
  h: number;
  p: number[];
}

export async function shareGestureRecording(frames: RecordedFrame[], meta: Record<string, unknown>) {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h');
  const uri = `${FileSystem.cacheDirectory}FitTracker-gestes-${stamp}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify({ version: 1, meta, frames }));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Envoyer mes gestes' });
  }
}
