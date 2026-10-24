import { createGameIcon, createImageGameIcon } from '../components/ui/GameIcon';
import React from 'react';
import { IllustratedEmblem } from '../components/ui3d/IllustratedEmblem';
import type { EmblemName } from '../data/illustratedSkin';

const iconMappings = {
  // ── Player attributes ──────────────────────────────────────────────────────
  strength:    'dumbbell',
  iq:          'brain',
  agility:     'bolt',
  charisma:    'comment-dots',
  stealth:     'eye',
  resilience:  'shield-alt',

  // ── Empire / properties ────────────────────────────────────────────────────
  property:    'building',
  store:       'store',
  landmark:    'landmark',
  briefcase:   'briefcase',
  income:      'chart-line',
  incomeDown:  'level-down-alt',
  money:       'dollar-sign',
  coins:       'coins',
  savings:     'piggy-bank',
  portfolio:   'chart-bar',
  chart:       'chart-area',
  trendingUp:  'arrow-up',
  trendingDown:'arrow-down',

  // ── Crime ──────────────────────────────────────────────────────────────────
  heat:        'fire',
  danger:      'skull',
  warning:     'exclamation-triangle',
  locked:      'lock',
  unlocked:    'unlock',
  target:      'bullseye',
  wanted:      'user-secret',

  // ── Energy & time ──────────────────────────────────────────────────────────
  energy:      'battery-full',
  clock:       'clock',
  timer:       'stopwatch',
  hourglass:   'hourglass-half',

  // ── Navigation ─────────────────────────────────────────────────────────────
  home:        'home',
  empire:      'th-large',
  portfolioTab:'folder-open',
  settings:    'cog',
  chevronLeft: 'chevron-left',
  chevronRight:'chevron-right',
  chevronDown: 'chevron-down',
  chevronUp:   'chevron-up',
  arrowUp:     'arrow-up',
  arrowDown:   'arrow-down',
  arrowRight:  'arrow-right',
  plus:        'plus',
  minus:       'minus',
  close:       'times',

  // ── Achievement / prestige ─────────────────────────────────────────────────
  star:        'star',
  trophy:      'trophy',
  crown:       'crown',
  sparkles:    'magic',

  // ── People ─────────────────────────────────────────────────────────────────
  user:        'user',
  users:       'users',
  manager:     'user-tie',

  // ── Transport / sectors ────────────────────────────────────────────────────
  globe:       'globe',
  truck:       'truck',
  plane:       'plane',
  package:     'box',
  leaf:        'leaf',

  // ── Notifications ──────────────────────────────────────────────────────────
  bell:        'bell',
  bellActive:  'bell',

  // ── HQ / Research ──────────────────────────────────────────────────────────
  research:    'flask',
  book:        'book',
  cpu:         'microchip',
  microscope:  'microscope',

  // ── Status ─────────────────────────────────────────────────────────────────
  success:     'check-circle',
  error:       'times-circle',
  info:        'info-circle',
  refresh:     'sync-alt',

  // ── Auth / forms ───────────────────────────────────────────────────────────
  mail:        'envelope',
  key:         'key',
  eye:         'eye',
  eyeOff:      'eye-slash',

  // ── Extended (v2) ──────────────────────────────────────────────────────────
  ship:        'ship',
  car:         'car',
  train:       'train',
  hammer:      'hammer',
  gift:        'gift',
  palette:     'palette',
  music:       'music',
  food:        'utensils',
  bag:         'shopping-bag',
  gamepad:     'gamepad',
  sofa:        'couch',
  dice:        'dice',
  drama:       'theater-masks',
  pickaxe:     'hammer',
  sun:         'sun',
  moon:        'moon',
  snowflake:   'snowflake',
  map:         'map',
  route:       'route',
  mountain:    'mountain',
  fuel:        'gas-pump',
  atom:        'atom',
  swords:      'shield-alt',
  shirt:       'tshirt',
  wine:        'wine-glass-alt',
  pill:        'pills',
  card:        'credit-card',
  news:        'newspaper',
  warehouse:   'warehouse',
  factory:     'industry',
  hotel:       'hotel',
  coffee:      'coffee',
  gem:         'gem',
  anchor:      'anchor',
  box:         'box',
  wrench:      'wrench',
  calendar:    'calendar-alt',
  award:       'award',
  crosshair:   'crosshairs',
  tv:          'tv',
  watch:       'clock',
  radio:       'broadcast-tower',
  camera:      'camera',
  gallery:     'images',
  scroll:      'scroll',
  list:        'list',
  history:     'history',
  logout:      'sign-out-alt',
  google:      'google',

  // ── Legal / Finance (v3) ───────────────────────────────────────────────────
  vault:       'lock',
  tax:         'file-invoice-dollar',
  bribe:       'handshake',
  inspector:   'user-shield',
  bank:        'university',
  laundering:  'sync',

  // ── Crime (v3) ─────────────────────────────────────────────────────────────
  police:      'user-shield',
  robbery:     'hand-paper',
  bail:        'lock',
  evidence:    'folder-open',
  stolenWallet:'wallet',

  // ── Army & Warfare (v3) ────────────────────────────────────────────────────
  barracks:        'campground',
  hospital:        'hospital',
  battle:          'khanda',
  troopEnforcer:   'user-shield',
  troopSharpshooter:'crosshairs',
  troopRaider:     'motorcycle',
  troopWarden:     'shield-alt',
  troopOperative:  'user-secret',
  researchLab:     'server',
  report:          'clipboard-list',

  // ── Profile / misc (v3) ────────────────────────────────────────────────────
  editProfile: 'id-card',
  phone:       'mobile-alt',
  // Avatar portraits. These are always overridden by image icons below, but they
  // must be declared here to exist in `IconName` — otherwise `AvatarDef.icon`
  // can't reference them and every avatar fails to type-check.
  avatar1:     'user-circle',
  avatar2:     'user-circle',
  avatar3:     'user-circle',
  avatar4:     'user-circle',
  avatar5:     'user-circle',
  avatar6:     'user-circle',
  avatarOfficerMarine: 'user-circle',
  trophyPremium: 'trophy',
} as const;

export type IconName = keyof typeof iconMappings;

// We export Icons as an object mapping the keys to the createGameIcon HOC
export const Icons: Record<IconName, ReturnType<typeof createGameIcon>> = {} as any;

for (const [key, faName] of Object.entries(iconMappings)) {
  Icons[key as IconName] = createGameIcon(faName);
}

// ── Overrides for custom 3D image icons ─────────────────────────────────────
(Icons as any).clock = createImageGameIcon(require('../../assets/icons/icon_clock.png'));
(Icons as any).timer = createImageGameIcon(require('../../assets/icons/icon_clock.png'));
(Icons as any).hourglass = createImageGameIcon(require('../../assets/icons/icon_clock.png'));

(Icons as any).crown = createImageGameIcon(require('../../assets/icons/icon_crown.png'));
(Icons as any).heat = createImageGameIcon(require('../../assets/icons/icon_heat.png'));
(Icons as any).locked = createImageGameIcon(require('../../assets/icons/icon_locked.png'));
(Icons as any).manager = createImageGameIcon(require('../../assets/icons/icon_manager.png'));

(Icons as any).money = createImageGameIcon(require('../../assets/icons/icon_money.png'));
(Icons as any).coins = createImageGameIcon(require('../../assets/icons/icon_money.png'));

(Icons as any).sparkles = createImageGameIcon(require('../../assets/icons/icon_sparkler.png'));
(Icons as any).star = createImageGameIcon(require('../../assets/icons/icon_star.png'));
(Icons as any).store = createImageGameIcon(require('../../assets/icons/icon_store.png'));

(Icons as any).trendingUp = createImageGameIcon(require('../../assets/icons/icon_trending_up.png'));
(Icons as any).income = createImageGameIcon(require('../../assets/icons/icon_trending_up.png'));

// Newly added batch
(Icons as any).bell = createImageGameIcon(require('../../assets/icons/icon_bell.png'));
(Icons as any).bellActive = createImageGameIcon(require('../../assets/icons/icon_bell.png'));

(Icons as any).calendar = createImageGameIcon(require('../../assets/icons/icon_calendar.png'));
(Icons as any).close = createImageGameIcon(require('../../assets/icons/icon_close.png'));
(Icons as any).card = createImageGameIcon(require('../../assets/icons/icon_creditcard.png'));

(Icons as any).agility = createImageGameIcon(require('../../assets/icons/icon_crew_agility.png'));
(Icons as any).charisma = createImageGameIcon(require('../../assets/icons/icon_crew_charisma.png'));
(Icons as any).iq = createImageGameIcon(require('../../assets/icons/icon_crew_IQ.png'));
(Icons as any).strength = createImageGameIcon(require('../../assets/icons/icon_crew_strength.png'));

(Icons as any).empire = createImageGameIcon(require('../../assets/icons/icon_empire_tabBar.png'));
(Icons as any).home = createImageGameIcon(require('../../assets/icons/icon_home_tabBar.png'));
(Icons as any).portfolio = createImageGameIcon(require('../../assets/icons/icon_portfolio.png'));
(Icons as any).portfolioTab = createImageGameIcon(require('../../assets/icons/icon_portfolio.png'));
(Icons as any).savings = createImageGameIcon(require('../../assets/icons/icon_savings.png'));
(Icons as any).settings = createImageGameIcon(require('../../assets/icons/icon_settings.png'));
(Icons as any).trophy = createImageGameIcon(require('../../assets/icons/icon_trophy.png'));

(Icons as any).truck = createImageGameIcon(require('../../assets/icons/icon_truck.png'));
(Icons as any).package = createImageGameIcon(require('../../assets/icons/icon_truck.png'));

(Icons as any).user = createImageGameIcon(require('../../assets/icons/icon_user.png'));
(Icons as any).users = createImageGameIcon(require('../../assets/icons/icon_user.png'));

(Icons as any).landmark = createImageGameIcon(require('../../assets/icons/icon_legal_tabBar.png'));
(Icons as any).briefcase = createImageGameIcon(require('../../assets/icons/icon_portfolio.png'));
(Icons as any).map = createImageGameIcon(require('../../assets/icons/icon_carmap.png'));
(Icons as any).globe = createImageGameIcon(require('../../assets/icons/icon_region.png'));
(Icons as any).plane = createImageGameIcon(require('../../assets/icons/icon_airport.png'));
(Icons as any).car = createImageGameIcon(require('../../assets/icons/icon_taxi.png'));

// TabBar specific
(Icons as any).danger = createImageGameIcon(require('../../assets/icons/icon_crime_tabBar.png'));
// `icon_tabBar_HQ.png` was a detective/investigator figure — a mismatch for
// "Headquarters" (it was misfiled; that art now correctly serves `inspector`
// below, which is the Legal audit context it actually depicts). The HQ tab
// icon is now the domed government building.
(Icons as any).cpu = createImageGameIcon(require('../../assets/icons/icon_HQ.png'));

(Icons as any).google = createImageGameIcon(require('../../assets/icons/icon_google.png'));

// Avatars
(Icons as any).guest = createImageGameIcon(require('../../assets/icons/guest-pic.png'));
(Icons as any).avatar1 = createImageGameIcon(require('../../assets/icons/Avatar_01.png'));
(Icons as any).avatar2 = createImageGameIcon(require('../../assets/icons/Avatar_02.png'));
(Icons as any).avatar3 = createImageGameIcon(require('../../assets/icons/Avatar_03.png'));
(Icons as any).avatar4 = createImageGameIcon(require('../../assets/icons/Avatar_04.png'));
(Icons as any).avatar5 = createImageGameIcon(require('../../assets/icons/Avatar_05.png'));
(Icons as any).avatar6 = createImageGameIcon(require('../../assets/icons/Avatar_06.png'));
(Icons as any).avatarOfficerMarine = createImageGameIcon(require('../../assets/icons/icon_Avatar_OfficerMarine.png'));

// ── Legal / Finance (v3 batch) ───────────────────────────────────────────────
(Icons as any).vault = createImageGameIcon(require('../../assets/icons/icon_vault.png'));
(Icons as any).tax = createImageGameIcon(require('../../assets/icons/icon_tax.png'));
(Icons as any).bribe = createImageGameIcon(require('../../assets/icons/icon_bribe.png'));
// The misfiled HQ detective figure fits here instead — Legal's audit banner
// literally reads "bribe the Inspector".
(Icons as any).inspector = createImageGameIcon(require('../../assets/icons/icon_inspector.png'));
(Icons as any).bank = createImageGameIcon(require('../../assets/icons/icon_bank.png'));
(Icons as any).laundering = createImageGameIcon(require('../../assets/icons/icon_moneyLaundering.png'));

// ── Crime (v3 batch) ─────────────────────────────────────────────────────────
(Icons as any).police = createImageGameIcon(require('../../assets/icons/icon_police.png'));
(Icons as any).robbery = createImageGameIcon(require('../../assets/icons/icon_robbery.png'));
(Icons as any).bail = createImageGameIcon(require('../../assets/icons/icon_bail.png'));
(Icons as any).evidence = createImageGameIcon(require('../../assets/icons/icon_evidence.png'));
(Icons as any).stolenWallet = createImageGameIcon(require('../../assets/icons/icon_stolenWallet.png'));
(Icons as any).wanted = createImageGameIcon(require('../../assets/icons/icon_wanted.png'));

// ── Army & Warfare (v3 batch) ────────────────────────────────────────────────
(Icons as any).barracks = createImageGameIcon(require('../../assets/icons/icon_barracks.png'));
(Icons as any).hospital = createImageGameIcon(require('../../assets/icons/icon_hospital.png'));
(Icons as any).battle = createImageGameIcon(require('../../assets/icons/icon_battle_premium.png'));
(Icons as any).swords = createImageGameIcon(require('../../assets/icons/icon_battle_premium.png'));
(Icons as any).troopEnforcer = createImageGameIcon(require('../../assets/icons/icon_Troop_04.png'));
(Icons as any).troopSharpshooter = createImageGameIcon(require('../../assets/icons/icon_Troop_02.png'));
(Icons as any).troopRaider = createImageGameIcon(require('../../assets/icons/icon_Troop_01.png'));
(Icons as any).troopWarden = createImageGameIcon(require('../../assets/icons/icon_Troop_03.png'));
(Icons as any).troopOperative = createImageGameIcon(require('../../assets/icons/icon_Troop_Premium.png'));
(Icons as any).researchLab = createImageGameIcon(require('../../assets/icons/icon_researchCenter.png'));
(Icons as any).research = createImageGameIcon(require('../../assets/icons/icon_researchCenter.png'));
(Icons as any).report = createImageGameIcon(require('../../assets/icons/icon_report.png'));
(Icons as any).scroll = createImageGameIcon(require('../../assets/icons/icon_history.png'));
(Icons as any).trophyPremium = createImageGameIcon(require('../../assets/icons/icon_trophy_premium.png'));

// ── Profile / misc (v3 batch) ────────────────────────────────────────────────
(Icons as any).editProfile = createImageGameIcon(require('../../assets/icons/icon_editprofile.png'));
(Icons as any).phone = createImageGameIcon(require('../../assets/icons/icon_phone.png'));
(Icons as any).watch = createImageGameIcon(require('../../assets/icons/icon_wristwatch.png'));
(Icons as any).chart = createImageGameIcon(require('../../assets/icons/icon_stocks.png'));
(Icons as any).portfolio = createImageGameIcon(require('../../assets/icons/icon_stocks.png'));
(Icons as any).bag = createImageGameIcon(require('../../assets/icons/icon_bag.png'));
(Icons as any).property = createImageGameIcon(require('../../assets/icons/icon_empire.png'));

// Painted objects share one atlas; navigational arrows/close/status marks stay crisp vectors.
const paintedIcons: Partial<Record<IconName, EmblemName>> = {
  bell: 'bell', bellActive: 'bell', settings: 'gear', globe: 'globe', book: 'ledger',
  coins: 'coins', money: 'coins', star: 'star', trophy: 'trophy', trophyPremium: 'trophy',
  swords: 'swords', battle: 'swords', report: 'scroll', scroll: 'scroll', resilience: 'shield',
  mail: 'mail', key: 'key', map: 'map',
};
for (const [key, name] of Object.entries(paintedIcons)) {
  Icons[key as IconName] = function PaintedIcon({ size = 24, style }) {
    return React.createElement(IllustratedEmblem, { name: name as EmblemName, size, style });
  };
}
