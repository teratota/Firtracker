// Ajoute l'extension .tflite aux assets (modèle de reconnaissance des plats).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('tflite');

module.exports = config;
