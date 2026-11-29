/* ============================================================
   config.js — tuning + static game data
   Everything balance-related lives here.
   ============================================================ */

export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* ------------------------------------------------------------
   Life stages
   Each stage scales the pet's body and gates foods/actions.
   xp       : XP needed to reach this stage
   scale    : overall body size multiplier
   squash   : how round/squat the body is (<1 = squat baby)
   ear      : antenna length multiplier
   eyes     : eye size multiplier
   palette  : base hue/sat/light for the body
   ------------------------------------------------------------ */
export const STAGES = [
  {
    id: 'egg', name: 'Egg', emoji: '🥚', xp: 0, minAge: 0,
    scale: 0.72, squash: 1.0, ear: 0.0, eyes: 0.0,
    eyeBase: 0.92, sat: 0.42, light: 0.80,
    blurb: 'Something stirs inside…',
  },
  {
    id: 'baby', name: 'Baby', emoji: '🐣', xp: 40, minAge: 25,
    scale: 0.78, squash: 0.92, ear: 0.55, eyes: 1.15,
    eyeBase: 0.92, sat: 0.72, light: 0.76,
    blurb: 'Tiny and clingy. Needs feeding often.',
  },
  {
    id: 'child', name: 'Child', emoji: '🐥', xp: 160, minAge: 120,
    scale: 0.9, squash: 0.9, ear: 0.8, eyes: 1.05,
    eyeBase: 0.92, sat: 0.78, light: 0.74,
    blurb: 'Curious and playful. Loves the ball game.',
  },
  {
    id: 'teen', name: 'Teen', emoji: '🐤', xp: 420, minAge: 300,
    scale: 1.0, squash: 0.88, ear: 1.0, eyes: 1.0,
    eyeBase: 0.92, sat: 0.8, light: 0.72,
    blurb: 'Opinionated. Has favourites now.',
  },
  {
    id: 'adult', name: 'Adult', emoji: '🐔', xp: 900, minAge: 600,
    scale: 1.12, squash: 0.94, ear: 1.15, eyes: 0.95,
    eyeBase: 0.9, sat: 0.76, light: 0.7,
    blurb: 'Fully grown and dignified.',
  },
  {
    id: 'elder', name: 'Elder', emoji: '🦉', xp: 1800, minAge: 1200,
    scale: 1.16, squash: 0.98, ear: 1.3, eyes: 0.9,
    eyeBase: 0.86, sat: 0.55, light: 0.66,
    blurb: 'Wise, slow, and sleeps a lot.',
  },
];

export const stageIndexById = (id) => Math.max(0, STAGES.findIndex((s) => s.id === id));

/* ------------------------------------------------------------
   Foods — each has cost, stat effects, and taste reactions
   hunger : hunger restored
   happy  : happiness delta
   energy : energy delta
   health : health delta
   dirt   : hygiene penalty (0..100 units added to dirt)
   coin   : cost in coins
   ------------------------------------------------------------ */
export const FOODS = [
  { id: 'apple',  name: 'Apple',     emoji: '🍎', coin: 2,  hunger: 14, happy: 2,  energy: 3,  health: 2, dirt: 4 },
  { id: 'bread',  name: 'Bread',     emoji: '🍞', coin: 4,  hunger: 24, happy: 3,  energy: 5,  health: 1, dirt: 6 },
  { id: 'fish',   name: 'Fish',      emoji: '🐟', coin: 7,  hunger: 30, happy: 8,  energy: 8,  health: 6, dirt: 8 },
  { id: 'cake',   name: 'Cake',      emoji: '🍰', coin: 9,  hunger: 20, happy: 18, energy: 4,  health: -4, dirt: 12 },
  { id: 'candy',  name: 'Candy',     emoji: '🍬', coin: 3,  hunger: 6,  happy: 12, energy: 8,  health: -3, dirt: 8 },
  { id: 'broccoli', name: 'Broccoli', emoji: '🥦', coin: 5, hunger: 26, happy: -6, energy: 6, health: 12, dirt: 5 },
  { id: 'sushi',  name: 'Sushi',     emoji: '🍣', coin: 12, hunger: 38, happy: 14, energy: 10, health: 10, dirt: 9 },
];

export const foodById = (id) => FOODS.find((f) => f.id === id);

/* Play modes unlocked by stage */
export const PLAYS = [
  { id: 'ball',  name: 'Ball',  emoji: '🎾', minStage: 'baby',  energy: 12, happy: 16, xp: 12 },
  { id: 'catch', name: 'Catch', emoji: '🎯', minStage: 'child', energy: 16, happy: 20, xp: 20 },
];

/* ------------------------------------------------------------
   Simulation balance. All *_PER_SEC are units per real second.
   ------------------------------------------------------------ */
export const BALANCE = {
  hungerDecay:      { awake: 1.05, asleep: 0.40 },
  energyDecay:      { awake: 0.65, asleep: -7.0 },   // negative = recovers
  happyDecay:       { base: 0.48, starving: 1.1, filthy: 0.8, tired: 0.5, sick: 0.7 },
  hygieneDecay:     { awake: 0.50, asleep: 0.18 },

  // health pressure
  starvingHealth:   6.0,     // hp/sec lost when hunger == 0
  starvingHappyHP:  2.5,
  filthyHealth:     2.0,     // hp/sec lost at dirt >= 90
  regenHealth:      3.5,

  // illness
  sickChancePerSec: { dirty: 0.004, badFood: 0.02, starving: 0.002 },
  medicineCost:     14,
  cureSeconds:      18,

  // poop
  poopThreshold:    32,
  poopInterval:     42,
  poopMax:          6,

  // economy
  startCoins:       25,
  petCoinChance:    0.55,    // coins earned when petting
  petCoinAmount:    [1, 3],

  // xp rewards
  xp: { feed: 6, pet: 5, clean: 8, sleepCycle: 10, playBall: 12, catchWin: 22, cure: 15 },
};

/* Personality quirks picked once per pet at birth */
export const TRAITS = [
  { id: 'greedy',   name: 'Greedy',   emoji: '🍽️', note: 'Feeds are worth more, but gets hungry faster.' },
  { id: 'playful',  name: 'Playful',  emoji: '🎈', note: 'Play gives extra happiness.' },
  { id: 'sleepy',   name: 'Sleepy',   emoji: '💤', note: 'Recovers energy fast, but decays when awake.' },
  { id: 'brave',    name: 'Brave',    emoji: '🛡️', note: 'Resists sickness better.' },
  { id: 'lazy',     name: 'Lazy',     emoji: '🛋️', note: 'Loses happiness slowly, gains energy slowly.' },
];

/* Valid ranges for a save migration */
export const SAVE_VERSION = 2;
export const SAVE_KEY = 'pixelpet.save.v2';
export const LEGACY_KEYS = ['pixelpet.save.v1'];

const PET_NAMES = [
  'Pixel', 'Mochi', 'Biscuit', 'Noodle', 'Tofu', 'Pebble', 'Sprout', 'Button',
  'Waffle', 'Peanut', 'Gizmo', 'Muffin', 'Cocoa', 'Jellybean', 'Wasabi', 'Pudding',
];
export const randomName = () => pick(PET_NAMES);
