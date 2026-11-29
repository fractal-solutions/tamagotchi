/* ============================================================
   state.js — pet state, save/load, migration, derived values.
   Pure logic + persistence; no DOM, no three.js.
   ============================================================ */

import {
  clamp, STAGES, BALANCE, TRAITS, FOODS,
  SAVE_KEY, SAVE_VERSION, LEGACY_KEYS, randomName, pick,
} from './config.js';

const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/* ------------------------------------------------------------
   A brand-new pet. `egg` stage by default unless migrating.
   ------------------------------------------------------------ */
export function freshPet(overrides = {}) {
  const trait = pick(TRAITS);
  const fav = pick(FOODS).id;
  let disliked = pick(FOODS).id;
  while (disliked === fav) disliked = pick(FOODS).id;

  return {
    name: randomName(),
    stage: 'egg',
    xp: 0,
    // core stats (0..100)
    hunger: 62,
    happy: 68,
    energy: 82,
    hygiene: 88,      // 100 = spotless, 0 = filthy (displayed inverted as "dirt")
    health: 100,
    // meta
    coins: BALANCE.startCoins,
    age: 0,           // seconds since hatch
    asleep: false,
    sick: false,
    sickTimer: 0,     // seconds of illness remaining after medicine
    dead: false,
    trait: trait.id,
    favFood: fav,
    dislikedFood: disliked,
    // bookkeeping
    poopStreak: 0,
    meals: 0,
    lastFed: null,
    bornAt: Date.now(),
    ...overrides,
  };
}

export function traitOf(pet) {
  return TRAITS.find((t) => t.id === pet.trait) ?? TRAITS[0];
}

/* ------------------------------------------------------------
   Stage resolution: both XP and age must gate progression, so
   you can't idle your way to an adult.
   ------------------------------------------------------------ */
export function currentStage(pet) {
  let best = STAGES[0];
  for (const s of STAGES) {
    if (pet.xp >= s.xp && pet.age >= s.minAge) best = s;
  }
  return best;
}

export function nextStage(pet) {
  const cur = currentStage(pet);
  const i = STAGES.findIndex((s) => s.id === cur.id);
  return STAGES[i + 1] ?? null;
}

/* Progress toward the next stage, 0..1 (blend of xp and age). */
export function stageProgress(pet) {
  const cur = currentStage(pet);
  const nxt = nextStage(pet);
  if (!nxt) return 1;
  const xpSpan = Math.max(1, nxt.xp - cur.xp);
  const ageSpan = Math.max(1, nxt.minAge - cur.minAge);
  const xpP = clamp((pet.xp - cur.xp) / xpSpan, 0, 1);
  const ageP = clamp((pet.age - cur.minAge) / ageSpan, 0, 1);
  return Math.min(xpP, ageP);
}

/* Overall wellbeing 0..1, drives colour + mood. */
export function wellbeing(pet) {
  const hp = clamp(pet.health) / 100;
  const core = (clamp(pet.hunger) + clamp(pet.happy) + clamp(pet.hygiene)) / 300;
  return clamp(core * 0.7 + hp * 0.3, 0, 1);
}

/* ------------------------------------------------------------
   Save / load
   ------------------------------------------------------------ */
function sanitize(raw) {
  const base = freshPet();
  const p = { ...base };

  p.name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 14) : base.name;
  p.stage = STAGES.some((s) => s.id === raw.stage) ? raw.stage : 'baby';
  p.xp = Math.max(0, num(raw.xp, 0));
  p.hunger = clamp(num(raw.hunger, base.hunger));
  p.happy = clamp(num(raw.happy, base.happy));
  p.energy = clamp(num(raw.energy, base.energy));
  // v1 stored "dirt" (0 good .. 100 bad). Accept either.
  if (typeof raw.hygiene === 'number') p.hygiene = clamp(raw.hygiene);
  else if (typeof raw.dirt === 'number') p.hygiene = clamp(100 - raw.dirt);
  p.health = clamp(num(raw.health, 100));
  p.coins = Math.max(0, Math.floor(num(raw.coins, base.coins)));
  p.age = Math.max(0, num(raw.age, 0));
  p.asleep = !!raw.asleep;
  p.sick = !!raw.sick;
  p.sickTimer = Math.max(0, num(raw.sickTimer, 0));
  p.dead = !!raw.dead;
  p.trait = TRAITS.some((t) => t.id === raw.trait) ? raw.trait : base.trait;
  p.favFood = FOODS.some((f) => f.id === raw.favFood) ? raw.favFood : base.favFood;
  p.dislikedFood = FOODS.some((f) => f.id === raw.dislikedFood) ? raw.dislikedFood : base.dislikedFood;
  p.poopStreak = Math.max(0, num(raw.poopStreak, 0));
  p.meals = Math.max(0, Math.floor(num(raw.meals, 0)));
  p.lastFed = typeof raw.lastFed === 'string' ? raw.lastFed : null;
  p.bornAt = num(raw.bornAt, Date.now());
  return p;
}

/* Migrate a v1 save blob into v2 shape. */
function migrateV1(v1) {
  const p = freshPet({
    stage: 'teen',
    xp: 480,
    hunger: num(v1.hunger, 60),
    happy: num(v1.happy, 60),
    energy: num(v1.energy, 60),
    hygiene: typeof v1.dirt === 'number' ? clamp(100 - v1.dirt) : 80,
    health: 100,
    age: num(v1.age, 300),
    coins: BALANCE.startCoins,
    name: randomName(),
  });
  return p;
}

export function savePet(pet) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, pet, t: Date.now() }));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadPet() {
  let raw = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch (_) {
    return { pet: null, migrated: false };
  }

  if (raw) {
    try {
      const d = JSON.parse(raw);
      const blob = d && d.pet ? d.pet : d;
      if (!blob || typeof blob !== 'object') return { pet: null, migrated: false };
      const pet = sanitize(blob);
      applyOfflineDecay(pet, d.t ?? blob.t);
      return { pet, migrated: false, savedAt: d.t };
    } catch (_) {
      return { pet: null, migrated: false };
    }
  }

  // No v2 save — try legacy v1
  for (const key of LEGACY_KEYS) {
    let leg = null;
    try { leg = localStorage.getItem(key); } catch (_) { break; }
    if (!leg) continue;
    try {
      const d = JSON.parse(leg);
      if (typeof d.hunger !== 'number') continue;
      const pet = migrateV1(d);
      applyOfflineDecay(pet, d.t);
      return { pet, migrated: true };
    } catch (_) { /* keep looking */ }
  }

  return { pet: null, migrated: false };
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch (_) { /* ignore */ }
}

/* ------------------------------------------------------------
   Offline decay. Capped at 8h so returning doesn't greet you
   with a corpse. Returns elapsed hours for the "welcome back" toast.
   ------------------------------------------------------------ */
export function applyOfflineDecay(pet, savedAt) {
  if (!savedAt || typeof savedAt !== 'number') return 0;
  const hrs = clamp((Date.now() - savedAt) / 3600000, 0, 8);
  if (hrs <= 0) return 0;

  if (pet.dead) return hrs;

  // Sleeping pets barely drain; assume they slept half the time away.
  const sleepShare = 0.5;
  const awakeHrs = hrs * (1 - sleepShare);
  const sleepHrs = hrs * sleepShare;

  pet.hunger = clamp(pet.hunger - awakeHrs * 3600 * 0.0035 - sleepHrs * 3600 * 0.0013);
  pet.happy = clamp(pet.happy - awakeHrs * 3600 * 0.0016);
  pet.energy = clamp(pet.energy + sleepHrs * 3600 * 0.023);
  pet.hygiene = clamp(pet.hygiene - hrs * 3600 * 0.0017);
  pet.age += hrs * 3600;

  // Being neglected hurts
  if (pet.hunger <= 0 || pet.hygiene <= 10) {
    pet.health = clamp(pet.health - hrs * 9);
  } else if (pet.happy <= 12) {
    pet.health = clamp(pet.health - hrs * 4);
  }

  // Nobody cleaned the poop
  const poops = Math.min(BALANCE.poopMax, Math.floor(hrs * 1.1));
  pet._offlinePoops = poops;

  if (pet.health <= 0) pet.dead = true;
  return hrs;
}

/* ------------------------------------------------------------
   Simulation tick. Mutates pet. Returns an event list so the
   view layer can react (sfx, particles, toasts).
   ------------------------------------------------------------ */
export function simulate(pet, dt, ctx = {}) {
  const events = [];
  if (pet.dead) return events;

  const trait = traitOf(pet);
  const stage = currentStage(pet);
  const asleep = pet.asleep;
  const starving = pet.hunger <= 0;
  const filthy = pet.hygiene <= 5;
  const tired = pet.energy <= 12;

  pet.age += dt;

  /* --- hunger --- */
  const hungerRate = BALANCE.hungerDecay[asleep ? 'asleep' : 'awake']
    * (trait.id === 'greedy' ? 1.25 : 1)
    * (stage.id === 'elder' ? 0.85 : 1);
  pet.hunger = clamp(pet.hunger - dt * hungerRate);

  /* --- energy --- */
  // BALANCE.energyDecay.asleep is negative (recovery), awake is positive (drain).
  let er = -BALANCE.energyDecay[asleep ? 'asleep' : 'awake'];
  if (trait.id === 'sleepy') er *= asleep ? 1.25 : 1.2;
  if (trait.id === 'lazy') er *= asleep ? 0.8 : 0.9;
  if (stage.id === 'elder') er *= asleep ? 0.9 : 1.15;
  pet.energy = clamp(pet.energy + dt * er);

  /* --- happiness --- */
  if (!asleep) {
    let drain = BALANCE.happyDecay.base;
    if (starving) drain += BALANCE.happyDecay.starving;
    if (pet.hygiene <= 20) drain += BALANCE.happyDecay.filthy;
    if (tired) drain += BALANCE.happyDecay.tired;
    if (pet.sick) drain += BALANCE.happyDecay.sick;
    if (trait.id === 'lazy') drain *= 0.75;
    pet.happy = clamp(pet.happy - dt * drain);
  }

  /* --- hygiene --- */
  pet.hygiene = clamp(pet.hygiene - dt * BALANCE.hygieneDecay[asleep ? 'asleep' : 'awake']);

  /* --- poop --- */
  if (pet.hygiene < 100 - BALANCE.poopThreshold) {
    pet.poopStreak += dt;
    if (pet.poopStreak > BALANCE.poopInterval) {
      pet.poopStreak = 0;
      events.push({ type: 'poop' });
    }
  } else {
    pet.poopStreak = 0;
  }

  /* --- illness --- */
  if (!pet.sick && !asleep) {
    let chance = 0;
    if (pet.hygiene < 25) chance += BALANCE.sickChancePerSec.dirty;
    if (starving) chance += BALANCE.sickChancePerSec.starving;
    if (trait.id === 'brave') chance *= 0.5;
    if (pet.health < 40) chance *= 1.6;
    if (Math.random() < chance * dt * 10) {
      pet.sick = true;
      events.push({ type: 'sick' });
    }
  }

  /* --- medicine countdown --- */
  if (pet.sick && pet.sickTimer > 0) {
    pet.sickTimer -= dt;
    if (pet.sickTimer <= 0) {
      pet.sickTimer = 0;
      pet.sick = false;
      events.push({ type: 'cured' });
    }
  }

  /* --- health --- */
  let hpDelta = 0;
  if (starving) hpDelta -= BALANCE.starvingHealth;
  if (pet.happy <= 8) hpDelta -= BALANCE.starvingHappyHP;
  if (pet.hygiene <= 5) hpDelta -= BALANCE.filthyHealth;
  if (pet.sick) hpDelta -= 1.6;
  if (hpDelta === 0 && pet.hunger > 30 && pet.happy > 30 && !pet.sick) {
    hpDelta = BALANCE.regenHealth;
  }
  // A well-cared pet regenerates; a neglected one declines.
  if (hpDelta > 0 && pet.hygiene < 20) hpDelta *= 0.35;
  pet.health = clamp(pet.health + dt * hpDelta);

  if (pet.health <= 0) {
    pet.health = 0;
    pet.dead = true;
    events.push({ type: 'died' });
  }

  /* --- stage up --- */
  const newStage = currentStage(pet);
  if (newStage.id !== pet.stage) {
    const advancing = STAGES.findIndex((s) => s.id === newStage.id)
      > STAGES.findIndex((s) => s.id === pet.stage);
    pet.stage = newStage.id;
    if (advancing) events.push({ type: 'evolve', stage: newStage });
  }

  return events;
}

/* ------------------------------------------------------------
   Player actions — return { ok, msg, events, ...deltas }
   ------------------------------------------------------------ */
export function feedPet(pet, food) {
  if (pet.dead) return { ok: false, msg: '…', silent: true };
  if (pet.asleep) return { ok: false, msg: 'Shh… sleeping 😴' };
  if (pet.stage === 'egg') return { ok: false, msg: 'The egg cannot eat yet 🥚' };
  if (pet.coins < food.coin) return { ok: false, msg: `Need ${food.coin} coins 🪙`, sound: 'error' };
  if (pet.hunger > 95) return { ok: false, msg: 'Too full! 🍖' };

  const trait = traitOf(pet);
  pet.coins -= food.coin;
  pet.meals += 1;
  pet.lastFed = food.id;

  const greedy = trait.id === 'greedy' ? 1.2 : 1;
  let hunger = food.hunger * greedy;

  let happy = food.happy;
  let reaction = null;
  if (food.id === pet.favFood) {
    happy += 14;
    reaction = 'love';
  } else if (food.id === pet.dislikedFood) {
    happy -= 12;
    reaction = 'hate';
  }

  pet.hunger = clamp(pet.hunger + hunger);
  pet.happy = clamp(pet.happy + happy);
  pet.energy = clamp(pet.energy + food.energy);
  pet.health = clamp(pet.health + food.health);
  pet.hygiene = clamp(pet.hygiene - food.dirt * 0.5);

  const events = [];
  // Junk food can make them poorly
  if (food.health < 0 && !pet.sick) {
    const risk = BALANCE.sickChancePerSec.badFood * (trait.id === 'brave' ? 0.5 : 1);
    if (Math.random() < risk) {
      pet.sick = true;
      events.push({ type: 'sick' });
    }
  }

  addXp(pet, BALANCE.xp.feed * (reaction === 'love' ? 1.5 : 1), events);

  return {
    ok: true,
    msg: reaction === 'love' ? `${pet.name} loves ${food.name}! 😍`
      : reaction === 'hate' ? `${pet.name} hates ${food.name}… 😖`
        : `Nom nom! ${food.emoji}`,
    sound: reaction === 'hate' ? 'error' : 'feed',
    events,
    deltas: { hunger, happy },
  };
}

export function petThePet(pet) {
  if (pet.dead) return { ok: false, silent: true };
  if (pet.asleep) return { ok: false, msg: 'Shh… sleeping 😴' };
  if (pet.stage === 'egg') return { ok: false, msg: 'The egg wobbles… 🥚' };

  pet.happy = clamp(pet.happy + 12);
  const events = [];
  addXp(pet, BALANCE.xp.pet, events);

  let coins = 0;
  if (Math.random() < BALANCE.petCoinChance) {
    const [lo, hi] = BALANCE.petCoinAmount;
    coins = Math.floor(lo + Math.random() * (hi - lo + 1));
    pet.coins += coins;
  }
  return { ok: true, msg: coins ? `Hehe~ +${coins}🪙` : 'Hehe~ 💖', sound: 'happy', events, coins };
}

export function playWithPet(pet, mode) {
  if (pet.dead) return { ok: false, silent: true };
  if (pet.asleep) return { ok: false, msg: 'Shh… sleeping 😴' };
  if (pet.energy < mode.energy) return { ok: false, msg: 'Too sleepy to play 😴', sound: 'error' };
  if (!stageAllows(pet, mode.minStage)) return { ok: false, msg: `Needs to be a ${mode.minStage} 🐣` };

  const trait = traitOf(pet);
  const happyGain = mode.happy * (trait.id === 'playful' ? 1.35 : 1);
  pet.happy = clamp(pet.happy + happyGain);
  pet.energy = clamp(pet.energy - mode.energy);
  pet.hunger = clamp(pet.hunger - 4);

  const events = [];
  addXp(pet, mode.xp, events);

  return { ok: true, msg: `Wheee! ${mode.emoji}`, sound: 'play', events, deltas: { happy: happyGain } };
}

export function toggleSleep(pet) {
  if (pet.dead) return { ok: false, silent: true };
  pet.asleep = !pet.asleep;
  const events = [];
  if (!pet.asleep) addXp(pet, BALANCE.xp.sleepCycle, events);
  return { ok: true, msg: pet.asleep ? 'Lights out… 🌙' : 'Good morning! ☀️', sound: pet.asleep ? 'sleep' : 'wake', events };
}

export function cleanPet(pet) {
  if (pet.dead) return { ok: false, silent: true };
  const wasDirty = pet.hygiene < 95;
  pet.hygiene = 100;
  pet.poopStreak = 0;
  const events = [];
  events.push({ type: 'cleanAll' });
  addXp(pet, BALANCE.xp.clean, events);
  return { ok: true, msg: wasDirty ? 'All clean! ✨' : 'Already spotless! ✨', sound: 'clean', events };
}

export function giveMedicine(pet) {
  if (pet.dead) return { ok: false, silent: true };
  if (!pet.sick) return { ok: false, msg: 'Not sick! 💚' };
  if (pet.coins < BALANCE.medicineCost) {
    return { ok: false, msg: `Medicine costs ${BALANCE.medicineCost}🪙`, sound: 'error' };
  }
  pet.coins -= BALANCE.medicineCost;
  pet.sickTimer = BALANCE.cureSeconds;
  const events = [];
  addXp(pet, BALANCE.xp.cure * 0.2, events);
  return { ok: true, msg: 'Medicine taken 💊', sound: 'heal', events };
}

export function addXp(pet, amount, events = []) {
  const before = currentStage(pet);
  pet.xp += amount;
  if (events) {
    const after = currentStage(pet);
    if (after.id !== before.id) {
      const advancing = STAGES.findIndex((s) => s.id === after.id) > STAGES.findIndex((s) => s.id === before.id);
      if (advancing) {
        pet.stage = after.id;
        events.push({ type: 'evolve', stage: after });
      }
    }
  }
  return events;
}

export function stageAllows(pet, minStageId) {
  const need = STAGES.findIndex((s) => s.id === minStageId);
  const cur = STAGES.findIndex((s) => s.id === pet.stage);
  return cur >= need;
}

/* Pretty age string */
export function formatAge(seconds) {
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}
