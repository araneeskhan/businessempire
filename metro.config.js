const { getDefaultConfig } = require('expo/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');

const config = getDefaultConfig(__dirname);

// Metro 0.83 applies package exports maps to intra-package relative imports,
// but expo-font's exports map omits './server', causing a resolution failure.
// Excluding it forces Metro to fall back to plain filesystem resolution.
config.resolver.unstable_enablePackageExports = false;

module.exports = wrapWithReanimatedMetroConfig(config);
