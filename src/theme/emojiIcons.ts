import { IconName } from './icons';

/**
 * Maps every emoji string used in data files to an IconName.
 * Used by EmojiIcon component to render lucide icons instead of emoji.
 */
export const EMOJI_ICON_MAP: Record<string, IconName> = {
  // Shopping / bags
  '🛍️': 'bag', '👜': 'bag', '🛒': 'bag',
  // Combat / strength
  '🥊': 'strength', '💪': 'strength', '🏋️': 'strength', '🏋️‍♂️': 'strength',
  '⚔️': 'swords', '🗡️': 'swords',
  // Vehicles
  '🚗': 'car', '🏎️': 'car', '🚙': 'car',
  // Properties
  '🏠': 'property', '🏡': 'property', '🏘️': 'property', '🏚️': 'property',
  '🏢': 'property', '🏙️': 'landmark', '🏬': 'store', '🏗️': 'hammer',
  '🏛️': 'landmark', '🏦': 'landmark',
  // Drugs / pharma
  '💊': 'pill', '💉': 'pill',
  // Weapons
  '🔫': 'crosshair',
  // Gambling / dice
  '🎰': 'dice', '🎲': 'dice', '♠️': 'dice', '🃏': 'dice',
  // Art / creativity
  '🖼️': 'palette', '🎨': 'palette',
  // Technology
  '💻': 'cpu', '📱': 'cpu',
  // Money / finance
  '💰': 'money', '💵': 'money', '💹': 'income', '📈': 'income', '📉': 'incomeDown',
  '📊': 'portfolio', '⚖️': 'portfolio',
  // Documents
  '📋': 'book', '📄': 'book', '📰': 'news',
  // Keys / locks
  '🔑': 'key',
  // Briefcase / work
  '💼': 'briefcase',
  // Trophies / awards
  '🏆': 'trophy', '🥇': 'award', '🎖️': 'award', '🏅': 'award',
  // Gems / luxury
  '💎': 'gem', '💍': 'gem',
  // Brain / intelligence
  '🧠': 'iq',
  // Training / athletics
  '🎽': 'strength',
  // Stealth / eyes
  '👁️': 'stealth', '🕶️': 'stealth', '🕵️': 'stealth', '🕵️‍♂️': 'stealth',
  // People
  '🕴️': 'user', '👨‍💼': 'user', '👩‍💼': 'user', '🧑‍✈️': 'user',
  '👔': 'shirt',
  // Ships / water transport
  '⛴️': 'ship', '🚢': 'ship', '🛳️': 'ship', '🛥️': 'anchor', '⚓': 'anchor',
  // Fuel / industry
  '🛢️': 'fuel', '⛽': 'fuel',
  // Air transport
  '✈️': 'plane', '🛩️': 'plane', '🚁': 'plane',
  // Ground transport / routes
  '🚆': 'route', '🛤️': 'route', '🛣️': 'route',
  // Maps / geography
  '🗺️': 'map', '🌫️': 'snowflake',
  // Cold / weather
  '❄️': 'snowflake', '🌧️': 'snowflake', '☁️': 'globe',
  // Nuclear / science
  '☢️': 'atom', '⚗️': 'research', '⚛️': 'atom', '🔬': 'microscope', '🧬': 'atom',
  // Globe / world
  '🌍': 'globe', '🌎': 'globe', '🌏': 'globe', '🏝️': 'globe',
  // Speed / energy
  '🚀': 'agility', '⚡': 'agility', '🌩️': 'agility', '♾️': 'agility',
  // Stars / prestige
  '⭐': 'star', '🌟': 'star', '✨': 'sparkles',
  // Fire / heat
  '🔥': 'heat',
  // Target / aim
  '🎯': 'target', '🔍': 'target',
  // Tools / gear
  '⚙️': 'wrench', '🔧': 'wrench', '🔨': 'hammer', '⛏️': 'pickaxe',
  // Arrows / direction
  '⬆️': 'arrowUp', '⬇️': 'arrowDown',
  // Gifts
  '🎁': 'gift',
  // Warnings / status
  '⚠️': 'warning', '🔴': 'warning', '🟡': 'warning', '🟢': 'success',
  // Shield / protection
  '🛡️': 'resilience',
  // Crown
  '👑': 'crown',
  // Calendar
  '🗓️': 'calendar', '📅': 'calendar',
  // Ghost / phantom — use stealth
  '👻': 'stealth',
  // Web / network
  '🕸️': 'target',
  // Wall / iron — use resilience
  '🧱': 'resilience',
  // Entertainment
  '🎭': 'drama', '🎪': 'drama',
  // Music
  '🎵': 'music', '🎸': 'music', '🎤': 'music',
  // Gaming
  '🎮': 'gamepad',
  // Food
  '🍽️': 'food', '☕': 'coffee',
  // Furniture
  '🛋️': 'sofa',
  // Nature / sun
  '☀️': 'sun', '🌄': 'sun',
  // Mountain
  '⛰️': 'mountain', '🏔️': 'mountain',
  // Bell
  '🔔': 'bell', '🛎️': 'bell',
  // Refresh / cycle
  '🔄': 'refresh',
  // Robot / tech
  '🤖': 'cpu',
  // Candle — use sun
  '🕯️': 'sun',
  // Box / package
  '📦': 'box',
  // Warehouse / factory / hotel
  '🏭': 'factory',
  // Knife / tools
  '🦿': 'agility',
  // Handcuffs / gloves — map to target
  '🧤': 'agility',
  // Book
  '📚': 'book', '📖': 'book',
  // Skull
  '💀': 'danger', '☠️': 'danger',
  // Villain / spy
  '🦹': 'wanted',
};
