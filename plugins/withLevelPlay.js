const { withAppBuildGradle, withAndroidManifest } = require('@expo/config-plugins');

// Persist network adapters through both local and EAS-generated Android builds.
const DEPENDENCIES = [
  'com.unity3d.ads-mediation:unityads-adapter:5.14.0',
  'com.unity3d.ads:unity-ads:4.21.0',
  'com.google.android.gms:play-services-ads-identifier:18.0.1',
  'com.google.android.gms:play-services-basement:18.3.0',
  'com.google.android.gms:play-services-appset:16.0.2',
];
function addDependencies(contents) {
  const missing = DEPENDENCIES.filter(dependency => !contents.includes(dependency));
  if (!missing.length) return contents;
  if (!/dependencies\s*\{/.test(contents)) throw new Error('LevelPlay: Android dependencies block not found');
  return contents.replace(/dependencies\s*\{/, match =>
    `${match}\n${missing.map(dependency => `    implementation '${dependency}'`).join('\n')}`);
}
function withLevelPlay(config) {
  config = withAppBuildGradle(config, result => {
    if (result.modResults.language !== 'groovy') throw new Error('LevelPlay: expected Expo Groovy app build');
    result.modResults.contents = addDependencies(result.modResults.contents);
    return result;
  });
  return withAndroidManifest(config, result => {
    const manifest = result.modResults.manifest;
    const permissions = manifest['uses-permission'] ?? [];
    for (const name of ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'com.google.android.gms.permission.AD_ID']) {
      if (!permissions.some(permission => permission.$['android:name'] === name)) {
        permissions.push({ $: { 'android:name': name } });
      }
    }
    manifest['uses-permission'] = permissions;
    return result;
  });
}
module.exports = withLevelPlay;
module.exports.addDependencies = addDependencies;
module.exports.DEPENDENCIES = DEPENDENCIES;
