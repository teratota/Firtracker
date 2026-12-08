import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { getDb } from '../db/database';
import { todayISO } from '../utils/format';

/** Photos de progression : copiées (et réduites) dans le dossier privé de l'appli. */
export const PHOTO_DIR = `${FileSystem.documentDirectory}progress/`;

export type Pose = 'face' | 'profil' | 'dos';
export const POSES: { id: Pose; label: string }[] = [
  { id: 'face', label: 'Face' },
  { id: 'profil', label: 'Profil' },
  { id: 'dos', label: 'Dos' },
];

export interface ProgressPhoto {
  id: number;
  date: string;
  file: string;
  pose: Pose;
  created_at: string;
}

export const photoUri = (p: Pick<ProgressPhoto, 'file'>) => PHOTO_DIR + p.file;

export async function getProgressPhotos(): Promise<ProgressPhoto[]> {
  const db = await getDb();
  return db.getAllAsync<ProgressPhoto>('SELECT * FROM progress_photos ORDER BY date DESC, id DESC');
}

/** Prend ou choisit une photo, la réduit à 1080 px et l'enregistre. null = annulé. */
export async function addProgressPhoto(source: 'camera' | 'galerie', pose: Pose, date = todayISO()): Promise<ProgressPhoto | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Autorise l'appareil photo pour prendre ta photo de progression.");
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: true, aspect: [3, 4] };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const small = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width: 1080 } }], {
    compress: 0.8,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true }).catch(() => undefined);
  const file = `${date}_${pose}_${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: small.uri, to: PHOTO_DIR + file });
  const db = await getDb();
  const created_at = new Date().toISOString();
  const r = await db.runAsync('INSERT INTO progress_photos (date, file, pose, created_at) VALUES (?, ?, ?, ?)', [date, file, pose, created_at]);
  return { id: r.lastInsertRowId, date, file, pose, created_at };
}

export async function deleteProgressPhoto(p: ProgressPhoto) {
  const db = await getDb();
  await db.runAsync('DELETE FROM progress_photos WHERE id = ?', [p.id]);
  await FileSystem.deleteAsync(photoUri(p), { idempotent: true }).catch(() => undefined);
}
