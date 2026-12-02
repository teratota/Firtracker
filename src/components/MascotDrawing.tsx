import React, { memo } from 'react';
import { SvgXml } from 'react-native-svg';

/** Dessin SVG mémorisé : le parseur ne repasse pas à chaque image de l'animation. */
export const Drawing = memo(function Drawing({ xml, size }: { xml: string; size: number }) {
  return <SvgXml xml={xml} width={size} height={size} />;
});
