import { requireNativeModule } from 'expo-modules-core';

export interface OcrBox {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface OcrResult {
  text: string;
  width: number;
  height: number;
  /** Inclinaison médiane des lignes de texte (degrés, sens horaire positif). */
  angle: number;
  lines: (OcrBox & { angle: number })[];
  words: OcrBox[];
}

interface LabelOcrNative {
  recognize(uri: string): Promise<OcrResult>;
}

const LabelOcr = requireNativeModule<LabelOcrNative>('LabelOcr');

/** Reconnaît le texte d'une image (URI file:// ou content://), mots et lignes avec leur position. */
export function recognizeText(uri: string): Promise<OcrResult> {
  return LabelOcr.recognize(uri);
}
