import { CONFIG } from './config.js';
import { $, show, hide, clamp01 } from './dom.js';
import { PiggyScene } from './threePiggy.js';
import { Fireworks } from './fireworks.js';
import { CoinSfx } from './sfx.js';

const els = {
  canvas: /** @type {HTMLCanvasElement} */($('#scene')),
  lock: /** @type {HTMLElement} */($('#lock')),
  lockForm: /** @type {HTMLFormElement} */($('#lockForm')),
  pass: /** @type {HTMLInputElement} */($('#pass')),
  lockErr: /** @type {HTMLElement} */($('#lockErr')),
  hud: /** @type {HTMLElement} */($('#hud')),
  progress: /** @type {HTMLElement} */($('#progress')),
  progressText: /** @type {HTMLElement} */($('#progressText')),
  envelopes: /** @type {HTMLElement} */($('#envelopes')),
  openCount: /** @type {HTMLElement} */($('#openCount')),
  btnBackToPig: /** @type {HTMLButtonElement} */($('#btnBackToPig')),
  modal: /** @type {HTMLElement} */($('#modal')),
  modalTitle: /** @type {HTMLElement} */($('#modalTitle')),
  modalBody: /** @type {HTMLElement} */($('#modalBody')),
  modalClose: /** @type {HTMLButtonElement} */($('#modalClose')),
  bgm: /** @type {HTMLAudioElement} */($('#bgm')),
  btnMusic: /** @type {HTMLButtonElement} */($('#btnMusic')),
  btnReset: /** @type {HTMLButtonElement} */($('#btnReset'))
};

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// Simple client-side state
const opened = new Set();
const collected = new Set();
let unlocked = false;
let envelopesReadyToOpen = false;

/** @type {PiggyScene | null} */
let pig = null;
/** @type {Fireworks | null} */
let fireworks = null;
/** @type {CoinSfx | null} */
let coinSfx = null;

function vibrate(ms = CONFIG.HAPTIC_MS) {
  try {
    if (ms > 0 && 'vibrate' in navigator) navigator.vibrate(ms);
  } catch { /* ignore */ }
}

function setProgress(p01) {
  const p = clamp01(p01);
  els.progress.style.width = `${(p * 100).toFixed(0)}%`;
  els.progressText.textContent = `${(p * 100).toFixed(0)}%`;
}

function openModal(title, node) {
  els.modalTitle.textContent = title;
  els.modalBody.innerHTML = '';
  els.modalBody.appendChild(node);
  show(els.modal);
}

function closeModal() {
  hide(els.modal);
  els.modalTitle.textContent = '';
  els.modalBody.innerHTML = '';
}

function markOpened(n) {
  const key = String(n);
  opened.add(key);

  const btn = /** @type {HTMLElement|null} */ (document.querySelector(`.envelope[data-env='${key}']`));
  if (btn) btn.classList.add('opened');

  const realOpened = [...opened].filter((x) => x === '1' || x === '2' || x === '3' || x === '4').length;
  els.openCount.textContent = `Đã mở: ${realOpened}/4`;
}

function renderPhotoGift() {
  const wrap = document.createElement('div');
  wrap.className = 'gallery';
  for (const src of CONFIG.PHOTOS) {
    const img = document.createElement('img');
    img.src = src;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = 'Kỷ niệm';
    wrap.appendChild(img);
  }
  return wrap;
}

function renderMoneyGift() {
  const card = document.createElement('div');
  card.className = 'money';
  card.innerHTML = `
    <div class='moneyTop'>
      <div class='moneyLabel'>Lì xì online</div>
      <div class='moneyValue'>500.000₫</div>
    </div>
    <div class='moneyNote'>
      (Thiết kế minh họa, không phải tiền thật) — chúc em một năm mới rủng rỉnh may mắn.
    </div>
  `;
  return card;
}

function renderLetterGift() {
  const box = document.createElement('div');
  box.className = 'letter';
  const pre = document.createElement('pre');
  pre.textContent = CONFIG.LETTER;
  box.appendChild(pre);
  return box;
}

function renderLuckyGift() {
  const wrap = document.createElement('div');
  wrap.className = 'lucky';
  wrap.innerHTML = `
    <div class='luckyLine'>${escapeHtml(CONFIG.LUCKY_LINE)}</div>
    <p class='p dim'>Chạm vào nền để “bật” pháo hoa 3D.</p>
  `;

  // Small action: tap to show fireworks
  wrap.addEventListener('click', () => startFireworks(), { passive: true });
  return wrap;
}

async function init3D() {
  if (!coinSfx) coinSfx = new CoinSfx({ enabled: !!CONFIG.COIN_SFX });
  pig = new PiggyScene({
    canvas: els.canvas,
    pigUrl: CONFIG.ASSETS.PIG_GLB,
    coinUrl: CONFIG.ASSETS.COIN_GLB,
    onCoinImpact: (strength01) => {
      // WebAudio requires unlock() from a user gesture; play() will no-op until then.
      if (coinSfx) coinSfx.play(strength01);
    }
  });
  fireworks = new Fireworks();

  // Fireworks update (only does work when attached)
  pig.addTicker((dt) => {
    if (fireworks && fireworks.group.parent) fireworks.tick(dt);
  });

  await pig.init();
}

function startFireworks() {
  if (!pig || !fireworks) return;
  fireworks.attach(pig.scene);
  // Burst immediately
  for (let i = 0; i < 3; i++) fireworks.burst(220);
}

function stopFireworks() {
  if (!fireworks) return;
  fireworks.dispose();
}

function gotoPig() {
  hide(els.envelopes);
  hide(els.lock);
  show(els.hud);
  unlocked = true;
}

function gotoEnvelopes() {
  hide(els.hud);
  show(els.envelopes);
}

function resetAll() {
  opened.clear();
  collected.clear();
  envelopesReadyToOpen = false;
  document.querySelectorAll('.envelope.opened').forEach((el) => el.classList.remove('opened'));
  document.querySelectorAll('.envelope.collected').forEach((el) => el.classList.remove('collected'));
  els.openCount.textContent = 'Đã mở: 0/4';

  closeModal();
  stopFireworks();

  hide(els.envelopes);
  hide(els.hud);
  show(els.lock);

  els.pass.value = '';
  els.lockErr.textContent = '';
  unlocked = false;
  setProgress(0);

  if (pig) {
    pig.dispose();
    pig = null;
  }
  init3D().catch((e) => {
    console.error(e);
    els.lockErr.textContent = 'Không load được 3D. Hãy thử refresh hoặc đổi trình duyệt.';
  });
}

function setupUI() {
  // Music toggle
  els.btnMusic.addEventListener('click', async () => {
    vibrate(10);
    const a = els.bgm;
    try {
      if (a.paused) {
        await a.play();
        els.btnMusic.textContent = '🔊 Nhạc: Bật';
      } else {
        a.pause();
        els.btnMusic.textContent = '🔇 Nhạc: Tắt';
      }
    } catch {
      // Autoplay restriction
      els.btnMusic.textContent = '🔇 Nhạc: Tắt';
    }
  });

  els.btnReset.addEventListener('click', () => {
    vibrate(15);
    resetAll();
  });

  // Lock
  els.lockForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const value = els.pass.value.trim();
    if (value !== CONFIG.PASSWORD) {
      vibrate(30);
      els.lockErr.textContent = 'Sai mật mã rồi 😼';
      return;
    }
    els.lockErr.textContent = '';
    gotoPig();
  });

  // Modal
  els.modalClose.addEventListener('click', closeModal);
  els.modal.addEventListener('click', (ev) => {
    if (ev.target === els.modal) closeModal();
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeModal();
  });

  // Envelopes
  document.querySelectorAll('.envelope').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = btn.getAttribute('data-env');
      if (!n) return;

      // Phase 1: "collect" all 4 envelopes (fly up) before allowing open.
      if (!collected.has(n)) {
        vibrate(12);
        collected.add(n);
        btn.classList.add('collected');

        const count = [...collected].filter((x) => x === '1' || x === '2' || x === '3' || x === '4').length;
        els.openCount.textContent = `Đã lấy: ${count}/4`;

        if (count >= 4) {
          envelopesReadyToOpen = true;
          const title = /** @type {HTMLElement|null} */ (document.querySelector('#envTitle'));
          const sub = /** @type {HTMLElement|null} */ (document.querySelector('#envSub'));
          if (title) title.textContent = 'Đã đủ 4 bao lì xì ✨';
          if (sub) sub.textContent = 'Giờ thì chạm từng bao để mở quà.';
          els.openCount.textContent = 'Đã mở: 0/4';
        }
        return;
      }

      // Phase 2: open after all collected
      if (!envelopesReadyToOpen) {
        vibrate(8);
        return;
      }
      if (opened.has(n)) {
        vibrate(8);
        return;
      }

      vibrate(15);
      if (n === '1') openModal('Lì xì #1 — 5 ảnh', renderPhotoGift());
      if (n === '2') openModal('Lì xì #2 — 500.000₫', renderMoneyGift());
      if (n === '3') openModal('Lì xì #3 — Thư chúc năm mới', renderLetterGift());
      if (n === '4') openModal('Lì xì #4 — Bí mật lớn', renderLuckyGift());
      markOpened(n);
    }, { passive: true });
  });

  els.btnBackToPig.addEventListener('click', () => {
    vibrate(12);
    gotoPig();
  }, { passive: true });
}

function setupInteractions() {
  // Drop coin on pig tap
  els.canvas.addEventListener('pointerdown', (ev) => {
    if (!unlocked || !pig) return;
    if (!pig.isPigHit(ev)) return;
    vibrate(CONFIG.HAPTIC_MS);

    // Unlock WebAudio SFX on the first real user gesture.
    if (coinSfx) coinSfx.unlock().catch(() => void 0);

    pig.dropCoin({ maxCoins: CONFIG.MAX_COINS, dropLimit: CONFIG.DROP_LIMIT });
    // Chỉ đếm coin đã drop (không tính 40 coin sẵn)
    const droppedCount = pig.coins.filter(c => !c.isInitial).length;
    const p = Math.min(1, droppedCount / CONFIG.TARGET_COINS);
    setProgress(p);

    if (p >= 1) {
      pig.freezeCoins();
      // Lightweight "break" then reveal.
      pig.breakPig().catch(() => void 0);
      gotoEnvelopes();
    } else {
      if (pig && pig.coins && pig.coins.length % 6 === 0) vibrate(10);
    }
  }, { passive: true });
}

async function boot() {
  setupUI();
  setupInteractions();

  try {
    await init3D();
  } catch (e) {
    console.error(e);
    els.lockErr.textContent = 'Không load được 3D. Hãy thử refresh hoặc đổi trình duyệt.';
  }

  // Default counts
  els.openCount.textContent = 'Đã mở: 0/4';
  setProgress(0);
}

boot();
