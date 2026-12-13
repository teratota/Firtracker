import * as ImagePicker from 'expo-image-picker';
import { analyzeVideo } from '../../modules/pose-analysis';
import { readBodyProfile } from '../body/body';
import { analyzePoses } from './analysis';
import type { Analysis, ExerciseId } from './analysis';

/**
 * Filme (ou choisit) une vidéo puis l'analyse sur le téléphone.
 * Renvoie null si l'utilisateur annule le choix de la vidéo.
 */
export async function recordAndAnalyze(
  source: 'camera' | 'library',
  exercise: ExerciseId,
  onStart: () => void,
  onProgress: (done: number, total: number) => void
): Promise<Analysis | null> {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === 'camera' ? "Accès à l'appareil photo refusé." : 'Accès aux vidéos refusé.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: 45 };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const durMs = asset.duration ?? 15000;
  // Plus d'images = tempo et vitesses plus précis (au prix d'une analyse un peu plus longue).
  const fps = durMs <= 20000 ? 15 : durMs <= 40000 ? 10 : 6;
  onStart();
  const [video, body] = await Promise.all([
    analyzeVideo(asset.uri, { fps, maxSide: 960, maxDurationMs: 60000 }, onProgress),
    readBodyProfile(),
  ]);
  return analyzePoses(video, exercise, body.heightCm);
}
