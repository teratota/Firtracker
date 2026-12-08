import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Storage } from 'expo-sqlite/kv-store';
import { getDb, SCHEMA_VERSION } from '../db/database';
import { PHOTO_DIR } from '../body/photos';

/**
 * Sauvegarde complète de FitTracker dans un seul fichier JSON :
 * toutes les tables SQLite, les réglages (clés « fittracker.* ») et les photos de progression.
 * Les clés d'API du coach IA (SecureStore) ne sont jamais exportées.
 */

const KV_PREFIX = 'fittracker.';
const AUTO_DIR_KEY = 'fittracker.backup.autoDir';
const AUTO_LAST_KEY = 'fittracker.backup.autoLast';
const AUTO_KEEP = 6;
/** Réglages propres à l'appareil, à ne pas restaurer ailleurs. */
const KV_SKIP = new Set([AUTO_DIR_KEY, AUTO_LAST_KEY]);

export interface BackupFile {
  app: 'FitTracker';
  kind: 'backup';
  schema_version: number;
  exported_at: string;
  tables: Record<string, Record<string, unknown>[]>;
  kv: Record<string, string>;
  photos: Record<string, string>; // nom de fichier → base64
}

async function tableNames(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata' ORDER BY name"
  );
  return rows.map((r) => r.name);
}

export async function buildBackup(): Promise<BackupFile> {
  const db = await getDb();
  const tables: BackupFile['tables'] = {};
  for (const t of await tableNames()) tables[t] = await db.getAllAsync(`SELECT * FROM "${t}"`);
  const kv: Record<string, string> = {};
  try {
    const keys = (await Storage.getAllKeys()).filter((k) => k.startsWith(KV_PREFIX) && !KV_SKIP.has(k));
    for (const k of keys) {
      const v = await Storage.getItem(k);
      if (v !== null) kv[k] = v;
    }
  } catch {
    /* réglages illisibles : on sauvegarde quand même les tables */
  }
  const photos: Record<string, string> = {};
  try {
    const info = await FileSystem.getInfoAsync(PHOTO_DIR);
    if (info.exists) {
      for (const f of await FileSystem.readDirectoryAsync(PHOTO_DIR)) {
        photos[f] = await FileSystem.readAsStringAsync(PHOTO_DIR + f, { encoding: FileSystem.EncodingType.Base64 });
      }
    }
  } catch {
    /* pas de photos */
  }
  return { app: 'FitTracker', kind: 'backup', schema_version: SCHEMA_VERSION, exported_at: new Date().toISOString(), tables, kv, photos };
}

export function backupSummary(b: Pick<BackupFile, 'tables' | 'photos'>): string {
  const n = (t: string) => b.tables[t]?.length ?? 0;
  const parts = [
    `${n('workouts')} séances`,
    `${n('nutrition_logs')} aliments`,
    `${n('sleep_nights')} nuits`,
    `${n('body_measures')} pesées`,
    `${Object.keys(b.photos ?? {}).length} photos`,
  ];
  return parts.join(' · ');
}

const stamp = () => new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h');

/** Crée le fichier et ouvre le menu de partage (Drive, mail, Fichiers…). */
export async function shareBackup(): Promise<string> {
  const b = await buildBackup();
  const uri = `${FileSystem.cacheDirectory}FitTracker-sauvegarde-${stamp()}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(b));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Enregistrer la sauvegarde FitTracker' });
  }
  return backupSummary(b);
}

/** Lit et vérifie un fichier choisi par l'utilisateur. null = annulé. */
export async function pickBackup(): Promise<BackupFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const raw = await FileSystem.readAsStringAsync(res.assets[0].uri);
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Ce fichier n'est pas une sauvegarde FitTracker (JSON illisible).");
  }
  if (data?.app !== 'FitTracker' || typeof data.tables !== 'object') {
    throw new Error("Ce fichier n'est pas une sauvegarde FitTracker.");
  }
  return { kind: 'backup', kv: {}, photos: {}, ...data };
}

/**
 * Remplace toutes les données par celles de la sauvegarde.
 * Les colonnes inconnues sont ignorées et les colonnes absentes prennent leur valeur par défaut,
 * ce qui permet de restaurer une sauvegarde d'une ancienne version.
 */
export async function restoreBackup(b: BackupFile): Promise<void> {
  const db = await getDb();
  const existing = new Set(await tableNames());
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  try {
    await db.withTransactionAsync(async () => {
      for (const [table, rows] of Object.entries(b.tables)) {
        if (!existing.has(table) || !Array.isArray(rows)) continue;
        const cols = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info("${table}")`)).map((c) => c.name));
        await db.runAsync(`DELETE FROM "${table}"`);
        for (const row of rows) {
          const keys = Object.keys(row).filter((k) => cols.has(k));
          if (!keys.length) continue;
          await db.runAsync(
            `INSERT OR REPLACE INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
            keys.map((k) => (row as any)[k] as any)
          );
        }
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
  for (const [k, v] of Object.entries(b.kv ?? {})) {
    if (k.startsWith(KV_PREFIX) && !KV_SKIP.has(k)) await Storage.setItem(k, v);
  }
  const photos = Object.entries(b.photos ?? {});
  if (photos.length) {
    await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true }).catch(() => undefined);
    for (const [name, data] of photos) {
      if (!/^[\w.-]+$/.test(name)) continue;
      await FileSystem.writeAsStringAsync(PHOTO_DIR + name, data, { encoding: FileSystem.EncodingType.Base64 });
    }
  }
}

// ----- Sauvegarde automatique hebdomadaire ------------------------------------------------

export interface AutoBackupState {
  dirUri: string | null;
  last: string | null;
}

export async function readAutoBackup(): Promise<AutoBackupState> {
  return { dirUri: await Storage.getItem(AUTO_DIR_KEY), last: await Storage.getItem(AUTO_LAST_KEY) };
}

/** Fait choisir un dossier (Téléchargements, Documents, carte SD…) et lance une première sauvegarde. */
export async function enableAutoBackup(): Promise<AutoBackupState | null> {
  const SAF = FileSystem.StorageAccessFramework;
  const perm = await SAF.requestDirectoryPermissionsAsync();
  if (!perm.granted) return null;
  await Storage.setItem(AUTO_DIR_KEY, perm.directoryUri);
  await runAutoBackup(true);
  return readAutoBackup();
}

export async function disableAutoBackup() {
  await Storage.removeItem(AUTO_DIR_KEY);
}

/** Appelée au démarrage : sauvegarde si la dernière date de plus de 7 jours. */
export async function runAutoBackup(force = false): Promise<boolean> {
  try {
    const { dirUri, last } = await readAutoBackup();
    if (!dirUri) return false;
    if (!force && last && Date.now() - new Date(last).getTime() < 7 * 86400000) return false;
    const SAF = FileSystem.StorageAccessFramework;
    const b = await buildBackup();
    const file = await SAF.createFileAsync(dirUri, `FitTracker-auto-${stamp()}`, 'application/json');
    await SAF.writeAsStringAsync(file, JSON.stringify(b));
    await Storage.setItem(AUTO_LAST_KEY, new Date().toISOString());
    // Ne garde que les dernières sauvegardes automatiques.
    const files = (await SAF.readDirectoryAsync(dirUri))
      .filter((u) => decodeURIComponent(u).includes('FitTracker-auto-'))
      .sort((a, b2) => decodeURIComponent(a).localeCompare(decodeURIComponent(b2)));
    for (const old of files.slice(0, Math.max(0, files.length - AUTO_KEEP))) {
      await SAF.deleteAsync(old, { idempotent: true }).catch(() => undefined);
    }
    return true;
  } catch (e) {
    console.warn('Auto backup error', e);
    return false;
  }
}
