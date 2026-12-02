javascript: (() => {
  'use strict';

  const INSTANCE_SYMBOL = Symbol.for('JAVEX_DINO_ENGINE_V5_2');
  const MENU_ID = 'javex-dino-panel-v52';
  const STYLE_ID = 'javex-dino-style-v52';

  // Cift enjeksiyon ve sistem korumasi
  if (window[INSTANCE_SYMBOL] || document.getElementById(MENU_ID)) {
    return;
  }

  /**
   * Canli oyun motoru ve DOM referanslarini guvenli sekilde dondurur.
   */
  function getEngineRefs() {
    const runner = window.Runner?.instance_;
    const tRex = runner?.tRex;
    const distanceMeter = runner?.distanceMeter;
    const horizon = runner?.horizon;
    const coeff = distanceMeter?.config?.COEFFICIENT;
    const runnerContainer = document.querySelector('.runner-container');
    const canvas = document.querySelector('.runner-canvas');
    const ctx = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;

    if (
      !runner ||
      !tRex ||
      !distanceMeter ||
      !horizon ||
      typeof coeff !== 'number' ||
      !Number.isFinite(coeff) ||
      coeff <= 0 ||
      !(runnerContainer instanceof HTMLElement) ||
      !(canvas instanceof HTMLCanvasElement) ||
      !ctx
    ) {
      return null;
    }

    return { runner, tRex, distanceMeter, horizon, coeff, runnerContainer, canvas, ctx };
  }

  const engine = getEngineRefs();
  if (!engine) {
    return;
  }

  window[INSTANCE_SYMBOL] = true;

  const { runner, tRex, distanceMeter, horizon, coeff, runnerContainer, canvas, ctx } = engine;

  /**
   * @typedef {Object} SuiteState
   * @property {boolean} godMode
   * @property {boolean} restartPulse
   * @property {boolean} pauseActive
   * @property {boolean} muted
   * @property {boolean} scoreAddPulse
   * @property {boolean} scoreMaxPulse
   * @property {boolean} autoScoreActive
   * @property {number} autoScorePerSec
   * @property {boolean} smartBot
   * @property {number | null} botReflexPreset
   * @property {number} botAggression
   * @property {boolean} autoLaserDefense
   * @property {boolean} defenseBeamActive
   * @property {boolean} infiniteJump
   * @property {boolean} jetpack
   * @property {boolean} jumpBoostActive
   * @property {number | null} customJumpVelocity
   * @property {boolean} lowGravity
   * @property {boolean} hyperGravity
   * @property {boolean} timeWarp
   * @property {number | null} speedLockPreset
   * @property {number | null} lockedSpeed
   * @property {boolean} obstacleMagnet
   * @property {boolean} noCactus
   * @property {boolean} noBirds
   * @property {boolean} freezeActive
   * @property {boolean} reverseActive
   * @property {boolean} invertPulse
   * @property {boolean} eyeLaser
   * @property {boolean} speedTrail
   * @property {boolean} hitboxView
   * @property {boolean} shockwaveAura
   * @property {boolean} rgbCycle
   * @property {boolean} discoMode
   * @property {boolean} screenShake
   * @property {boolean} customSkin
   * @property {boolean} mirrorView
   * @property {boolean} isHoldingInput
   * @property {number} hue
   * @property {number} rotation
   * @property {number} scale
   * @property {number} brightness
   * @property {number} contrast
   * @property {number} invert
   * @property {number} frameTick
   * @property {number} laserCooldownMs
   * @property {Array<{x: number, y: number, w: number, h: number, hue: number}>} trailNodes
   * @property {Array<{x: number, y: number, r: number, alpha: number}>} shockwaves
   */

  /**
   * @typedef {Object} ModEntry
   * @property {'Sistem' | 'Otopilot' | 'Fizik' | 'Dunya' | 'Gorsel'} category
   * @property {string} title
   * @property {string} subtitle
   * @property {string} badge
   * @property {boolean} isResetAction
   * @property {() => boolean} isActiveFn
   * @property {() => void} action
   */

  const CONFIG = Object.freeze({
    version: 'v5.2',
    defaultSpeed: 6,
    maxSafeSpeed: 850,
    defaultJumpVelocity: 10,
    boostedJumpVelocity: 15,
    defaultGravity: 0.6,
    maxSafeScore: 99999999,
    trailMaxNodes: 24,
    laserEyeOffsetX: 31,
    laserEyeOffsetY: 13,
    laserDefenseRangePx: 250,
    laserDestroyIntervalMs: 60,
    hudRefreshMs: 200,
    discoIntervalMs: 320,
    accentPrimary: '#38bdf8',
    accentSecondary: '#818cf8',
    accentSuccess: '#10b981',
    accentDanger: '#f43f5e',
  });

  /**
   * Guvenli sonlu sayi donusturucu.
   * @param {unknown} val
   * @param {number} fallback
   * @returns {number}
   */
  function toFinite(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  const abortController = new AbortController();
  const { signal } = abortController;

  // Orijinal motor metotlari ve baglamlari (geri alinabilir kancalar icin)
  const origRunnerUpdate = typeof runner.update === 'function' ? runner.update.bind(runner) : null;
  const origGameOver = typeof runner.gameOver === 'function' ? runner.gameOver.bind(runner) : null;
  const origTRexDraw = typeof tRex.draw === 'function' ? tRex.draw.bind(tRex) : null;
  const origSetJumpVelocity =
    typeof tRex.setJumpVelocity === 'function' ? tRex.setJumpVelocity.bind(tRex) : null;
  const origSoundFx = runner.soundFx ?? null;

  // Sessiz mod icin sifir-hatali Proxy
  const silentSoundProxy = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return undefined;
        }
        return { play: () => {} };
      },
    }
  );

  // Orijinal DOM ve fizik degerleri
  const baseBodyOverscroll = document.body.style.overscrollBehaviorY || '';
  const baseHtmlOverscroll = document.documentElement.style.overscrollBehaviorY || '';
  const baseRunnerTransform = runnerContainer.style.transform || '';
  const baseCanvasOpacity = canvas.style.opacity || '1';
  const baseBodyFilter = document.body.style.filter || '';
  const baseDropVelocity = toFinite(tRex.config?.DROP_VELOCITY, 15);
  const baseMaxJumpHeight = toFinite(tRex.config?.MAX_JUMP_HEIGHT, 90);
  const baseCloudSpeed = toFinite(horizon.cloudSpeed, 0.2);

  /** @type {SuiteState} */
  const state = Object.seal({
    godMode: false,
    restartPulse: false,
    pauseActive: false,
    muted: false,
    scoreAddPulse: false,
    scoreMaxPulse: false,
    autoScoreActive: false,
    autoScorePerSec: 0,
    smartBot: false,
    botReflexPreset: null,
    botAggression: 1.0,
    autoLaserDefense: false,
    defenseBeamActive: false,
    infiniteJump: false,
    jetpack: false,
    jumpBoostActive: false,
    customJumpVelocity: null,
    lowGravity: false,
    hyperGravity: false,
    timeWarp: false,
    speedLockPreset: null,
    lockedSpeed: null,
    obstacleMagnet: false,
    noCactus: false,
    noBirds: false,
    freezeActive: false,
    reverseActive: false,
    invertPulse: false,
    eyeLaser: false,
    speedTrail: false,
    hitboxView: false,
    shockwaveAura: false,
    rgbCycle: false,
    discoMode: false,
    screenShake: false,
    customSkin: false,
    mirrorView: false,
    isHoldingInput: false,
    hue: 0,
    rotation: 0,
    scale: 1,
    brightness: 100,
    contrast: 100,
    invert: 0,
    frameTick: 0,
    laserCooldownMs: 0,
    trailNodes: [],
    shockwaves: [],
  });

  let lastTimestamp = performance.now();
  let lastDeltaMs = 16.67;
  let hudAccumulator = 0;
  let scoreAccumulator = 0;
  let discoAccumulator = 0;
  let cachedActiveCount = 0;
  let activeCategory = 'Sistem';
  let isMinimized = false;

  const customSkinImage = new Image();
  customSkinImage.decoding = 'async';
  customSkinImage.addEventListener(
    'error',
    () => {
      state.customSkin = false;
      recomputeActiveCount();
      renderModList();
      showToast('⚠️ Görsel yüklenemedi; özel kaplama kapatıldı.');
    },
    { signal }
  );

  /**
   * Oyun duraklatilmis veya crashed durumdayken bile canvas'i temiz bir kareyle yeniler.
   */
  function forceCleanCanvasFrame() {
    if (!origRunnerUpdate) {
      return;
    }
    try {
      origRunnerUpdate();
      renderPostFrameEffects(0);
    } catch {
      // Sifir log ilkesi: sessiz guvenli gecis
    }
  }

  /**
   * Lazer durumlarini senkronize eder; kapatildiginda isini aninda temizler.
   */
  function syncLaserState() {
    if (!state.autoLaserDefense) {
      state.defenseBeamActive = false;
      state.laserCooldownMs = 0;
    }
    if (!state.eyeLaser && !state.autoLaserDefense) {
      state.defenseBeamActive = false;
      state.laserCooldownMs = 0;
      forceCleanCanvasFrame();
    }
  }

  /**
   * Aktif mod sayisini hesaplar.
   */
  function recomputeActiveCount() {
    let total = 0;
    const keys = [
      'godMode',
      'pauseActive',
      'muted',
      'autoScoreActive',
      'smartBot',
      'autoLaserDefense',
      'infiniteJump',
      'jetpack',
      'jumpBoostActive',
      'lowGravity',
      'hyperGravity',
      'timeWarp',
      'obstacleMagnet',
      'noCactus',
      'noBirds',
      'freezeActive',
      'reverseActive',
      'eyeLaser',
      'speedTrail',
      'hitboxView',
      'shockwaveAura',
      'rgbCycle',
      'discoMode',
      'screenShake',
      'customSkin',
      'mirrorView',
    ];
    for (let i = 0; i < keys.length; i += 1) {
      if (state[keys[i]]) {
        total += 1;
      }
    }
    if (state.lockedSpeed !== null) {
      total += 1;
    }
    if (state.botReflexPreset !== null) {
      total += 1;
    }
    cachedActiveCount = total;
  }

  /**
   * Hizi guvenli aralikta uygular veya kilitler.
   * @param {number} speed
   * @param {boolean} lock
   */
  function setEngineSpeed(speed, lock = false) {
    if (!Number.isFinite(speed)) {
      return;
    }
    const clamped = Math.max(0, Math.min(CONFIG.maxSafeSpeed, speed));
    state.lockedSpeed = lock ? clamped : null;
    if (typeof runner.setSpeed === 'function') {
      runner.setSpeed(clamped);
    }
    runner.currentSpeed = clamped;
    recomputeActiveCount();
  }

  /**
   * Belirli bir hiz kilidini ac/kapa yapar.
   * @param {number} presetSpeed
   * @param {string} labelText
   */
  function toggleSpeedLockPreset(presetSpeed, labelText) {
    if (state.speedLockPreset === presetSpeed) {
      state.speedLockPreset = null;
      state.lockedSpeed = null;
      setEngineSpeed(CONFIG.defaultSpeed, false);
      showToast(`⚡ ${labelText} kapatıldı.`);
      return;
    }
    state.timeWarp = false;
    state.speedLockPreset = presetSpeed;
    setEngineSpeed(presetSpeed, true);
    showToast(`⚡ ${labelText} aktif.`);
  }

  /**
   * Belirli bir otopilot refleks seviyesini ac/kapa yapar.
   * @param {number} aggression
   * @param {string} labelText
   */
  function toggleBotReflexPreset(aggression, labelText) {
    if (state.botReflexPreset === aggression) {
      state.botReflexPreset = null;
      state.botAggression = 1.0;
      state.smartBot = false;
      showToast(`🤖 ${labelText} kapatıldı.`);
      return;
    }
    state.botReflexPreset = aggression;
    state.botAggression = aggression;
    state.smartBot = true;
    showToast(`🤖 ${labelText} aktif.`);
  }

  /**
   * Yuksek sicrama modunu ac/kapa yapar.
   */
  function toggleJumpBoost() {
    if (state.jumpBoostActive) {
      state.jumpBoostActive = false;
      state.customJumpVelocity = null;
      if (origSetJumpVelocity) {
        origSetJumpVelocity(CONFIG.defaultJumpVelocity);
      }
      showToast('🦘 Yüksek Sıçrama kapatıldı.');
      return;
    }
    state.jumpBoostActive = true;
    state.customJumpVelocity = CONFIG.boostedJumpVelocity;
    if (origSetJumpVelocity) {
      origSetJumpVelocity(CONFIG.boostedJumpVelocity);
    }
    showToast('🦘 Yüksek Sıçrama (15) aktif.');
  }

  /**
   * Puan degerini guvenli sinirlarda isler ve distanceMeter'i aninda gunceller.
   * @param {number} points
   * @param {'set' | 'add' | 'mul'} op
   */
  function updateScorePoints(points, op) {
    const current = Math.max(0, Math.min(CONFIG.maxSafeScore, toFinite(runner.distanceRan, 0) * coeff));
    let next = current;
    if (op === 'set') {
      next = points;
    } else if (op === 'add') {
      next = current + points;
    } else if (op === 'mul') {
      next = current * points;
    }
    const safePoints = Number.isFinite(next) ? Math.max(0, Math.min(CONFIG.maxSafeScore, next)) : 0;
    runner.distanceRan = safePoints / coeff;
    if (typeof distanceMeter.update === 'function') {
      distanceMeter.update(0, Math.floor(safePoints));
    }
  }

  /**
   * Kullanici URL girdisini yalnizca https veya base64 gorsel semalariyla dogrular.
   * @param {string} raw
   * @returns {string | null}
   */
  function validateSafeImageUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) {
      return null;
    }
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i.test(val)) {
      return val.replace(/\s+/g, '');
    }
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Gorsel transform katmanini gunceller.
   */
  function syncCanvasTransform() {
    const mirrorStr = state.mirrorView ? ' scaleX(-1)' : '';
    runnerContainer.style.transform =
      `rotate(${state.rotation}deg) scale(${state.scale})${mirrorStr}`.trim();
  }

  /**
   * Renk filtre katmanini gunceller.
   */
  function syncViewportFilters() {
    document.body.style.filter =
      `hue-rotate(${state.hue}deg) brightness(${state.brightness}%) ` +
      `contrast(${state.contrast}%) invert(${state.invert}%)`;
  }

  /**
   * Fizik ayarlarini fabrika degerlerine dondurur.
   */
  function resetPhysicsState() {
    state.customJumpVelocity = null;
    state.jumpBoostActive = false;
    state.speedLockPreset = null;
    state.lockedSpeed = null;
    state.infiniteJump = false;
    state.jetpack = false;
    state.lowGravity = false;
    state.hyperGravity = false;
    state.timeWarp = false;
    setEngineSpeed(CONFIG.defaultSpeed, false);
    if (origSetJumpVelocity) {
      origSetJumpVelocity(CONFIG.defaultJumpVelocity);
    }
    if (tRex.config) {
      tRex.config.GRAVITY = CONFIG.defaultGravity;
      tRex.config.DROP_VELOCITY = baseDropVelocity;
      tRex.config.MAX_JUMP_HEIGHT = baseMaxJumpHeight;
    }
    horizon.cloudSpeed = baseCloudSpeed;
    recomputeActiveCount();
  }

  /**
   * Gorsel ayarlarini fabrika degerlerine dondurur.
   */
  function resetVisualState() {
    state.eyeLaser = false;
    state.autoLaserDefense = false;
    state.defenseBeamActive = false;
    state.laserCooldownMs = 0;
    state.speedTrail = false;
    state.hitboxView = false;
    state.shockwaveAura = false;
    state.rgbCycle = false;
    state.discoMode = false;
    state.screenShake = false;
    state.customSkin = false;
    state.mirrorView = false;
    state.hue = 0;
    state.rotation = 0;
    state.scale = 1;
    state.brightness = 100;
    state.contrast = 100;
    state.invert = 0;
    state.trailNodes.length = 0;
    state.shockwaves.length = 0;
    canvas.style.opacity = baseCanvasOpacity;
    runnerContainer.style.transform = baseRunnerTransform;
    document.body.style.filter = baseBodyFilter;
    recomputeActiveCount();
    forceCleanCanvasFrame();
  }

  /**
   * Tum modlari ve oyun motoru yamalarini temizler.
   */
  function resetAllSystems() {
    state.godMode = false;
    state.restartPulse = false;
    state.pauseActive = false;
    state.scoreAddPulse = false;
    state.scoreMaxPulse = false;
    state.invertPulse = false;
    state.smartBot = false;
    state.botReflexPreset = null;
    state.botAggression = 1.0;
    state.obstacleMagnet = false;
    state.noCactus = false;
    state.noBirds = false;
    state.freezeActive = false;
    state.reverseActive = false;
    state.muted = false;
    state.autoScoreActive = false;
    state.autoScorePerSec = 0;
    state.isHoldingInput = false;

    resetPhysicsState();
    resetVisualState();

    if (origGameOver) {
      runner.gameOver = origGameOver;
    }
    if (origTRexDraw) {
      tRex.draw = origTRexDraw;
    }
    if (origSetJumpVelocity) {
      tRex.setJumpVelocity = origSetJumpVelocity;
    }
    if (origSoundFx) {
      runner.soundFx = origSoundFx;
    }
    recomputeActiveCount();
  }

  // --- OYUN MOTORU KANCALARI (Post-Update & Draw) ---

  if (origTRexDraw) {
    tRex.draw = function patchedTRexDraw(x, y) {
      if (state.customSkin && customSkinImage.complete && customSkinImage.naturalWidth > 0) {
        const ducking = Boolean(this.ducking);
        const w = ducking ? 55 : 44;
        const h = ducking ? 25 : 47;
        const drawX = toFinite(this.xPos, 0);
        const drawY = toFinite(this.yPos, 0) + (ducking ? 18 : 0);
        ctx.save();
        ctx.drawImage(customSkinImage, drawX, drawY, w, h);
        ctx.restore();
        return;
      }
      origTRexDraw(x, y);
    };
  }

  if (origSetJumpVelocity) {
    tRex.setJumpVelocity = function patchedJumpVelocity(vel) {
      state.customJumpVelocity = vel;
      origSetJumpVelocity(vel);
      tRex.jumpVelocity = -Math.abs(vel);
    };
  }

  /**
   * Akilli Otopilot v5.2:
   * 4'lu, 5'li, 6'li ve 7'li kaktus kumeleri dahil genis engellerin yatay gecis suresini
   * ve kinematik ucus yorungesini hesaplar; takilmalari onler.
   */
  function runSmartAutopilot() {
    const obstacles = Array.isArray(horizon.obstacles) ? horizon.obstacles : [];
    if (obstacles.length === 0) {
      if (tRex.ducking && !tRex.jumping) {
        tRex.setDuck(false);
      }
      return;
    }

    const speed = Math.max(1.5, toFinite(runner.currentSpeed, CONFIG.defaultSpeed));
    const dinoX = toFinite(tRex.xPos, 25);
    const dinoWidth = toFinite(tRex.config?.WIDTH, 44);
    const gravity = Math.max(0.08, toFinite(tRex.config?.GRAVITY, CONFIG.defaultGravity));

    let primary = null;
    let secondary = null;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      const obsRight = toFinite(obs.xPos, 0) + toFinite(obs.width, 20);
      if (obsRight >= dinoX - 6) {
        if (!primary) {
          primary = obs;
        } else {
          secondary = obs;
          break;
        }
      }
    }

    if (!primary) {
      if (tRex.ducking && !tRex.jumping) {
        tRex.setDuck(false);
      }
      return;
    }

    const obsX = toFinite(primary.xPos, 0);
    const obsY = toFinite(primary.yPos, 90);
    const obsW = Math.max(12, toFinite(primary.width, 20));
    const obsH = Math.max(15, toFinite(primary.height, 30));
    const distToFront = obsX - (dinoX + dinoWidth);
    const obsBack = obsX + obsW;

    // Yuksekte ucan kuslar (alttan egilerek gecis)
    const isHighBird = obsY < 72 && obsY + obsH < 96;

    // 4'lu, 5'li, 6'li ve 7'li kaktus kumeleri icin genislik ve gecis suresi hesabi
    const isWideCluster = obsW >= 68;
    const crossingFrames = obsW / speed;
    const clusterReachBonus = isWideCluster ? Math.min(46, obsW * 0.32) : obsW * 0.25;
    const jumpTriggerDist = Math.max(
      26,
      (speed * 13.8 + clusterReachBonus) / state.botAggression
    );

    // Havadayken: genis kaktus kumesinin uzerinden tamamen gecmeden erken inmeyi engelle,
    // ancak kume gecildikten sonra arka engel yakinsa hizli inis (fast-fall) yap
    if (tRex.jumping) {
      if (isWideCluster && dinoX + dinoWidth < obsBack - 8 && toFinite(tRex.jumpVelocity, 0) > 1.5) {
        if (tRex.ducking) {
          tRex.setDuck(false);
        }
        return;
      }
      if (secondary && dinoX > obsBack - 4) {
        const gapToNext = toFinite(secondary.xPos, 0) - obsBack;
        if (gapToNext < speed * 24) {
          tRex.setDuck(true);
          return;
        }
      }
    }

    if (distToFront <= jumpTriggerDist && obsBack > dinoX - 2) {
      if (isHighBird) {
        tRex.setDuck(true);
      } else {
        if (tRex.ducking) {
          tRex.setDuck(false);
        }
        if (!tRex.jumping && typeof tRex.startJump === 'function') {
          tRex.startJump(speed);

          // Genis kaktus kumeleri (4'lu-7'li+) icin gereken dikey ucus hizini hesapla
          const requiredJumpVel = Math.min(
            18.5,
            Math.max(10.2, (gravity * (crossingFrames + 14)) * 0.52)
          );

          if (state.customJumpVelocity !== null) {
            tRex.jumpVelocity = -Math.max(Math.abs(state.customJumpVelocity), requiredJumpVel);
          } else {
            tRex.jumpVelocity = -requiredJumpVel;
          }
        }
      }
    } else if (tRex.ducking && !tRex.jumping) {
      tRex.setDuck(false);
    }
  }

  /**
   * Oyun karesi tamamlandiktan hemen sonra cizilen efekt katmani.
   * @param {number} dtMs
   */
  function renderPostFrameEffects(dtMs) {
    const dinoX = toFinite(tRex.xPos, 0);
    const dinoY = toFinite(tRex.yPos, 0);
    const isDucking = Boolean(tRex.ducking);
    const dinoW = isDucking ? 55 : toFinite(tRex.config?.WIDTH, 44);
    const dinoH = isDucking ? 25 : toFinite(tRex.config?.HEIGHT, 47);
    const drawY = dinoY + (isDucking && toFinite(tRex.config?.HEIGHT, 47) === 47 ? 18 : 0);
    const speed = Math.max(0.5, toFinite(runner.currentSpeed, CONFIG.defaultSpeed));
    const canvasW = Math.max(150, toFinite(canvas.width, 600));
    const stepFactor = dtMs / 16.67;

    if (state.shockwaveAura) {
      if (state.frameTick % 18 === 0) {
        state.shockwaves.push({
          x: dinoX + dinoW * 0.5,
          y: drawY + dinoH * 0.5,
          r: 8,
          alpha: 0.85,
        });
      }
      ctx.save();
      for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = state.shockwaves[i];
        sw.r += 4.2 * stepFactor;
        sw.alpha -= 0.035 * stepFactor;
        if (sw.alpha <= 0) {
          state.shockwaves.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(56, 189, 248, ${sw.alpha.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (state.speedTrail) {
      state.trailNodes.push({
        x: dinoX + 4,
        y: drawY + dinoH * 0.25,
        w: 14,
        h: dinoH * 0.5,
        hue: (state.frameTick * 10) % 360,
      });
      while (state.trailNodes.length > CONFIG.trailMaxNodes) {
        state.trailNodes.shift();
      }

      ctx.save();
      for (let i = 0; i < state.trailNodes.length; i += 1) {
        const node = state.trailNodes[i];
        node.x -= speed * stepFactor;
        const ratio = (i + 1) / state.trailNodes.length;
        ctx.globalAlpha = ratio * 0.65;
        ctx.fillStyle = `hsl(${node.hue}, 95%, 58%)`;
        ctx.fillRect(node.x, node.y + (1 - ratio) * 6, node.w, node.h * ratio);
      }
      ctx.restore();
    }

    if (!state.autoLaserDefense) {
      state.defenseBeamActive = false;
      state.laserCooldownMs = 0;
    }

    const shouldDrawLaser = state.eyeLaser || (state.autoLaserDefense && state.defenseBeamActive);
    if (shouldDrawLaser) {
      const eyeX = dinoX + CONFIG.laserEyeOffsetX;
      const eyeY = drawY + (isDucking ? 10 : CONFIG.laserEyeOffsetY);
      let beamEndX = canvasW;

      if (state.autoLaserDefense && state.defenseBeamActive && Array.isArray(horizon.obstacles)) {
        const targetObs = horizon.obstacles[0];
        if (targetObs) {
          beamEndX = Math.min(
            canvasW,
            toFinite(targetObs.xPos, canvasW) + toFinite(targetObs.width, 10) * 0.5
          );
        }
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(beamEndX, eyeY);
      ctx.stroke();

      ctx.strokeStyle = '#ff1e56';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(beamEndX, eyeY);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (state.hitboxView) {
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dinoX, drawY, dinoW, dinoH);

      const obsList = Array.isArray(horizon.obstacles) ? horizon.obstacles : [];
      ctx.strokeStyle = '#f43f5e';
      for (let i = 0; i < obsList.length; i += 1) {
        const obs = obsList[i];
        ctx.strokeRect(
          toFinite(obs.xPos, 0),
          toFinite(obs.yPos, 0),
          toFinite(obs.width, 0),
          toFinite(obs.height, 0)
        );
      }
      ctx.restore();
    }
  }

  /**
   * Ana kare guncelleme adimi.
   */
  function processFrameStep() {
    const now = performance.now();
    const dtMs = Math.min(100, Math.max(1, now - lastTimestamp));
    lastTimestamp = now;
    lastDeltaMs = dtMs;
    state.frameTick += 1;
    state.pauseActive = !runner.activated;

    if (state.lockedSpeed !== null && toFinite(runner.currentSpeed, 0) !== state.lockedSpeed) {
      runner.currentSpeed = state.lockedSpeed;
    }

    if (state.timeWarp && !runner.crashed) {
      runner.currentSpeed = Math.max(2.5, toFinite(runner.currentSpeed, CONFIG.defaultSpeed) * 0.45);
    }

    if (state.smartBot && !runner.crashed) {
      runSmartAutopilot();
    }

    if (state.autoLaserDefense && !runner.crashed && Array.isArray(horizon.obstacles)) {
      const eyeX = toFinite(tRex.xPos, 0) + CONFIG.laserEyeOffsetX;
      const targetObs = horizon.obstacles[0];
      const targetX = targetObs ? toFinite(targetObs.xPos, Infinity) : Infinity;

      if (targetObs && targetX > eyeX && targetX <= eyeX + CONFIG.laserDefenseRangePx) {
        state.defenseBeamActive = true;
        state.laserCooldownMs += dtMs;
        if (state.laserCooldownMs >= CONFIG.laserDestroyIntervalMs) {
          state.laserCooldownMs = 0;
          horizon.obstacles.shift();
          updateScorePoints(25, 'add');
        }
      } else {
        state.defenseBeamActive = false;
        state.laserCooldownMs = 0;
      }
    } else {
      state.defenseBeamActive = false;
      state.laserCooldownMs = 0;
    }

    if (state.obstacleMagnet) {
      horizon.obstacles = [];
    } else if (Array.isArray(horizon.obstacles) && horizon.obstacles.length > 0) {
      const spd = toFinite(runner.currentSpeed, CONFIG.defaultSpeed);
      const flowOffset = state.freezeActive
        ? -spd
        : state.reverseActive
          ? -spd * 2
          : 0;

      if (state.noCactus || state.noBirds || flowOffset !== 0) {
        const filtered = [];
        for (let i = 0; i < horizon.obstacles.length; i += 1) {
          const obs = horizon.obstacles[i];
          const typeName = String(obs?.typeConfig?.type || '');
          if (state.noCactus && typeName.includes('CACTUS')) {
            continue;
          }
          if (state.noBirds && typeName === 'PTERODACTYL') {
            continue;
          }
          if (flowOffset !== 0) {
            obs.speedOffset = flowOffset;
          }
          filtered.push(obs);
        }
        horizon.obstacles = filtered;
      }
    }

    if (state.jetpack && state.isHoldingInput && !runner.crashed) {
      tRex.jumping = true;
      tRex.jumpVelocity = Math.max(
        -6.2,
        toFinite(tRex.jumpVelocity, 0) - 2.3 * (dtMs / 16.67)
      );
    }

    if (state.autoScoreActive && state.autoScorePerSec > 0 && !runner.crashed) {
      scoreAccumulator += dtMs;
      if (scoreAccumulator >= 1000) {
        const secs = Math.floor(scoreAccumulator / 1000);
        scoreAccumulator %= 1000;
        updateScorePoints(state.autoScorePerSec * secs, 'add');
      }
    }

    if (state.discoMode) {
      discoAccumulator += dtMs;
      if (discoAccumulator >= CONFIG.discoIntervalMs) {
        discoAccumulator %= CONFIG.discoIntervalMs;
        if (typeof runner.invert === 'function') {
          runner.invert();
        }
      }
    }

    if (state.rgbCycle) {
      state.hue = (state.hue + 4) % 360;
      syncViewportFilters();
    }

    if (state.screenShake && !runner.crashed) {
      const sx = (Math.random() * 2 - 1) * 4;
      const sy = (Math.random() * 2 - 1) * 4;
      runnerContainer.style.transform =
        `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) rotate(${state.rotation}deg) scale(${state.scale})` +
        (state.mirrorView ? ' scaleX(-1)' : '');
    }

    hudAccumulator += dtMs;
    if (hudAccumulator >= CONFIG.hudRefreshMs) {
      hudAccumulator = 0;
      refreshHudTelemetry();
    }
  }

  let insideHook = false;
  if (origRunnerUpdate) {
    runner.update = function hookedRunnerUpdate() {
      if (insideHook) {
        origRunnerUpdate();
        return;
      }
      insideHook = true;
      try {
        origRunnerUpdate();
        processFrameStep();
        renderPostFrameEffects(lastDeltaMs);
      } finally {
        insideHook = false;
      }
    };
  }

  // --- MOD KATALOGU (Sifirlama Disinda Tum Ozellikler Ac / Kapali) ---
  /** @type {ModEntry[]} */
  const MODS = [
    // SISTEM
    {
      category: 'Sistem',
      title: '🛡️ Ölümsüzlük Kalkanı',
      subtitle: 'Engel çarpmalarında oyunu bitirmez',
      badge: 'KORUMA',
      isResetAction: false,
      isActiveFn: () => state.godMode,
      action: () => {
        state.godMode = !state.godMode;
        if (origGameOver) {
          runner.gameOver = state.godMode ? () => {} : origGameOver;
        }
      },
    },
    {
      category: 'Sistem',
      title: '🔄 Anında Yeniden Başlat',
      subtitle: 'Koşuyu baştan başlatır veya kapatır',
      badge: 'AKSIYON',
      isResetAction: false,
      isActiveFn: () => state.restartPulse,
      action: () => {
        state.restartPulse = !state.restartPulse;
        if (typeof runner.restart === 'function') {
          runner.restart();
        }
      },
    },
    {
      category: 'Sistem',
      title: '⏸️ Motoru Duraklat / Sürdür',
      subtitle: 'Oyun döngüsünü durdurur veya başlatır',
      badge: 'KONTROL',
      isResetAction: false,
      isActiveFn: () => state.pauseActive,
      action: () => {
        if (runner.activated) {
          runner.stop();
          state.pauseActive = true;
        } else {
          runner.play();
          state.pauseActive = false;
        }
      },
    },
    {
      category: 'Sistem',
      title: '🔇 Sessiz Mod',
      subtitle: 'Oyun seslerini hatasız açar veya kapatır',
      badge: 'SES',
      isResetAction: false,
      isActiveFn: () => state.muted,
      action: () => {
        state.muted = !state.muted;
        runner.soundFx = state.muted ? silentSoundProxy : origSoundFx;
      },
    },
    {
      category: 'Sistem',
      title: '➕ Skor +10.000 Ekle',
      subtitle: 'Skora +10.000 ekler veya sıfırlar',
      badge: 'SKOR',
      isResetAction: false,
      isActiveFn: () => state.scoreAddPulse,
      action: () => {
        state.scoreAddPulse = !state.scoreAddPulse;
        updateScorePoints(state.scoreAddPulse ? 10000 : -10000, 'add');
      },
    },
    {
      category: 'Sistem',
      title: '🏆 Skoru 99.999 Sabitle',
      subtitle: 'Skoru 99.999 yapar veya sıfırlar',
      badge: 'SKOR',
      isResetAction: false,
      isActiveFn: () => state.scoreMaxPulse,
      action: () => {
        state.scoreMaxPulse = !state.scoreMaxPulse;
        updateScorePoints(state.scoreMaxPulse ? 99999 : 0, 'set');
      },
    },
    {
      category: 'Sistem',
      title: '⏱️ Oto-Skor (+2.500/sn)',
      subtitle: 'Saniye başına otomatik puan üretir',
      badge: 'OTO',
      isResetAction: false,
      isActiveFn: () => state.autoScoreActive,
      action: () => {
        state.autoScoreActive = !state.autoScoreActive;
        state.autoScorePerSec = state.autoScoreActive ? 2500 : 0;
        scoreAccumulator = 0;
        showToast(state.autoScoreActive ? '⏱️ Oto-Skor açıldı.' : '⏱️ Oto-Skor kapatıldı.');
      },
    },
    {
      category: 'Sistem',
      title: '🧹 Tüm Sistemleri Sıfırla',
      subtitle: 'Tüm modları kapatır ve orijinal motora döner',
      badge: 'SIFIRLA',
      isResetAction: true,
      isActiveFn: () => false,
      action: () => {
        resetAllSystems();
        renderModList();
        showToast('🧹 Tüm modlar fabrika ayarlarına döndürüldü.');
      },
    },

    // OTOPILOT
    {
      category: 'Otopilot',
      title: '🧠 Akıllı Otopilot v5.2',
      subtitle: '4-7+ kaktüs kümeleri ve kinematik uçuş motoru',
      badge: 'YAPAY ZEKA',
      isResetAction: false,
      isActiveFn: () => state.smartBot,
      action: () => {
        state.smartBot = !state.smartBot;
        if (!state.smartBot) {
          state.botReflexPreset = null;
          state.botAggression = 1.0;
        }
      },
    },
    {
      category: 'Otopilot',
      title: '🔫 Yok Edici Lazer Savunması',
      subtitle: 'Menzildeki engelleri ışınla imha eder',
      badge: 'LAZER',
      isResetAction: false,
      isActiveFn: () => state.autoLaserDefense,
      action: () => {
        state.autoLaserDefense = !state.autoLaserDefense;
        syncLaserState();
      },
    },
    {
      category: 'Otopilot',
      title: '🎯 Refleks: Hassas (0.85x)',
      subtitle: 'Erken tepki güvenlik payını açar veya kapatır',
      badge: 'AYAR',
      isResetAction: false,
      isActiveFn: () => state.botReflexPreset === 0.85,
      action: () => toggleBotReflexPreset(0.85, 'Hassas Refleks (0.85x)'),
    },
    {
      category: 'Otopilot',
      title: '⚖️ Refleks: Dengeli (1.0x)',
      subtitle: 'Standart kinematik refleksi açar veya kapatır',
      badge: 'AYAR',
      isResetAction: false,
      isActiveFn: () => state.botReflexPreset === 1.0,
      action: () => toggleBotReflexPreset(1.0, 'Dengeli Refleks (1.0x)'),
    },
    {
      category: 'Otopilot',
      title: '🚀 Refleks: Agresif (1.35x)',
      subtitle: 'Yüksek hız refleks modunu açar veya kapatır',
      badge: 'AYAR',
      isResetAction: false,
      isActiveFn: () => state.botReflexPreset === 1.35,
      action: () => toggleBotReflexPreset(1.35, 'Agresif Refleks (1.35x)'),
    },

    // FIZIK
    {
      category: 'Fizik',
      title: '🦘 Sınırsız Hava Zıplaması',
      subtitle: 'Havadayken tekrar sıçramayı açar veya kapatır',
      badge: 'HAREKET',
      isResetAction: false,
      isActiveFn: () => state.infiniteJump,
      action: () => {
        state.infiniteJump = !state.infiniteJump;
      },
    },
    {
      category: 'Fizik',
      title: '🔥 Jetpack İtici (Basılı Tut)',
      subtitle: 'Tuş veya dokunuşta yükselmeyi açar/kapatır',
      badge: 'UÇUŞ',
      isResetAction: false,
      isActiveFn: () => state.jetpack,
      action: () => {
        state.jetpack = !state.jetpack;
      },
    },
    {
      category: 'Fizik',
      title: '🌙 Ay Yerçekimi (0.22)',
      subtitle: 'Süzülerek zıplama fiziğini açar veya kapatır',
      badge: 'YERÇEKİMİ',
      isResetAction: false,
      isActiveFn: () => state.lowGravity,
      action: () => {
        state.lowGravity = !state.lowGravity;
        if (state.lowGravity) {
          state.hyperGravity = false;
          if (tRex.config) {
            tRex.config.GRAVITY = 0.22;
          }
        } else if (tRex.config) {
          tRex.config.GRAVITY = CONFIG.defaultGravity;
        }
      },
    },
    {
      category: 'Fizik',
      title: '🪨 Ağır Yerçekimi (1.35)',
      subtitle: 'Hızlı iniş fiziğini açar veya kapatır',
      badge: 'YERÇEKİMİ',
      isResetAction: false,
      isActiveFn: () => state.hyperGravity,
      action: () => {
        state.hyperGravity = !state.hyperGravity;
        if (state.hyperGravity) {
          state.lowGravity = false;
          if (tRex.config) {
            tRex.config.GRAVITY = 1.35;
          }
        } else if (tRex.config) {
          tRex.config.GRAVITY = CONFIG.defaultGravity;
        }
      },
    },
    {
      category: 'Fizik',
      title: '🐢 Zaman Bükümü (Slow-Mo)',
      subtitle: 'Oyun hızını yavaşlatmayı açar veya kapatır',
      badge: 'ZAMAN',
      isResetAction: false,
      isActiveFn: () => state.timeWarp,
      action: () => {
        state.timeWarp = !state.timeWarp;
        if (state.timeWarp) {
          state.speedLockPreset = null;
          state.lockedSpeed = null;
        } else if (state.lockedSpeed === null) {
          setEngineSpeed(CONFIG.defaultSpeed, false);
        }
      },
    },
    {
      category: 'Fizik',
      title: '⚡ Hız Kilidi: 15x Turbo',
      subtitle: 'Sabit 15x hız kilidini açar veya kapatır',
      badge: 'HIZ',
      isResetAction: false,
      isActiveFn: () => state.speedLockPreset === 15,
      action: () => toggleSpeedLockPreset(15, '15x Turbo Hız Kilidi'),
    },
    {
      category: 'Fizik',
      title: '🌪️ Hız Kilidi: 35x Hiper',
      subtitle: 'Sabit 35x hız kilidini açar veya kapatır',
      badge: 'HIZ',
      isResetAction: false,
      isActiveFn: () => state.speedLockPreset === 35,
      action: () => toggleSpeedLockPreset(35, '35x Hiper Hız Kilidi'),
    },
    {
      category: 'Fizik',
      title: '⬆️ Yüksek Sıçrama (15)',
      subtitle: 'Zıplama gücünü 15 yapmayı açar veya kapatır',
      badge: 'SIÇRAMA',
      isResetAction: false,
      isActiveFn: () => state.jumpBoostActive,
      action: () => toggleJumpBoost(),
    },
    {
      category: 'Fizik',
      title: '🔄 Fiziği Sıfırla',
      subtitle: 'Tüm fizik ayarlarını normale döndürür',
      badge: 'SIFIRLA',
      isResetAction: true,
      isActiveFn: () => false,
      action: () => {
        resetPhysicsState();
        renderModList();
        showToast('🔄 Fizik parametreleri sıfırlandı.');
      },
    },

    // DUNYA
    {
      category: 'Dunya',
      title: '🧲 Engel Yok Edici Alan',
      subtitle: 'Tüm engelleri temizlemeyi açar veya kapatır',
      badge: 'TEMİZLİK',
      isResetAction: false,
      isActiveFn: () => state.obstacleMagnet,
      action: () => {
        state.obstacleMagnet = !state.obstacleMagnet;
        if (state.obstacleMagnet) {
          state.noCactus = false;
          state.noBirds = false;
        }
      },
    },
    {
      category: 'Dunya',
      title: '🌵 Kaktüsleri Kaldır',
      subtitle: 'Kaktüs filtresini açar veya kapatır',
      badge: 'FİLTRE',
      isResetAction: false,
      isActiveFn: () => state.noCactus,
      action: () => {
        state.noCactus = !state.noCactus;
        if (state.noCactus) {
          state.obstacleMagnet = false;
        }
      },
    },
    {
      category: 'Dunya',
      title: '🦅 Kuşları Kaldır',
      subtitle: 'Kuş filtresini açar veya kapatır',
      badge: 'FİLTRE',
      isResetAction: false,
      isActiveFn: () => state.noBirds,
      action: () => {
        state.noBirds = !state.noBirds;
        if (state.noBirds) {
          state.obstacleMagnet = false;
        }
      },
    },
    {
      category: 'Dunya',
      title: '❄️ Engelleri Dondur',
      subtitle: 'Engel hareketini sabitlemeyi açar/kapatır',
      badge: 'AKIŞ',
      isResetAction: false,
      isActiveFn: () => state.freezeActive,
      action: () => {
        state.freezeActive = !state.freezeActive;
        if (state.freezeActive) {
          state.reverseActive = false;
        } else if (Array.isArray(horizon.obstacles)) {
          for (let i = 0; i < horizon.obstacles.length; i += 1) {
            horizon.obstacles[i].speedOffset = 0;
          }
        }
      },
    },
    {
      category: 'Dunya',
      title: '⏪ Engelleri Geri Yürüt',
      subtitle: 'Ters yön engel akışını açar veya kapatır',
      badge: 'AKIŞ',
      isResetAction: false,
      isActiveFn: () => state.reverseActive,
      action: () => {
        state.reverseActive = !state.reverseActive;
        if (state.reverseActive) {
          state.freezeActive = false;
        } else if (Array.isArray(horizon.obstacles)) {
          for (let i = 0; i < horizon.obstacles.length; i += 1) {
            horizon.obstacles[i].speedOffset = 0;
          }
        }
      },
    },
    {
      category: 'Dunya',
      title: '🌓 Gece / Gündüz Modu',
      subtitle: 'Atmosfer ters çevirmeyi açar veya kapatır',
      badge: 'ATMOSFER',
      isResetAction: false,
      isActiveFn: () => state.invertPulse,
      action: () => {
        state.invertPulse = !state.invertPulse;
        if (typeof runner.invert === 'function') {
          runner.invert();
        }
      },
    },

    // GORSEL
    {
      category: 'Gorsel',
      title: '🔴 Göz Lazeri',
      subtitle: 'Karakter gözünden lazer ışını çizer',
      badge: 'EFEKT',
      isResetAction: false,
      isActiveFn: () => state.eyeLaser,
      action: () => {
        state.eyeLaser = !state.eyeLaser;
        syncLaserState();
      },
    },
    {
      category: 'Gorsel',
      title: '🌈 Arkadan Hız Bırakıcı',
      subtitle: 'Neon hız izi efektini açar veya kapatır',
      badge: 'EFEKT',
      isResetAction: false,
      isActiveFn: () => state.speedTrail,
      action: () => {
        state.speedTrail = !state.speedTrail;
        if (!state.speedTrail) {
          state.trailNodes.length = 0;
          forceCleanCanvasFrame();
        }
      },
    },
    {
      category: 'Gorsel',
      title: '📐 Hitbox Sınır Göstergesi',
      subtitle: 'Çarpışma kutularını açar veya kapatır',
      badge: 'TEKNİK',
      isResetAction: false,
      isActiveFn: () => state.hitboxView,
      action: () => {
        state.hitboxView = !state.hitboxView;
        if (!state.hitboxView) {
          forceCleanCanvasFrame();
        }
      },
    },
    {
      category: 'Gorsel',
      title: '💫 Sismik Enerji Halkaları',
      subtitle: 'Enerji dalgası halkalarını açar/kapatır',
      badge: 'EFEKT',
      isResetAction: false,
      isActiveFn: () => state.shockwaveAura,
      action: () => {
        state.shockwaveAura = !state.shockwaveAura;
        if (!state.shockwaveAura) {
          state.shockwaves.length = 0;
          forceCleanCanvasFrame();
        }
      },
    },
    {
      category: 'Gorsel',
      title: '🎨 RGB Spektrum Döngüsü',
      subtitle: 'Akıcı renk döngüsünü açar veya kapatır',
      badge: 'RENK',
      isResetAction: false,
      isActiveFn: () => state.rgbCycle,
      action: () => {
        state.rgbCycle = !state.rgbCycle;
        if (!state.rgbCycle) {
          state.hue = 0;
          syncViewportFilters();
        }
      },
    },
    {
      category: 'Gorsel',
      title: '🪩 Disko Gece/Gündüz Flaşi',
      subtitle: 'Ritmik tema flaşını açar veya kapatır',
      badge: 'RENK',
      isResetAction: false,
      isActiveFn: () => state.discoMode,
      action: () => {
        state.discoMode = !state.discoMode;
        discoAccumulator = 0;
      },
    },
    {
      category: 'Gorsel',
      title: '📳 Kamera Sarsıntısı',
      subtitle: 'Mikro sarsıntı efektini açar veya kapatır',
      badge: 'KAMERA',
      isResetAction: false,
      isActiveFn: () => state.screenShake,
      action: () => {
        state.screenShake = !state.screenShake;
        if (!state.screenShake) {
          syncCanvasTransform();
        }
      },
    },
    {
      category: 'Gorsel',
      title: '🪞 Yatay Ayna Görünümü',
      subtitle: 'Sahneyi yatay eksende çevirir veya kapatır',
      badge: 'KAMERA',
      isResetAction: false,
      isActiveFn: () => state.mirrorView,
      action: () => {
        state.mirrorView = !state.mirrorView;
        syncCanvasTransform();
      },
    },
    {
      category: 'Gorsel',
      title: '🖼️ Galeriden Karakter Kaplaması',
      subtitle: 'Cihazdan görsel seçerek açar veya kapatır',
      badge: 'KAPLAMA',
      isResetAction: false,
      isActiveFn: () => state.customSkin,
      action: () => {
        if (state.customSkin) {
          state.customSkin = false;
          forceCleanCanvasFrame();
          return;
        }
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.accept = 'image/*';
        picker.addEventListener('change', () => {
          const file = picker.files?.[0];
          if (!file) {
            return;
          }
          const reader = new FileReader();
          reader.onload = (ev) => {
            const safe = validateSafeImageUrl(
              typeof ev.target?.result === 'string' ? ev.target.result : ''
            );
            if (!safe) {
              showToast('⚠️ Geçersiz görsel dosyası.');
              return;
            }
            customSkinImage.src = safe;
            state.customSkin = true;
            recomputeActiveCount();
            renderModList();
          };
          reader.readAsDataURL(file);
        });
        picker.click();
      },
    },
    {
      category: 'Gorsel',
      title: '🌐 HTTPS URL ile Kaplama Yükle',
      subtitle: 'Güvenli HTTPS görselini açar veya kapatır',
      badge: 'KAPLAMA',
      isResetAction: false,
      isActiveFn: () => state.customSkin,
      action: () => {
        if (state.customSkin) {
          state.customSkin = false;
          forceCleanCanvasFrame();
          return;
        }
        openInlineInput('HTTPS Görsel Adresi', 'https://...', (url) => {
          const safe = validateSafeImageUrl(url);
          if (!safe) {
            showToast('⚠️ Yalnızca geçerli HTTPS adresleri kabul edilir.');
            return;
          }
          customSkinImage.src = safe;
          state.customSkin = true;
          recomputeActiveCount();
          renderModList();
        });
      },
    },
    {
      category: 'Gorsel',
      title: '✨ Görsel Efektleri Sıfırla',
      subtitle: 'Tüm görsel ve kamera ayarlarını sıfırlar',
      badge: 'SIFIRLA',
      isResetAction: true,
      isActiveFn: () => false,
      action: () => {
        resetVisualState();
        renderModList();
        showToast('✨ Görsel katmanlar sıfırlandı.');
      },
    },
  ];

  // --- MODERN CAM ARAYUZ VE TARAYICI KAYDIRMA KORUMASI ---

  document.documentElement.style.overscrollBehaviorY = 'contain';
  document.body.style.overscrollBehaviorY = 'contain';

  const styleEl = document.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.textContent = `
    #${MENU_ID}, #${MENU_ID} * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }
    #${MENU_ID} {
      position: fixed;
      bottom: 14px;
      right: 14px;
      z-index: 2147483647;
      width: 320px;
      max-width: calc(100vw - 24px);
      background: rgba(10, 15, 28, 0.90);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid rgba(56, 189, 248, 0.36);
      border-radius: 18px;
      box-shadow: 0 24px 54px rgba(0, 0, 0, 0.74), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      user-select: none;
      overscroll-behavior: contain;
      touch-action: none;
      overflow: hidden;
      transition: width 0.2s ease, border-color 0.2s ease;
    }
    #${MENU_ID} .jx-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 11px 14px;
      background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 41, 59, 0.78));
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      cursor: move;
    }
    #${MENU_ID} .jx-brand {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    #${MENU_ID} .jx-title {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.05em;
      color: #38bdf8;
    }
    #${MENU_ID} .jx-sub {
      font-size: 10px;
      color: #94a3b8;
      font-weight: 500;
    }
    #${MENU_ID} .jx-head-actions {
      display: flex;
      gap: 6px;
    }
    #${MENU_ID} .jx-icon-btn {
      width: 26px;
      height: 26px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.22);
      background: rgba(30, 41, 59, 0.85);
      color: #e2e8f0;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #${MENU_ID} .jx-icon-btn.danger:hover {
      background: rgba(244, 63, 94, 0.25);
      border-color: #f43f5e;
      color: #fda4af;
    }
    #${MENU_ID} .jx-body {
      padding: 10px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #${MENU_ID} .jx-telemetry {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.15);
      border-radius: 11px;
      padding: 7px 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    #${MENU_ID} .jx-stat {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    #${MENU_ID} .jx-stat-lbl {
      font-size: 9px;
      color: #64748b;
      letter-spacing: 0.05em;
    }
    #${MENU_ID} .jx-stat-val {
      font-size: 12px;
      font-weight: 700;
      color: #f1f5f9;
    }
    #${MENU_ID} .jx-search {
      width: 100%;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.2);
      background: rgba(15, 23, 42, 0.92);
      color: #f8fafc;
      font-size: 12px;
      outline: none;
    }
    #${MENU_ID} .jx-search:focus {
      border-color: #38bdf8;
    }
    #${MENU_ID} .jx-tabs {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
    }
    #${MENU_ID} .jx-tab {
      padding: 6px 2px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: rgba(30, 41, 59, 0.68);
      color: #94a3b8;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    #${MENU_ID} .jx-tab.active {
      background: linear-gradient(135deg, #38bdf8, #818cf8);
      color: #020617;
    }
    #${MENU_ID} .jx-list {
      max-height: 250px;
      overflow-y: auto;
      overscroll-behavior: contain;
      touch-action: pan-y;
      -webkit-overflow-scrolling: touch;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-right: 2px;
    }
    #${MENU_ID} .jx-list::-webkit-scrollbar {
      width: 4px;
    }
    #${MENU_ID} .jx-list::-webkit-scrollbar-thumb {
      background: rgba(148, 163, 184, 0.3);
      border-radius: 4px;
    }
    #${MENU_ID} .jx-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      padding: 9px 11px;
      border-radius: 11px;
      border: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(23, 31, 48, 0.84);
      color: #f1f5f9;
      text-align: left;
      cursor: pointer;
      transition: transform 0.1s ease, border-color 0.15s ease, background 0.15s ease;
    }
    #${MENU_ID} .jx-card:active {
      transform: scale(0.985);
    }
    #${MENU_ID} .jx-card.is-on {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.6);
    }
    #${MENU_ID} .jx-card.is-reset {
      border-color: rgba(244, 63, 94, 0.35);
      background: rgba(30, 20, 32, 0.78);
    }
    #${MENU_ID} .jx-card-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    #${MENU_ID} .jx-card-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #f8fafc;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${MENU_ID} .jx-card-sub {
      font-size: 10px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${MENU_ID} .jx-pill {
      flex-shrink: 0;
      padding: 3px 7px;
      border-radius: 6px;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      background: rgba(51, 65, 85, 0.85);
      color: #cbd5e1;
    }
    #${MENU_ID} .jx-card.is-on .jx-pill {
      background: #10b981;
      color: #022c22;
    }
    #${MENU_ID} .jx-card.is-reset .jx-pill {
      background: rgba(244, 63, 94, 0.22);
      color: #fda4af;
    }
    #${MENU_ID} .jx-toast {
      display: none;
      padding: 7px 10px;
      border-radius: 9px;
      background: rgba(56, 189, 248, 0.14);
      border: 1px solid rgba(56, 189, 248, 0.4);
      color: #bae6fd;
      font-size: 11px;
      font-weight: 600;
    }
    #${MENU_ID} .jx-inline-box {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid rgba(56, 189, 248, 0.35);
    }
  `;
  document.head.appendChild(styleEl);

  const panel = document.createElement('div');
  panel.id = MENU_ID;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Javex - Mod Menu Xd');

  const header = document.createElement('div');
  header.className = 'jx-header';

  const brandBox = document.createElement('div');
  brandBox.className = 'jx-brand';
  const titleEl = document.createElement('span');
  titleEl.className = 'jx-title';
  titleEl.textContent = `Javex • Mod Menu`;
  const subEl = document.createElement('span');
  subEl.className = 'jx-sub';
  subEl.textContent = '';
  brandBox.append(titleEl, subEl);

  const headActions = document.createElement('div');
  headActions.className = 'jx-head-actions';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.className = 'jx-icon-btn';
  minBtn.textContent = '−';
  minBtn.setAttribute('aria-label', 'Küçült');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'jx-icon-btn danger';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Kapat');

  headActions.append(minBtn, closeBtn);
  header.append(brandBox, headActions);
  panel.appendChild(header);

  const body = document.createElement('div');
  body.className = 'jx-body';
  panel.appendChild(body);

  const telemetry = document.createElement('div');
  telemetry.className = 'jx-telemetry';

  function createStatBlock(label) {
    const wrap = document.createElement('div');
    wrap.className = 'jx-stat';
    const l = document.createElement('span');
    l.className = 'jx-stat-lbl';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'jx-stat-val';
    v.textContent = '0';
    wrap.append(l, v);
    return { wrap, valEl: v };
  }

  const statScore = createStatBlock('SKOR');
  const statSpeed = createStatBlock('HIZ');
  const statActive = createStatBlock('AKTİF');
  telemetry.append(statScore.wrap, statSpeed.wrap, statActive.wrap);
  body.appendChild(telemetry);

  const toastEl = document.createElement('div');
  toastEl.className = 'jx-toast';
  body.appendChild(toastEl);

  const inlineBox = document.createElement('div');
  inlineBox.className = 'jx-inline-box';
  const inlineTitle = document.createElement('span');
  inlineTitle.style.cssText = 'font-size:11px;font-weight:700;color:#cbd5e1;';
  const inlineInput = document.createElement('input');
  inlineInput.type = 'text';
  inlineInput.className = 'jx-search';
  const inlineBtns = document.createElement('div');
  inlineBtns.style.cssText = 'display:flex;justify-content:flex-end;gap:6px;';
  const inlineCancel = document.createElement('button');
  inlineCancel.type = 'button';
  inlineCancel.textContent = 'İptal';
  inlineCancel.style.cssText =
    'padding:5px 10px;border-radius:7px;border:none;background:#334155;color:#f1f5f9;font-size:11px;font-weight:600;cursor:pointer;';
  const inlineOk = document.createElement('button');
  inlineOk.type = 'button';
  inlineOk.textContent = 'Uygula';
  inlineOk.style.cssText =
    'padding:5px 10px;border-radius:7px;border:none;background:#38bdf8;color:#020617;font-size:11px;font-weight:700;cursor:pointer;';
  inlineBtns.append(inlineCancel, inlineOk);
  inlineBox.append(inlineTitle, inlineInput, inlineBtns);
  body.appendChild(inlineBox);

  /** @type {((v: string) => void) | null} */
  let pendingInputHandler = null;

  function openInlineInput(title, placeholder, cb) {
    inlineTitle.textContent = title;
    inlineInput.placeholder = placeholder;
    inlineInput.value = '';
    pendingInputHandler = cb;
    inlineBox.style.display = 'flex';
    inlineInput.focus();
  }

  function closeInlineInput() {
    pendingInputHandler = null;
    inlineBox.style.display = 'none';
    inlineInput.value = '';
  }

  inlineOk.addEventListener(
    'click',
    () => {
      const fn = pendingInputHandler;
      const val = inlineInput.value;
      closeInlineInput();
      if (fn) {
        fn(val);
      }
    },
    { signal }
  );
  inlineCancel.addEventListener('click', closeInlineInput, { signal });

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.style.display = 'none';
      toastTimer = null;
    }, 2600);
  }

  const searchBox = document.createElement('input');
  searchBox.type = 'search';
  searchBox.className = 'jx-search';
  searchBox.placeholder = `🔍 Özellik ara (${MODS.length} mod)...`;
  body.appendChild(searchBox);

  /** @type {Array<ModEntry['category']>} */
  const CATEGORIES = ['Sistem', 'Otopilot', 'Fizik', 'Dunya', 'Gorsel'];
  const CATEGORY_LABELS = Object.freeze({
    Sistem: 'Sistem',
    Otopilot: 'Bot',
    Fizik: 'Fizik',
    Dunya: 'Dünya',
    Gorsel: 'Görsel',
  });
  const tabsWrap = document.createElement('div');
  tabsWrap.className = 'jx-tabs';
  body.appendChild(tabsWrap);

  /** @type {HTMLButtonElement[]} */
  const tabBtns = [];

  function syncTabHighlight() {
    for (let i = 0; i < tabBtns.length; i += 1) {
      const b = tabBtns[i];
      b.classList.toggle('active', b.dataset.cat === activeCategory);
    }
  }

  for (const cat of CATEGORIES) {
    const tBtn = document.createElement('button');
    tBtn.type = 'button';
    tBtn.className = 'jx-tab';
    tBtn.dataset.cat = cat;
    tBtn.textContent = CATEGORY_LABELS[cat];
    tBtn.addEventListener(
      'click',
      () => {
        activeCategory = cat;
        searchBox.value = '';
        syncTabHighlight();
        renderModList();
      },
      { signal }
    );
    tabBtns.push(tBtn);
    tabsWrap.appendChild(tBtn);
  }

  const modListEl = document.createElement('div');
  modListEl.className = 'jx-list';
  body.appendChild(modListEl);

  let touchStartY = 0;
  modListEl.addEventListener(
    'touchstart',
    (ev) => {
      if (ev.touches && ev.touches.length > 0) {
        touchStartY = ev.touches[0].clientY;
      }
      ev.stopPropagation();
    },
    { signal, passive: true }
  );

  modListEl.addEventListener(
    'touchmove',
    (ev) => {
      ev.stopPropagation();
      if (!ev.touches || ev.touches.length === 0) {
        return;
      }
      const currentY = ev.touches[0].clientY;
      const deltaY = currentY - touchStartY;
      const atTop = modListEl.scrollTop <= 0;
      const atBottom = modListEl.scrollTop + modListEl.clientHeight >= modListEl.scrollHeight - 1;

      if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
        ev.preventDefault();
      }
    },
    { signal, passive: false }
  );

  /**
   * Mod listesini kart tasarimiyla ve sifirlama disinda her ozelligin ac/kapa durumuyla render eder.
   */
  function renderModList() {
    const q = searchBox.value.toLowerCase().trim();
    const frag = document.createDocumentFragment();

    for (let i = 0; i < MODS.length; i += 1) {
      const item = MODS[i];
      const match = q
        ? item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
        : item.category === activeCategory;
      if (!match) {
        continue;
      }

      const isOn = !item.isResetAction && Boolean(item.isActiveFn());

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `jx-card${isOn ? ' is-on' : ''}${item.isResetAction ? ' is-reset' : ''}`;

      const info = document.createElement('div');
      info.className = 'jx-card-info';
      const t = document.createElement('span');
      t.className = 'jx-card-title';
      t.textContent = item.title;
      const s = document.createElement('span');
      s.className = 'jx-card-sub';
      s.textContent = item.subtitle;
      info.append(t, s);

      const pill = document.createElement('span');
      pill.className = 'jx-pill';
      pill.textContent = item.isResetAction ? item.badge : isOn ? 'AKTİF' : 'KAPALI';

      card.append(info, pill);
      card.addEventListener(
        'click',
        () => {
          item.action();
          recomputeActiveCount();
          refreshHudTelemetry();
          renderModList();
        },
        { signal }
      );

      frag.appendChild(card);
    }

    modListEl.replaceChildren(frag);
  }

  searchBox.addEventListener('input', renderModList, { signal });

  function refreshHudTelemetry() {
    statScore.valEl.textContent = String(Math.floor(toFinite(runner.distanceRan, 0) * coeff));
    statSpeed.valEl.textContent = String(Math.round(toFinite(runner.currentSpeed, 0)));
    statActive.valEl.textContent = String(cachedActiveCount);
  }

  minBtn.addEventListener(
    'click',
    () => {
      isMinimized = !isMinimized;
      body.style.display = isMinimized ? 'none' : 'flex';
      panel.style.width = isMinimized ? '196px' : '320px';
      minBtn.textContent = isMinimized ? '+' : '−';
    },
    { signal }
  );

  closeBtn.addEventListener('click', destroySuite, { signal });

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  function startDrag(cx, cy) {
    dragging = true;
    const rect = panel.getBoundingClientRect();
    offsetX = cx - rect.left;
    offsetY = cy - rect.top;
    panel.style.bottom = 'auto';
    panel.style.right = 'auto';
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
  }

  function updateDrag(cx, cy) {
    if (!dragging) {
      return;
    }
    const maxL = Math.max(6, window.innerWidth - panel.offsetWidth - 6);
    const maxT = Math.max(6, window.innerHeight - panel.offsetHeight - 6);
    panel.style.left = `${Math.max(6, Math.min(maxL, cx - offsetX))}px`;
    panel.style.top = `${Math.max(6, Math.min(maxT, cy - offsetY))}px`;
  }

  function stopDrag() {
    dragging = false;
  }

  header.addEventListener(
    'mousedown',
    (ev) => {
      if (!(ev.target instanceof HTMLElement && ev.target.closest('button'))) {
        startDrag(ev.clientX, ev.clientY);
      }
    },
    { signal }
  );
  document.addEventListener('mousemove', (ev) => updateDrag(ev.clientX, ev.clientY), { signal });
  document.addEventListener('mouseup', stopDrag, { signal });

  header.addEventListener(
    'touchstart',
    (ev) => {
      if (ev.target instanceof HTMLElement && ev.target.closest('button')) {
        return;
      }
      const t = ev.touches?.[0];
      if (t) {
        startDrag(t.clientX, t.clientY);
      }
    },
    { signal, passive: true }
  );
  document.addEventListener(
    'touchmove',
    (ev) => {
      if (!dragging) {
        return;
      }
      ev.preventDefault();
      const t = ev.touches?.[0];
      if (t) {
        updateDrag(t.clientX, t.clientY);
      }
    },
    { signal, passive: false }
  );
  document.addEventListener('touchend', stopDrag, { signal });

  document.addEventListener(
    'touchstart',
    (ev) => {
      if (ev.target instanceof Node && !panel.contains(ev.target)) {
        state.isHoldingInput = true;
        if (state.infiniteJump && typeof tRex.startJump === 'function') {
          tRex.jumping = false;
          tRex.startJump(toFinite(runner.currentSpeed, CONFIG.defaultSpeed));
        }
      }
    },
    { signal, passive: true }
  );
  document.addEventListener(
    'touchend',
    () => {
      state.isHoldingInput = false;
    },
    { signal }
  );

  document.addEventListener(
    'keydown',
    (ev) => {
      if (document.activeElement === searchBox || document.activeElement === inlineInput) {
        return;
      }
      if (ev.code === 'Space' || ev.code === 'ArrowUp') {
        state.isHoldingInput = true;
        if (state.infiniteJump && typeof tRex.startJump === 'function') {
          tRex.jumping = false;
          tRex.startJump(toFinite(runner.currentSpeed, CONFIG.defaultSpeed));
        }
      }
    },
    { signal }
  );
  document.addEventListener(
    'keyup',
    (ev) => {
      if (ev.code === 'Space' || ev.code === 'ArrowUp') {
        state.isHoldingInput = false;
      }
    },
    { signal }
  );

  /**
   * Tum kancalari, dinleyicileri ve DOM dugumlerini temizler.
   */
  function destroySuite() {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    abortController.abort();
    resetAllSystems();
    if (origRunnerUpdate) {
      runner.update = origRunnerUpdate;
      try {
        origRunnerUpdate();
      } catch {
        // Sessiz guvenli gecis
      }
    }
    document.documentElement.style.overscrollBehaviorY = baseHtmlOverscroll;
    document.body.style.overscrollBehaviorY = baseBodyOverscroll;
    if (panel.isConnected) {
      panel.remove();
    }
    if (styleEl.isConnected) {
      styleEl.remove();
    }
    delete window[INSTANCE_SYMBOL];
  }

  recomputeActiveCount();
  syncTabHighlight();
  renderModList();
  refreshHudTelemetry();
  document.body.appendChild(panel);
})();