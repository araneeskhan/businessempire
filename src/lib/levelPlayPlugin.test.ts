const { addDependencies, DEPENDENCIES } = require('../../plugins/withLevelPlay');
it('injects supported network dependencies once, even on repeated prebuilds', () => {
  const original = "apply plugin: 'com.android.application'\ndependencies {\n    implementation 'com.facebook.react:react-android'\n}";
  const result = addDependencies(original);
  expect(addDependencies(result)).toBe(result);
  for (const dependency of DEPENDENCIES) expect(result.split(dependency)).toHaveLength(2);
  expect(result).not.toMatch(/admob|google-mobile-ads|api[_-]?key|secret/i);
});
it('fails explicitly when the expected Android template changes', () => {
  expect(() => addDependencies('android {}')).toThrow('dependencies block not found');
});
