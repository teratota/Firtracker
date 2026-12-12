// Sépare l'APK par architecture (ABI) : un APK arm64-v8a pour les téléphones
// et un APK x86_64 pour l'émulateur du CI, au lieu d'un APK universel avec
// les 4 architectures (armeabi-v7a, arm64-v8a, x86, x86_64).
// Les bibliothèques natives précompilées (ML Kit, TensorFlow Lite…) sont livrées
// pour toutes les architectures : seul `splits.abi` les filtre dans chaque APK.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// @fittracker/abi-splits';

module.exports = function withAbiSplits(config, { abis = ['arm64-v8a', 'x86_64'] } = {}) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      const list = abis.map((a) => `'${a}'`).join(', ');
      cfg.modResults.contents += `
${MARKER}
android {
    splits {
        abi {
            enable true
            reset()
            include ${list}
            universalApk false
        }
    }
}
`;
    }
    return cfg;
  });
};
