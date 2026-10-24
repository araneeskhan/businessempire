import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text, TextInput, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { catalogs, UI_TRANSLATIONS } from '../i18n/catalog';
import { LANGUAGES } from '../i18n/languages';
import { getLanguageState, hydrateLanguage, LANGUAGE_STORAGE_KEY, localizedFont, setLanguage, t, translateLabel } from '../i18n';
import { T3D } from './ui3d/T3D';
import { Input3D } from './ui3d/Input3D';
import { LanguageOptions } from './LanguagePicker';

jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text } = require('react-native');
  const copy = (props: any) => React.createElement(Text, props, props.children);
  return { Caption: copy, ValueSm: copy, Surface3D: View, Well: View, Slot3D: () => null, Btn3D: View, Modal3D: View, Header3D: View, useInk: () => ({ muted: '#555', good: '#080' }) };
});
jest.mock('./ui/GameBackground', () => ({ GameBackground: ({ children }: any) => children }));
jest.mock('./town/DistrictScreen',()=>({DistrictScreen:({children}:any)=>children}));
jest.mock('lucide-react-native', () => ({ Check: () => null, CheckCheck: () => null, Globe2: () => null, LoaderCircle: () => null, ChevronDown: () => null, Languages: () => null }));
jest.mock('../theme/haptics', () => ({ haptics: { tap: jest.fn(), success: jest.fn() } }));

let renderer: ReactTestRenderer | undefined;
it('localizes scene actions and property handover states, including legacy uppercase labels',async()=>{
  const authoredArabicKeys=Object.keys(catalogs.ar);
  await setLanguage('ar');expect(translateLabel('OPEN')).toBe('فتح');expect(translateLabel('Stats')).toBe('الإحصاءات');
  expect(t('{{cost}} · {{seconds}}s',{cost:'$100',seconds:75})).toBe('$100 · 75 ث');
  await setLanguage('fr');expect(translateLabel('Not owned · acquire to start')).toBe('Non acquis · achetez pour commencer');
  expect(t('{{v1}} units pending handover',{v1:2})).toBe('2 unités en attente de livraison');
  expect(Object.keys(catalogs.ar)).toEqual(authoredArabicKeys);
});
beforeEach(async () => { jest.clearAllMocks(); await setLanguage('en'); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; jest.restoreAllMocks(); });
const placeholders = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map(m => m[1]).sort();

it('ships complete common UI catalogs without duplicate source labels or missing interpolation variables', () => {
  const keys = UI_TRANSLATIONS.map(row => row[0].toLowerCase());
  expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
  for (const language of LANGUAGES) {
    expect(Object.keys(catalogs[language.code])).toEqual(Object.keys(catalogs.en));
    for (const [key, value] of Object.entries(catalogs[language.code])) {
      expect(value.trim()).not.toBe('');
      expect(placeholders(value)).toEqual(placeholders(key));
    }
  }
  expect(LANGUAGES.filter(l => l.rtl).map(l => l.code)).toEqual(['ar', 'ur']);
});
it('translates every construction state shown directly on property signs', async () => {
  for (const language of LANGUAGES.filter(language => language.code !== 'en')) {
    await setLanguage(language.code);
    for (const key of ['Building', 'Upgrading...', 'Refurbishing...']) expect(t(key)).not.toBe(key);
  }
});
it('translates profile ranks, reward actions, experience and operating summaries in every added language',async()=>{
  for(const language of LANGUAGES.filter(language=>language.code!=='en')){
    await setLanguage(language.code);
    for(const key of ['Novice Investor','Tycoon Legend','Your daily bonus is ready','Claim Daily','Operating exposure','No property exposure'])expect(t(key)).not.toBe(key);
    expect(t('Level {{v1}}',{v1:4})).toContain('4');
    expect(t('{{v1}} days',{v1:3})).not.toBe('3 days');
    expect(t('{{v1}} / hr property operating baseline',{v1:'$2K'})).toContain('$2K');
  }
});
it('preserves display and control weight when using script-appropriate system fonts',()=>{
  for(const code of ['ar','ur','hi','zh-Hans']as const){
    expect(localizedFont(code,{fontFamily:'Nunito_800ExtraBold'})).toMatchObject({fontWeight:'800',letterSpacing:0});
    expect(localizedFont(code,{fontFamily:'Nunito_800ExtraBold',fontWeight:'600'})).toMatchObject({fontWeight:'600'});
  }
});
it.each(LANGUAGES.map(l => [l.code, l.nativeName] as const))('persists and hydrates %s without touching a save', async code => {
  await AsyncStorage.setItem('business-empire-v2', 'unchanged');
  await setLanguage(code);
  expect(await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(code);
  await hydrateLanguage();
  expect(getLanguageState()).toMatchObject({ code, ready: true, saving: false, error: false });
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('unchanged');
});
it('falls back to English for an invalid preference or unreadable storage', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'not-a-language');
  await hydrateLanguage();
  expect(getLanguageState().code).toBe('en');
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
  await hydrateLanguage();
  expect(getLanguageState()).toMatchObject({ code: 'en', ready: true });
});
it('does not change the displayed language if saving fails, and allows retry', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
  expect(await setLanguage('fr')).toBe(false);
  expect(getLanguageState()).toMatchObject({ code: 'en', saving: false, error: true });
  expect(await setLanguage('fr')).toBe(true);
  expect(getLanguageState()).toMatchObject({ code: 'fr', error: false });
});
it('serializes rapid choices so both disk and UI end on the newest choice', async () => {
  const results = await Promise.all([setLanguage('es'), setLanguage('ar'), setLanguage('ur')]);
  expect(results).toEqual([false, false, true]);
  expect(getLanguageState().code).toBe('ur');
  expect(await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ur');
});
it('does not allow a slow startup read to overwrite a newer selection', async () => {
  let resolve!: (value: string) => void;
  jest.spyOn(AsyncStorage, 'getItem').mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const read = hydrateLanguage();
  await setLanguage('tr'); resolve('ar'); await read;
  expect(getLanguageState().code).toBe('tr');
});
it('keeps unknown strings and numeric values intact and handles interpolated quantities', async () => {
  await setLanguage('fr');
  expect(t('not in catalog')).toBe('not in catalog');
  expect(translateLabel('$10,000')).toBe('$10,000');
  expect(translateLabel('  Settings ')).toBe('  Paramètres ');
  expect(translateLabel('Max 211')).toBe('Max. 211');
  expect(t('Level {{level}}', { level: 7 })).toBe('Niveau 7');
  await setLanguage('tr'); expect(translateLabel('EMPIRE')).toBe('İMPARATORLUK');
});
it('translates the reported Italian dashboard labels and prioritizes exact-case messages', async () => {
  await setLanguage('it');
  expect(translateLabel('PROPERTIES')).toBe('IMMOBILI');
  expect(translateLabel('RESEARCH')).toBe('RICERCA');
  expect(translateLabel('Daily Spin')).toBe('Giro giornaliero');
  expect(translateLabel('pending')).toBe('in sospeso');
  expect(translateLabel('Victory Stadium')).toBe('Stadio della Vittoria');
  expect(translateLabel('The workshop on the corner')).toBe('L’officina all’angolo');
  expect(t('LEVEL {{v1}} / {{v2}}', { v1: 3, v2: 'DISPONIBILE' })).toBe('LIVELLO 3 / DISPONIBILE');
  expect(t('About {{v1}} at current income', { v1: '17 s' })).toBe('Circa 17 s al reddito attuale');
});
it('loads the dashboard supplemental messages in every supported language', async () => {
  const labels = ['My Empire', 'Successful activities with 75%+ satisfaction', 'Headquarters', 'Recession', 'Property income drivers',
    'Explore your estate / Sign in for multiplayer', 'Your Empire, Introduced', 'Two decisions on your desk'];
  for (const language of LANGUAGES.filter(language => language.code !== 'en')) {
    await setLanguage(language.code);
    for (const key of labels) {
      expect(t(key)).toBe(catalogs[language.code][key]);
      expect(t(key)).not.toBe(key);
    }
    expect(t('{{count}} Archetypes', { count: 6 })).not.toContain('{{');
  }
});
it('translates the new rewarded offers and their eligibility explanations in every supported language', async () => {
  const keys = ['Emergency fuel delivery', 'Up to 5,000 gallons', 'Available below 20% fuel',
    'Accelerate one batch', 'Normal inputs and storage required', 'Accelerated batch queued', 'Resume and restock production',
    'Extra daily spin', 'Use extra spin', 'Extra spin ready', 'Same prize pool and odds',
    'Extra spin ready. Your free-spin timer is unchanged.', 'Open wheel', 'Express refit',
    'Save 30 seconds. Unused time carries to your next refit.', 'Express refit applied',
    'Workshop credit saved for your next refit', 'Available soon'];
  for (const language of LANGUAGES.filter(l => l.code !== 'en')) {
    await setLanguage(language.code);
    for (const key of keys) {
      expect(translateLabel(key)).toBe(catalogs[language.code][key]);
      expect(translateLabel(key)).not.toBe(key);
    }
    expect(translateLabel('Up to 50,000 gallons')).not.toBe('Up to 50,000 gallons');
    expect(translateLabel('Up to 50,000 gallons')).toContain('50,000');
  }
});
it('uses a translated common label before falling back to English for a case variant', async () => {
  await setLanguage('fr');
  expect(translateLabel('INCOME')).toBe('REVENUS');
  expect(translateLabel('HEADQUARTERS')).toBe('QUARTIER GÉNÉRAL');
  await setLanguage('tr');
  expect(translateLabel('Recession')).toBe('Durgunluk');
});
it('translates opted-in UI but leaves player names literal, including after a live switch', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => { renderer = TestRenderer.create(React.createElement(React.Fragment, {},
    React.createElement(T3D, { localize: true, stroke: 0, children: 'Empire' }),
    React.createElement(T3D, { stroke: 0, children: 'Empire' }))); });
  await act(async () => { await setLanguage('es'); });
  expect(renderer!.root.findAll(n => n.type === Text).map(n => n.props.children)).toEqual(['Imperio', 'Empire']);
  await act(async () => { await setLanguage('ur'); });
  const translated = renderer!.root.findAll(n => n.type === Text)[0];
  expect(StyleSheet.flatten(translated.props.style)).toMatchObject({ ...localizedFont('ur'), textAlign: 'right' });
  expect(localizedFont('hi')?.letterSpacing).toBe(0);
});
it('keeps an email value left-to-right while translating its placeholder', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await setLanguage('ar');
  await act(async () => { renderer = TestRenderer.create(React.createElement(Input3D, { value: 'player@example.com', keyboardType: 'email-address', placeholder: 'Your e-mail address' })); });
  const input = renderer!.root.findAll(n => n.type === TextInput)[0];
  expect(input.props.value).toBe('player@example.com');
  expect(input.props.placeholder).toBe(catalogs.ar['Your e-mail address']);
  expect(StyleSheet.flatten(input.props.style)).toMatchObject({ writingDirection: 'ltr', textAlign: 'left' });
});
it('offers all ten autonyms and changes language through an accessible radio row', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const onSelected = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(LanguageOptions, { onSelected })); });
  const choices = renderer!.root.findAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
  expect(choices).toHaveLength(10);
  expect(choices.filter(n => n.props['aria-checked'])).toHaveLength(1);
  await act(async () => { await choices.find(n => n.props.accessibilityLabel === 'Français (French)')!.props.onPress(); });
  expect(getLanguageState().code).toBe('fr'); expect(onSelected).toHaveBeenCalledTimes(1);
  expect(renderer!.root.findAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function')
    .find(n => n.props['aria-checked'])!.props.accessibilityLabel).toBe('Français (French)');
});
