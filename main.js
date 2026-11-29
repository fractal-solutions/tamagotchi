/* ============================================================
   main.js — orchestration: game loop, input, action dispatch,
   animation, persistence, and the glue between state/ui/world.
   ============================================================ */

import * as THREE from 'three';
import { clamp, STAGES, PLAYS, BALANCE, foodById } from './config.js';
import {
  freshPet, loadPet, savePet, clearSave, addXp,
  simulate, feedPet, petThePet, toggleSleep, cleanPet,
  giveMedicine, currentStage, wellbeing,
} from './state.js';
import {
  scene, camera, renderer, controls, petGroup, body, eyes, ears, mouth,
  arms, blush, zzz, poopGroup, eggShell, idle,
  hearts, sparkles, throwFood, bounceBall, coinBurst,
  spawnPoop, clearPoops, clearFx, updateWorld,
  setStageTarget, snapStage, resetWorld,
} from './world.js';
import { createUI } from './ui.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';

const TICK_HZ = 8;
const AUTOSAVE_MS = 5000;

/* ============================================================
   Pet instance
   ============================================================ */
let pet;
let booted = false;
// TEMP QA: URL params (?stage=baby&energy=90&reset=1) for manual testing
const q = new URLSearchParams(location.search);

function boot() {
  const { pet: loaded, migrated, savedAt } = loadPet();

  if (loaded) {
    pet = loaded;
    if (migrated) {
      ui.toast(`Welcome back! ${pet.name} grew up a bit 🎉`);
    } else if (savedAt) {
      const mins = Math.floor((Date.now() - savedAt) / 60000);
      if (mins >= 15) {
        const label = mins >= 60 ? `${Math.floor(mins / 60)}h` : `${mins}m`;
        ui.toast(`Welcome back! You were away ${label} 💤`);
      }
    }
  } else {
    pet = freshPet();
    needsNaming = true;
  }

  // Recreate any poop piles from time away
  const offlinePoops = Math.min(pet._offlinePoops ?? 0, BALANCE.poopMax);
  for (let i = 0; i < offlinePoops; i++) spawnPoop();
  delete pet._offlinePoops;

  const stage = currentStage(pet);
  snapStage(stage);

  if (pet.dead) ui.showGameOver(pet);
  if (pet.sick) ui.toast(`${pet.name} feels poorly 🤒`);

  ui.render(pet);
  booted = true;

  if (needsNaming) {
    ui.askName(pet.name, (name) => {
      pet.name = name;
      ui.render(pet);
      ui.toast(`Say hi to ${pet.name}! 🥚`);
      savePet(pet);
    });
  }
}

/* ============================================================
   UI with handlers
   ============================================================ */
let needsNaming = false;

const ui = createUI({
  onAction: (act) => handleAction(act),
  onFeed: (foodId) => doFeed(foodId),
  onBlocked: (act) => handleBlocked(act),
  onMenuOpen: () => ui.render(pet),
  onCloseMinigame: () => closeMinigame(),
  onCatchHit: () => sfx.catchHit(),
  onCatchMiss: () => sfx.catchMiss(),
  onMinigameEnd: (res) => finishMinigame(res),
});

/* ============================================================
   Action handling
   ============================================================ */
function pop(delay = 0) {
  setTimeout(() => { idle.pop = 1; }, delay);
}

function applyResult(res) {
  if (!res) return;
  if (!res.ok) {
    if (res.sound) sfx[res.sound]();
    if (res.msg) ui.toast(res.msg);
    return;
  }
  if (res.sound) sfx[res.sound]();
  if (res.msg) ui.toast(res.msg);

  if (res.deltas) {
    if (res.deltas.happy > 4) ui.floater(`+${Math.round(res.deltas.happy)} 😊`, 'good');
    if (res.deltas.happy < -4) ui.floater(`${Math.round(res.deltas.happy)} 😖`, 'bad');
    if (res.deltas.hunger > 4) ui.floater(`+${Math.round(res.deltas.hunger)} 🍖`, 'good');
  }

  processEvents(res.events ?? []);
  ui.render(pet);
  savePet(pet);
}

function processEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'poop':
        if (poopGroup.children.length < BALANCE.poopMax) spawnPoop();
        break;
      case 'cleanAll':
        clearPoops();
        sparkles(16, 'blue');
        break;
      case 'sick':
        sfx.sick();
        ui.toast(`${pet.name} is sick! 🤒`);
        break;
      case 'cured':
        sfx.heal();
        ui.toast(`${pet.name} feels better! 💚`);
        sparkles(10, 'green');
        break;
      case 'evolve':
        onEvolve(ev.stage);
        break;
      case 'died':
        onDied();
        break;
      default:
        break;
    }
  }
}

function handleAction(act) {
  unlockAudio();
  controls.autoRotate = false;

  switch (act) {
    case 'feed':
      ui.toggleFoodMenu();
      return;
    case 'pet':
      sfx.tap();
      idle.squash = 0.5;
      idle.wiggle = 0.6;
      hearts(4);
      pop();
      applyResult(petThePet(pet));
      return;
    case 'play':
      if (pet.energy < 16) {
        sfx.error();
        ui.toast('Too sleepy to play 😴');
        return;
      }
      if (currentStage(pet) === STAGES[0]) {
        ui.toast('The egg is still hatching… 🥚');
        return;
      }
      openMinigame();
      return;
    case 'sleep': {
      const wasAsleep = pet.asleep;
      const res = toggleSleep(pet);
      applyResult(res);
      if (!wasAsleep) controls.autoRotate = true;
      return;
    }
    case 'clean':
      applyResult(cleanPet(pet));
      idle.squash = 0.35;
      return;
    case 'medicine':
      applyResult(giveMedicine(pet));
      return;
    case 'reset':
      doReset();
      return;
    case 'help':
      ui.toggleHelp();
      return;
    case 'sound': {
      const next = !isMuted();
      setMuted(next);
      ui.setSoundIcon(next);
      if (!next) sfx.tap();
      return;
    }
    case 'name':
      ui.askName(pet.name, (name) => {
        pet.name = name;
        ui.render(pet);
        savePet(pet);
        ui.toast(`Now called ${name} ✨`);
      });
      return;
    case 'mg-close':
      closeMinigame();
      return;
    default:
      break;
  }
}

function doFeed(foodId) {
  const food = foodById(foodId);
  if (!food) return;
  const res = feedPet(pet, food);
  ui.closeFoodMenu();
  if (!res.ok) {
    applyResult(res);
    return;
  }
  sfx.feed();
  throwFood();
  idle.chew = 1.1;
  pop(0);
  setTimeout(() => sparkles(6), 460);
  if (pet.favFood === foodId) hearts(3);
  applyResult(res);
}

function onEvolve(stage) {
  sfx.evolution();
  setStageTarget(stage);
  idle.pop = 1;
  sparkles(22, 'gold');
  ui.floater(`${stage.emoji} ${stage.name}!`, 'special');
  ui.toast(`✨ Evolved into a ${stage.name}!`);

  // cinematic: nudge camera slightly
  controls.autoRotate = true;
  setTimeout(() => { controls.autoRotate = false; }, 3500);
}

function onDied() {
  sfx.lose();
  idle.pop = 0;
  ui.showGameOver(pet);
  savePet(pet);
}

/* ============================================================
   Mini-game lifecycle
   ============================================================ */
let mgOpen = false;

function openMinigame() {
  if (currentStage(pet) === STAGES[0]) {
    ui.toast('The egg is still hatching… 🥚');
    return;
  }
  const mode = PLAYS.find((p) => p.id === 'catch') ?? PLAYS[0];
  if (pet.energy < mode.energy) {
    sfx.error();
    ui.toast('Too sleepy to play 😴');
    return;
  }
  // charge energy up-front
  pet.energy = clamp(pet.energy - mode.energy);
  mgOpen = true;
  ui.render(pet);
  sfx.play();
  ui.openMinigame();
}

function finishMinigame(res) {
  pet.coins += res.coins;
  const happyGain = clamp(8 + res.hits * 1.2, 8, 22);
  pet.happy = clamp(pet.happy + happyGain);

  if (res.score > 0) {
    // XP reward, scaled by performance
    import('./state.js').then(({ addXp }) => { addXp(pet, Math.min(30, res.hits * 2)); });
    sfx.win();
    ui.toast(`Caught ${res.hits}! +${res.coins}🪙`);
    if (res.coins > 0) coinBurst(Math.min(8, 2 + res.hits));
    hearts(Math.min(4, 1 + Math.floor(res.hits / 3)));
    ui.floater(`+${happyGain} 😊`, 'good');
  } else {
    sfx.lose();
    ui.toast('Try again? 🎯');
  }

  ui.render(pet);
  savePet(pet);
}

function closeMinigame() {
  mgOpen = false;
  ui.closeMinigame();
  ui.render(pet);
}

/* ============================================================
   Reset / new pet
   ============================================================ */
function doReset() {
  clearSave();
  clearPoops();
  clearFx();
  resetWorld();
  pet = freshPet();
  const stage = currentStage(pet);
  snapStage(stage);
  ui.hideGameOver();
  ui.render(pet);
  ui.askName(pet.name, (name) => {
    pet.name = name;
    ui.render(pet);
    savePet(pet);
    ui.toast(`Say hi to ${name}! 🥚`);
  });
  if (!pet.dead) ui.toast('A new egg appeared 🥚');
}

/* ============================================================
   Tap the pet directly
   ============================================================ */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt = 0;

renderer.domElement.addEventListener('pointerdown', () => { downAt = performance.now(); });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (performance.now() - downAt > 320) return;
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.intersectObject(body, false).length) {
    handleAction('pet');
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ============================================================
   Pet animation — driven by state each frame
   ============================================================ */
function animatePet(dt, time) {
  const asleep = pet.asleep;
  const mood = wellbeing(pet);
  const stage = currentStage(pet);
  const isEgg = stage.id === 'egg';

  // decay idle impulses
  idle.pop = Math.max(0, idle.pop - dt * 2.2);
  idle.squash = Math.max(0, idle.squash - dt * 2);
  idle.chew = Math.max(0, idle.chew - dt);
  idle.wiggle = Math.max(0, idle.wiggle - dt);

  const sleepTarget = asleep ? 1 : 0;
  idle.sleepEase += (sleepTarget - idle.sleepEase) * Math.min(1, dt * 6);
  const sleepy = idle.sleepEase;
  zzz.visible = sleepy > 0.35 && !pet.dead && !isEgg;

  // --- blink ---
  idle.nextBlink -= dt;
  if (idle.nextBlink <= 0) {
    idle.blink = 0.13;
    idle.nextBlink = 2.2 + Math.random() * 3.5;
  }
  if (idle.blink > 0) idle.blink -= dt;

  const eyelid = pet.dead ? 0.06
    : (idle.blink > 0 || sleepy > 0.6) ? 0.08
      : 1;
  eyes.forEach((e) => {
    const target = eyelid * (1 - sleepy * 0.85);
    const cur = e.userData.ball.scale.y;
    e.userData.ball.scale.y = cur + (target - cur) * Math.min(1, dt * 22);
    e.userData.shine.visible = target > 0.35;
  });

  // --- mouth ---
  const chewPulse = idle.chew > 0 ? Math.sin(idle.chew * 34) * 0.5 + 0.5 : 0;
  const open = 0.55 + chewPulse * 0.9 + (1 - mood) * 0.35;
  mouth.scale.set(1 + chewPulse * 0.22, open, 4);
  if (mood < 0.35 && !pet.dead) mouth.rotation.z = Math.PI + (1 - mood) * 0.4;
  else mouth.rotation.z = Math.PI;

  blush.forEach((b) => { b.material.opacity = 0.12 + mood * 0.4; });

  // --- hop / squash ---
  const hopArc = idle.pop > 0 ? Math.sin(Math.min(1, 1 - idle.pop) * Math.PI) : 0;
  const breathe = Math.sin(time * (asleep ? 1.1 : 2.0)) * 0.018;
  const squashAmt = idle.squash > 0 ? Math.sin(idle.squash * 20) * 0.06 : 0;

  petGroup.position.y += (hopArc * 0.34 - petGroup.position.y) * Math.min(1, dt * 16);
  const sy = 1 + breathe - squashAmt * 1.4 + hopArc * 0.05;
  const sxz = 1 - breathe * 0.6 + squashAmt - hopArc * 0.03;
  petGroup.scale.set(
    petGroup.scale.x + (sxz - petGroup.scale.x) * Math.min(1, dt * 14),
    petGroup.scale.y + (sy - petGroup.scale.y) * Math.min(1, dt * 14),
    petGroup.scale.z + (sxz - petGroup.scale.z) * Math.min(1, dt * 14),
  );

  // --- body attitude ---
  if (isEgg) {
    // egg rocks gently; more when about to hatch
    const urgency = Math.min(1, pet.xp / 40);
    petGroup.rotation.z = Math.sin(time * (1.4 + urgency * 3)) * (0.03 + urgency * 0.09);
    petGroup.rotation.x = Math.sin(time * 1.1) * 0.02;
    petGroup.rotation.y = 0;
  } else {
    petGroup.rotation.x += ((sleepy * 0.16) - petGroup.rotation.x) * Math.min(1, dt * 5);
    petGroup.rotation.z = idle.wiggle > 0
      ? Math.sin(idle.wiggle * 32) * 0.06
      : Math.sin(time * 0.9) * 0.02 + sleepy * 0.1;
    petGroup.rotation.y = Math.sin(time * 0.55) * 0.12 * (1 - sleepy);
  }

  // --- ears ---
  ears.forEach((ear, i) => {
    const s = i === 0 ? -1 : 1;
    ear.rotation.z = -s * 0.28
      + Math.sin(time * 2.6 + i * 1.7) * 0.07 * (1 - sleepy)
      - s * sleepy * 0.25;
    const bulb = ear.userData.bulbMat;
    bulb.emissiveIntensity = asleep ? 0.15
      : pet.sick ? 0.1
        : 0.45 + mood * 0.5 + Math.sin(time * 3 + i) * 0.1;
  });

  // --- arms ---
  arms.forEach((a) => {
    const s = a.userData.side;
    const lift = mood * 0.16;
    const hug = sleepy * 0.12;
    a.position.x = s * (0.95 - hug);
    a.position.y = a.userData.rest.y + lift - (1 - mood) * 0.22 + Math.sin(time * 2.2 + s) * 0.02;
    a.rotation.z = -s * (0.5 - lift * 1.4);
  });

  // --- body colour handled in world.updateWorld via view ---
}

/* ============================================================
   Main loop
   ============================================================ */
let last = performance.now();
let tickAcc = 0;
let uiAcc = 0;
let saveAcc = 0;
let time = 0;
let isNight = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;

  if (booted) {
    // fixed-step simulation
    tickAcc += dt;
    const step = 1 / TICK_HZ;
    let guard = 0;
    while (tickAcc >= step && guard++ < 8) {
      const events = simulate(pet, step);
      if (events.length) processEvents(events);
      tickAcc -= step;
    }

    animatePet(dt, time);

    updateWorld(dt, time, {
      mood: wellbeing(pet),
      sick: pet.sick,
      dead: pet.dead,
    });

    uiAcc += dt;
    if (uiAcc > 0.12) { ui.render(pet); uiAcc = 0; }

    saveAcc += dt;
    if (saveAcc > AUTOSAVE_MS / 1000) { savePet(pet); saveAcc = 0; }

    // day / night
    const wantNight = pet.asleep || pet.dead;
    if (wantNight !== isNight) {
      isNight = wantNight;
      document.body.classList.toggle('night', isNight);
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

/* ============================================================
   Start
   ============================================================ */
ui.setSoundIcon(isMuted());
boot();
requestAnimationFrame(frame);

// sensible save on unload
addEventListener('beforeunload', () => { if (pet) savePet(pet); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && pet) savePet(pet);
});

// expose for debugging in the console
window.__pet = () => pet;
window.__debug = {
  save: () => savePet(pet),
  render: () => ui.render(pet),
};

