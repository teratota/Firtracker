import { Asset } from 'expo-asset';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode as decodeJpeg } from 'jpeg-js';
import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import { Food, searchFoodsAny } from './foods';
import { frenchKeywords } from './glossary';

/**
 * Reconnaissance de plats sur l'appareil (hors-ligne).
 * Modèle : Google AIY "vision/classifier/food_V1" (MobileNet V1, 2 023 plats, licence Apache 2.0),
 * téléchargé pendant la compilation (voir .github/workflows/build-apk.yml).
 * Entrée : image RGB 192×192 uint8 ; sortie : 2 024 probabilités uint8 (échelle 1/256), indice 0 = fond.
 */

const INPUT_SIZE = 192;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const MODEL_ASSET = require('../../assets/models/aiy_food_v1.tflite');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const LABELS = require('../../assets/models/aiy_food_labels.json') as string[];

let modelPromise: Promise<TensorflowModel> | null = null;

function getModel(): Promise<TensorflowModel> {
  if (!modelPromise) {
    // En APK de production, require() donne un nom de ressource Android sans schéma que
    // react-native-fast-tflite 3.0.1 ne sait pas ouvrir : expo-asset copie le modèle dans un
    // fichier local et on passe son URI file://.
    modelPromise = (async () => {
      const asset = Asset.fromModule(MODEL_ASSET);
      await asset.downloadAsync();
      const uri = asset.localUri ?? asset.uri;
      if (!uri) throw new Error('Modèle de reconnaissance introuvable.');
      return loadTensorflowModel({ url: uri }, []);
    })().catch((e) => {
      modelPromise = null;
      throw e;
    });
  }
  return modelPromise;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (() => {
  const t = new Uint8Array(256);
  for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i;
  return t;
})();

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(len);
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)];
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = B64_LOOKUP[clean.charCodeAt(i + 2)];
    const d = B64_LOOKUP[clean.charCodeAt(i + 3)];
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < len) out[o++] = (n >> 16) & 255;
    if (o < len) out[o++] = (n >> 8) & 255;
    if (o < len) out[o++] = n & 255;
  }
  return out;
}

export interface DishGuess {
  label: string;
  confidence: number;
  keywords: string[];
}

export interface PhotoAnalysis {
  uri: string;
  guesses: DishGuess[];
  /** Aliments Ciqual proches des plats reconnus. */
  suggestions: Food[];
}

/** Prend une photo (ou en choisit une) recadrée en carré. Renvoie null si annulé. */
export async function pickDishPhoto(source: 'camera' | 'library'): Promise<ImagePicker.ImagePickerAsset | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === 'camera' ? 'Accès à l’appareil photo refusé.' : 'Accès aux photos refusé.');
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  };
  const res =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (res.canceled || !res.assets?.length) return null;
  return res.assets[0];
}

async function toInputTensor(asset: ImagePicker.ImagePickerAsset): Promise<ArrayBuffer> {
  const actions: Parameters<typeof manipulateAsync>[1] = [];
  const { width, height } = asset;
  if (width > 0 && height > 0 && width !== height) {
    const side = Math.min(width, height);
    actions.push({
      crop: { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side },
    });
  }
  actions.push({ resize: { width: INPUT_SIZE, height: INPUT_SIZE } });
  const img = await manipulateAsync(asset.uri, actions, { base64: true, format: SaveFormat.JPEG, compress: 1 });
  if (!img.base64) throw new Error('Image illisible.');
  const decoded = decodeJpeg(base64ToBytes(img.base64), { useTArray: true, formatAsRGBA: false });
  const expected = INPUT_SIZE * INPUT_SIZE * 3;
  const rgb = new Uint8Array(expected);
  if (decoded.width === INPUT_SIZE && decoded.height === INPUT_SIZE && decoded.data.length >= expected) {
    rgb.set(decoded.data.subarray(0, expected));
  } else {
    // Sécurité : rééchantillonnage au plus proche voisin si la taille diffère.
    const ch = decoded.data.length / (decoded.width * decoded.height);
    for (let y = 0; y < INPUT_SIZE; y++) {
      for (let x = 0; x < INPUT_SIZE; x++) {
        const sx = Math.floor((x * decoded.width) / INPUT_SIZE);
        const sy = Math.floor((y * decoded.height) / INPUT_SIZE);
        const si = (sy * decoded.width + sx) * ch;
        const di = (y * INPUT_SIZE + x) * 3;
        rgb[di] = decoded.data[si];
        rgb[di + 1] = decoded.data[si + 1];
        rgb[di + 2] = decoded.data[si + 2];
      }
    }
  }
  return rgb.buffer;
}

/** Analyse une photo : top 5 des plats probables + aliments Ciqual correspondants. */
export async function analyzeDishPhoto(asset: ImagePicker.ImagePickerAsset): Promise<PhotoAnalysis> {
  const [model, input] = await Promise.all([getModel(), toInputTensor(asset)]);
  const [out] = await model.run([input]);
  const scores = new Uint8Array(out);
  const ranked: { i: number; p: number }[] = [];
  for (let i = 1; i < scores.length; i++) ranked.push({ i, p: scores[i] / 256 });
  ranked.sort((a, b) => b.p - a.p);
  const guesses = ranked
    .slice(0, 5)
    .filter((r, idx) => idx === 0 || r.p >= 0.03)
    .map((r) => {
      const label = LABELS[r.i] ?? `Plat ${r.i}`;
      return { label, confidence: r.p, keywords: frenchKeywords(label) };
    });
  const seen = new Set<number>();
  const suggestions: Food[] = [];
  for (const g of guesses) {
    for (const f of searchFoodsAny(g.keywords, 6)) {
      if (!seen.has(f.code)) {
        seen.add(f.code);
        suggestions.push(f);
      }
    }
  }
  return { uri: asset.uri, guesses, suggestions: suggestions.slice(0, 12) };
}
