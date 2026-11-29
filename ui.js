/* ============================================================
   ui.js — DOM: stat bars, panels, food menu, naming, minigame.
   Talks to the rest of the app through a small callback API.
   ============================================================ */

import { clamp, FOODS, STAGES, TRAITS } from './config.js';
import { currentStage, nextStage, stageProgress, traitOf, formatAge } from './state.js';

export function createUI(handlers) {
  const $ = (id) => document.getElementById(id);

  const el = {
    name: $('pet-name'),
    stage: $('pet-stage'),
    stageBlurb: $('pet-blurb'),
    coins: $('coins'),
    trait: $('trait'),
    foodHint: $('food-hint'),
    bars: {
      hunger: [$('bar-hunger'), $('num-hunger')],
      happy: [$('bar-happy'), $('num-happy')],
      energy: [$('bar-energy'), $('num-energy')],
      hygiene: [$('bar-hygiene'), $('num-hygiene')],
      health: [$('bar-health'), $('num-health')],
    },
    growth: [$('bar-growth'), $('num-growth')],
    age: $('num-age'),
    toast: $('toast'),
    floaters: $('floaters'),
    foodMenu: $('food-menu'),
    gameOver: $('gameover'),
    goAge: $('go-age'),
    goName: $('go-name'),
    nameDialog: $('name-dialog'),
    nameInput: $('name-input'),
    sickBanner: $('sick-banner'),
    minigame: $('minigame'),
    mgScore: $('mg-score'),
    mgTime: $('mg-time'),
    mgArena: $('mg-arena'),
    mgResult: $('mg-result'),
    soundBtn: $('btn-sound'),
    helpPanel: $('help-panel'),
  };

  let toastTimer = 0;
  let foodMenuOpen = false;

  /* ---------------- toast ---------------- */
  function toast(msg) {
    if (!msg) return;
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1700);
  }

  /* ---------------- floating +N labels ---------------- */
  function floater(text, kind = 'good') {
    const d = document.createElement('div');
    d.className = `floater ${kind}`;
    d.textContent = text;
    d.style.left = `${38 + Math.random() * 24}%`;
    el.floaters.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  /* ---------------- stat colours ---------------- */
  function colorFor(v, invert = false) {
    const good = invert ? 100 - v : v;
    if (good > 60) return 'linear-gradient(90deg,#5fe08a,#8ef5ae)';
    if (good > 30) return 'linear-gradient(90deg,#ffd36e,#ffe9a8)';
    return 'linear-gradient(90deg,#ff5f7e,#ff92a8)';
  }

  function setBar(pair, value, invert = false, label) {
    const [bar, num] = pair;
    bar.style.width = `${clamp(value)}%`;
    bar.style.background = colorFor(value, invert);
    num.textContent = label ?? Math.round(value);
  }

  /* ---------------- main stat render ---------------- */
  function render(pet) {
    const stage = currentStage(pet);
    const nxt = nextStage(pet);

    el.name.textContent = pet.name;
    el.stage.textContent = `${stage.emoji} ${stage.name}`;
    el.stageBlurb.textContent = nxt ? stage.blurb : 'Fully grown ✨';
    el.coins.textContent = pet.coins;

    const tr = traitOf(pet);
    el.trait.textContent = `${tr.emoji} ${tr.name}`;
    el.trait.title = tr.note;

    setBar(el.bars.hunger, pet.hunger);
    setBar(el.bars.happy, pet.happy);
    setBar(el.bars.energy, pet.energy);
    setBar(el.bars.hygiene, pet.hygiene);
    setBar(el.bars.health, pet.health);

    const prog = stageProgress(pet);
    el.growth[0].style.width = `${prog * 100}%`;
    el.growth[0].style.background = 'linear-gradient(90deg,#b9c9ff,#e0d4ff)';
    el.growth[1].textContent = nxt ? `${Math.round(prog * 100)}%` : 'MAX';
    el.age.textContent = formatAge(pet.age);

    // sick banner
    el.sickBanner.classList.toggle('show', !!pet.sick);

    // favourite-food hint
    const fav = FOODS.find((f) => f.id === pet.favFood);
    const hate = FOODS.find((f) => f.id === pet.dislikedFood);
    el.foodHint.textContent = fav ? `${fav.emoji} loves ${fav.name} · ${hate.emoji} hates ${hate.name}` : '';

    // action availability
    document.querySelectorAll('button[data-act]').forEach((b) => {
      const act = b.dataset.act;
      // Never disable flow/escape actions — otherwise you can get stuck
      // (e.g. the "Hatch a new pet" button when the pet is dead).
      if (act === 'reset' || act === 'help' || act === 'sound' || act === 'name' || act === 'mg-close') {
        b.disabled = false;
        b.classList.remove('disabled');
        return;
      }
      let dis = pet.dead;
      if (act === 'feed' && pet.stage === 'egg') dis = true;
      if (act === 'play' && (pet.stage === 'egg' || pet.energy < 16)) dis = true;
      if (act === 'medicine' && !pet.sick) dis = true;
      b.disabled = dis;
      b.classList.toggle('disabled', dis);
    });

    // food menu prices greying
    if (foodMenuOpen) refreshFoodMenu(pet);
  }

  /* ---------------- food menu ---------------- */
  function buildFoodMenu() {
    el.foodMenu.innerHTML = '';
    const signed = (n) => `${n >= 0 ? '+' : ''}${n}`;
    FOODS.forEach((f) => {
      const b = document.createElement('button');
      b.className = 'food-item';
      b.dataset.food = f.id;
      b.innerHTML = `
        <span class="fi-emoji">${f.emoji}</span>
        <span class="fi-body">
          <span class="fi-name">${f.name}</span>
          <span class="fi-stats">${signed(f.hunger)}🍖 ${signed(f.happy)}😊 ${signed(f.health)}❤️</span>
        </span>
        <span class="fi-price">${f.coin}🪙</span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        handlers.onFeed(f.id);
      });
      el.foodMenu.appendChild(b);
    });
  }

  function refreshFoodMenu(pet) {
    el.foodMenu.querySelectorAll('.food-item').forEach((b) => {
      const f = FOODS.find((x) => x.id === b.dataset.food);
      if (!f) return;
      b.classList.toggle('unaffordable', pet.coins < f.coin);
      b.classList.toggle('fav', f.id === pet.favFood);
      b.classList.toggle('hated', f.id === pet.dislikedFood);
    });
  }

  function toggleFoodMenu(force) {
    foodMenuOpen = force ?? !foodMenuOpen;
    el.foodMenu.classList.toggle('open', foodMenuOpen);
    if (foodMenuOpen) handlers.onMenuOpen();
  }
  function closeFoodMenu() {
    if (foodMenuOpen) toggleFoodMenu(false);
  }

  /* ---------------- buttons ---------------- */
  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    // Guard on the attribute so a visually-greyed button can never hijack
    // a flow action, and flow actions never get stuck disabled.
    if (btn.disabled) return;
    handlers.onAction(btn.dataset.act);
  });

  /* close the food menu when clicking elsewhere */
  document.addEventListener('click', (e) => {
    if (!foodMenuOpen) return;
    if (e.target.closest('#food-menu') || e.target.closest('[data-act="feed"]')) return;
    closeFoodMenu();
  });

  /* ---------------- naming dialog ---------------- */
  function askName(defaultName, onDone) {
    el.nameInput.value = defaultName;
    el.nameDialog.classList.add('show');
    setTimeout(() => {
      el.nameInput.focus();
      el.nameInput.select();
    }, 60);

    const finish = (value) => {
      el.nameDialog.classList.remove('show');
      el.nameInput.removeEventListener('keydown', onKey);
      $('name-ok').removeEventListener('click', onOk);
      const clean = (value || '').trim().slice(0, 14) || defaultName;
      onDone(clean);
    };
    const onKey = (ev) => {
      if (ev.key === 'Enter') finish(el.nameInput.value);
    };
    const onOk = () => finish(el.nameInput.value);
    el.nameInput.addEventListener('keydown', onKey);
    $('name-ok').addEventListener('click', onOk);
  }

  /* ---------------- game over ---------------- */
  function showGameOver(pet) {
    el.goName.textContent = pet.name;
    el.goAge.textContent = formatAge(pet.age);
    el.gameOver.classList.add('show');
  }
  function hideGameOver() {
    el.gameOver.classList.remove('show');
  }

  /* ---------------- help ---------------- */
  function toggleHelp(force) {
    const open = force ?? !el.helpPanel.classList.contains('show');
    el.helpPanel.classList.toggle('show', open);
  }

  function setSoundIcon(muted) {
    el.soundBtn.textContent = muted ? '🔇' : '🔊';
    el.soundBtn.title = muted ? 'Sound off' : 'Sound on';
  }

  /* ============================================================
     Catch mini-game — DOM-based, timing focused
     ============================================================ */
  const mg = {
    active: false,
    running: false,
    score: 0,
    hits: 0,
    misses: 0,
    timeLeft: 0,
    spawnTimer: 0,
    targets: [],
    raf: 0,
    last: 0,
  };

  function openMinigame() {
    mg.active = true;
    el.minigame.classList.add('show');
    el.mgResult.innerHTML = '';
    startMinigameRound();
  }

  function startMinigameRound() {
    mg.score = 0;
    mg.hits = 0;
    mg.misses = 0;
    mg.timeLeft = 20;
    mg.spawnTimer = 0;
    mg.running = true;
    clearTargets();
    el.mgScore.textContent = '0';
    el.mgTime.textContent = '20s';
    mg.last = performance.now();
    cancelAnimationFrame(mg.raf);
    mg.raf = requestAnimationFrame(mgLoop);
  }

  function clearTargets() {
    mg.targets.forEach((t) => t.el.remove());
    mg.targets = [];
  }

  function spawnTarget() {
    const size = 10 + Math.random() * 8; // percent of arena width
    const left = 6 + Math.random() * (88 - size);
    const top = 8 + Math.random() * (84 - size);
    const el2 = document.createElement('button');
    el2.className = 'mg-target';
    el2.style.width = `${size}%`;
    // keep the hit circle visually round despite the arena's 16:10 aspect
    el2.style.aspectRatio = '1 / 1';
    el2.style.height = 'auto';
    el2.style.left = `${left}%`;
    el2.style.top = `${top}%`;
    el2.innerHTML = '🎾';
    const life = 900 + Math.random() * 700;

    const target = { el: el2, life, age: 0, done: false };

    // Hit test in PIXELS measured from the element's own box, so the
    // generous radius is truly circular regardless of arena aspect.
    const onHit = (ev) => {
      if (target.done || !mg.running) return;
      const r = el2.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const reach = Math.max(r.width, r.height) / 2 + 10; // + finger margin
      if (Math.hypot(ev.clientX - cx, ev.clientY - cy) > reach) return;

      ev.preventDefault();
      ev.stopPropagation();
      target.done = true;
      mg.hits += 1;
      mg.score += 10;
      el.mgScore.textContent = mg.score;
      el2.classList.add('hit');
      handlers.onCatchHit();
      setTimeout(() => el2.remove(), 180);
    };
    el2.addEventListener('pointerdown', onHit);
    el.mgArena.appendChild(el2);
    mg.targets.push(target);
  }

  function mgLoop(now) {
    if (!mg.running) return;
    const dt = Math.min(0.05, (now - mg.last) / 1000);
    mg.last = now;

    mg.timeLeft -= dt;
    el.mgTime.textContent = `${Math.max(0, mg.timeLeft).toFixed(1)}s`;

    mg.spawnTimer -= dt;
    const interval = Math.max(0.32, 0.75 - (20 - mg.timeLeft) * 0.018);
    if (mg.spawnTimer <= 0 && mg.targets.length < 5) {
      spawnTarget();
      mg.spawnTimer = interval;
    }

    for (let i = mg.targets.length - 1; i >= 0; i--) {
      const t = mg.targets[i];
      if (t.done) {
        mg.targets.splice(i, 1);
        continue;
      }
      t.age += dt * 1000;
      const remain = 1 - t.age / t.life;
      if (remain <= 0) {
        // missed
        t.done = true;
        mg.misses += 1;
        t.el.classList.add('miss');
        handlers.onCatchMiss();
        setTimeout(() => t.el.remove(), 200);
        mg.targets.splice(i, 1);
        continue;
      }
      // Fade as it ages for urgency (no transform — keeps the hit box stable).
      t.el.style.opacity = `${0.35 + remain * 0.65}`;
    }

    if (mg.timeLeft <= 0) {
      endMinigameRound();
      return;
    }
    mg.raf = requestAnimationFrame(mgLoop);
  }

  function endMinigameRound() {
    mg.running = false;
    cancelAnimationFrame(mg.raf);
    clearTargets();
    const coins = Math.floor(mg.score / 5);
    el.mgResult.innerHTML = `
      <div class="mg-final">
        <strong>${mg.score}</strong> points · ${mg.hits} caught · ${mg.misses} missed
        <div class="mg-coins">+${coins} 🪙</div>
      </div>`;
    handlers.onMinigameEnd({ score: mg.score, hits: mg.hits, misses: mg.misses, coins });
  }

  function closeMinigame() {
    mg.running = false;
    mg.active = false;
    cancelAnimationFrame(mg.raf);
    clearTargets();
    el.minigame.classList.remove('show');
  }

  /* Always allow escaping the mini-game: backdrop click or Esc.
     (The Done button routes through data-act="mg-close" -> main.js,
     but these keep you from ever getting stuck.) */
  el.minigame.addEventListener('pointerdown', (e) => {
    if (!mg.active) return;
    // only when the backdrop itself is hit, not the dialog box
    if (e.target === el.minigame) {
      e.preventDefault();
      handlers.onCloseMinigame();
    }
  });

  /* ============================================================
     Keyboard shortcuts
     ============================================================ */
  const keymap = {
    1: 'feed', 2: 'pet', 3: 'play', 4: 'sleep', 5: 'clean', 6: 'medicine',
  };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (mg.active) {
      if (e.key === 'Escape') handlers.onCloseMinigame();
      return;
    }
    const act = keymap[e.key];
    if (act) handlers.onAction(act);
    if (e.key === 'Escape') { closeFoodMenu(); toggleHelp(false); }
    if (e.key.toLowerCase() === 'f') toggleFoodMenu();
  });

  /* ---------------- init ---------------- */
  buildFoodMenu();

  return {
    render, toast, floater, toggleFoodMenu, closeFoodMenu, askName,
    showGameOver, hideGameOver, toggleHelp, setSoundIcon,
    openMinigame, closeMinigame,
    isMinigameActive: () => mg.active,
    el,
  };
}
