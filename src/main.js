import * as THREE from '../vendor/three.module.js';
import { createTextureLibrary } from './textures.js';
import { SurfPhysics, SURF_CONFIG, DIFFICULTY_PRESETS } from './physics.js';
import { buildBelfastMap, STAGE_INFO, WEATHER_PRESETS } from './map.js';
import { SurfAudio } from './audio.js';
import { KnifeViewmodel } from './viewmodel.js';

const PB_STORAGE_KEY = 'surf_belfast_pb_v2';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const cs = Math.floor((seconds * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function formatDelta(delta) {
  const sign = delta <= 0 ? '-' : '+';
  return `${sign}${Math.abs(delta).toFixed(2)}s`;
}

// =========================================================================
// SKY DOME SHADER (Smooth gradient sky matching Golden Hour / Drizzle / Night)
// =========================================================================
function createSkyDome() {
  const uniforms = {
    topColor: { value: new THREE.Color(WEATHER_PRESETS[0].skyTop) },
    bottomColor: { value: new THREE.Color(WEATHER_PRESETS[0].skyHorizon) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = pow(max(h, 0.0), 0.55);
        gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), mat);
  return { mesh, uniforms };
}

// =========================================================================
// PB GHOST RUNNER VISUAL
// =========================================================================
function createGhostMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({
    color: 0x38d9f5,
    transparent: true,
    opacity: 0.48,
  });
  const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.0, 6, 12), bodyMat);
  core.position.y = 0.92;
  g.add(core);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xf4b81b, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.92;
  g.add(ring);

  g.visible = false;
  return g;
}

// =========================================================================
// FINISH FIREWORKS / CONFETTI BURST
// =========================================================================
class FinishBurst {
  constructor(scene) {
    this.count = 160;
    this.active = false;
    this.life = 0;
    const pos = new Float32Array(this.count * 3);
    const col = new Float32Array(this.count * 3);
    this.vel = [];
    const palette = [0xf4b81b, 0x45e0a8, 0x38d9f5, 0xff7b54, 0xffffff];
    for (let i = 0; i < this.count; i++) {
      const c = new THREE.Color(palette[i % palette.length]);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      this.vel.push(new THREE.Vector3());
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.points = new THREE.Points(
      geom,
      new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, opacity: 0.95 })
    );
    this.points.visible = false;
    scene.add(this.points);
  }

  trigger(origin) {
    this.active = true;
    this.life = 3.2;
    this.points.visible = true;
    const posAttr = this.points.geometry.attributes.position;
    for (let i = 0; i < this.count; i++) {
      posAttr.setXYZ(i, origin.x, origin.y + 1.5, origin.z);
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.vel[i].set(Math.cos(a) * spd, 7 + Math.random() * 14, Math.sin(a) * spd);
    }
    posAttr.needsUpdate = true;
  }

  update(dt) {
    if (!this.active) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.active = false;
      this.points.visible = false;
      return;
    }
    const posAttr = this.points.geometry.attributes.position;
    for (let i = 0; i < this.count; i++) {
      this.vel[i].y -= 12 * dt;
      posAttr.setXYZ(
        i,
        posAttr.getX(i) + this.vel[i].x * dt,
        posAttr.getY(i) + this.vel[i].y * dt,
        posAttr.getZ(i) + this.vel[i].z * dt
      );
    }
    posAttr.needsUpdate = true;
    this.points.material.opacity = Math.min(1, this.life / 1.0);
  }
}

// =========================================================================
// MAIN APPLICATION BOOTSTRAP
// =========================================================================
const isLikelyTouchDevice =
  'ontouchstart' in window ||
  (navigator.maxTouchPoints || 0) > 0 ||
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isLikelyTouchDevice, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLikelyTouchDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(WEATHER_PRESETS[0].fogColor, WEATHER_PRESETS[0].fogDensity);

const camera = new THREE.PerspectiveCamera(94, window.innerWidth / window.innerHeight, 0.1, 2200);
camera.rotation.order = 'YXZ';
scene.add(camera);

const sky = createSkyDome();
scene.add(sky.mesh);

// Lights
const hemiLight = new THREE.HemisphereLight(
  WEATHER_PRESETS[0].hemiSky,
  WEATHER_PRESETS[0].hemiGround,
  WEATHER_PRESETS[0].hemiIntensity
);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(WEATHER_PRESETS[0].sunColor, WEATHER_PRESETS[0].sunIntensity);
sunLight.position.set(...WEATHER_PRESETS[0].sunPos);
sunLight.castShadow = true;
const shadowSize = isLikelyTouchDevice ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowSize, shadowSize);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 1200;
sunLight.shadow.camera.left = -260;
sunLight.shadow.camera.right = 260;
sunLight.shadow.camera.top = 260;
sunLight.shadow.camera.bottom = -260;
scene.add(sunLight);

// Build textures, Belfast map, physics, audio, viewmodel, ghost
const textures = createTextureLibrary();
const world = buildBelfastMap(scene, textures);
const physics = new SurfPhysics(world.colliders, world.zones, world.boosters, world.waterY);
const audio = new SurfAudio();
const knife = new KnifeViewmodel(camera);
const ghostMesh = createGhostMesh();
scene.add(ghostMesh);
const finishBurst = new FinishBurst(scene);

// =========================================================================
// GAME STATE & PERSISTENT PB
// =========================================================================
let pbData = null;
try {
  const saved = localStorage.getItem(PB_STORAGE_KEY);
  if (saved) pbData = JSON.parse(saved);
} catch {
  pbData = null;
}

const state = {
  locked: false,
  playing: false,
  touchPref: 'auto', // 'auto' | 'on' | 'off'
  touchMode: isLikelyTouchDevice,
  sensitivity: 1.0,
  weatherIndex: 1,
  showGhost: true,
  currentStage: 1,
  highestStageThisRun: 1,
  practiceMode: false,
  timerState: 'ready', // 'ready' | 'running' | 'finished'
  runTime: 0,
  inStartZone: true,
  stageSplits: {},
  recording: [],
  recordAccum: 0,
  prevSpeedDisplay: 0,
  currentRoll: 0,
  toastTimer: 0,
  mouseDeltaX: 0,
  mouseDeltaY: 0,
};

// Input tracking
const keys = {
  KeyW: false,
  KeyA: false,
  KeyS: false,
  KeyD: false,
  Space: false,
  ShiftLeft: false,
  ControlLeft: false,
};
let jumpQueued = false;

// Touch input state (combined via OR with keyboard keys)
const touchKeys = {
  KeyW: false,
  KeyA: false,
  KeyS: false,
  KeyD: false,
  Space: false,
};

// HUD Elements
const elOverlay = document.getElementById('overlay');
const elPlayBtn = document.getElementById('play-btn');
const elRestartBtn = document.getElementById('restart-btn');
const elSensSlider = document.getElementById('sens-slider');
const elSensLabel = document.getElementById('sens-label');
const elWeatherSelect = document.getElementById('weather-select');
const elDifficultySelect = document.getElementById('difficulty-select');
const elTouchSelect = document.getElementById('touch-select');
const elModeChip = document.getElementById('mode-chip');
const elTouchMoveCluster = document.getElementById('touch-move-cluster');
const elTouchJumpBtn = document.getElementById('touch-jump-btn');
const elTouchLookHint = document.getElementById('touch-look-hint');
const elTouchW = document.querySelector('.touch-w');
const elTouchA = document.querySelector('.touch-a');
const elTouchD = document.querySelector('.touch-d');
const elMobPause = document.getElementById('m-pause');
const elMobStage = document.getElementById('m-stage');
const elMobRestart = document.getElementById('m-restart');
const elMobInspect = document.getElementById('m-inspect');
const elFinishBanner = document.getElementById('finish-banner');
const elStageBadge = document.getElementById('stage-badge');
const elStageName = document.getElementById('stage-name');
const elTimerValue = document.getElementById('timer-value');
const elRunMode = document.getElementById('run-mode');
const elPbDisplay = document.getElementById('pb-display');
const elSplitDelta = document.getElementById('split-delta');
const elWeatherChip = document.getElementById('weather-chip');
const elGhostChip = document.getElementById('ghost-chip');
const elNoclipChip = document.getElementById('noclip-chip');
const elCrosshair = document.getElementById('crosshair');
const elToast = document.getElementById('toast');
const elSurfTag = document.getElementById('surf-state-tag');
const elSpeedVal = document.getElementById('speed-value');
const elSpeedTrend = document.getElementById('speed-trend');
const elSpeedFill = document.getElementById('speed-bar-fill');
const elSpeedVignette = document.getElementById('speed-vignette');
const elSyncVal = document.getElementById('sync-value');
const elKeyW = document.getElementById('key-w');
const elKeyA = document.getElementById('key-a');
const elKeyS = document.getElementById('key-s');
const elKeyD = document.getElementById('key-d');
const elKeySpace = document.getElementById('key-space');

function showToast(msg, duration = 2.4) {
  elToast.textContent = msg;
  elToast.classList.add('visible');
  state.toastTimer = duration;
}

function updateStageHUD() {
  const info = STAGE_INFO[Math.min(state.currentStage - 1, STAGE_INFO.length - 1)];
  elStageBadge.textContent = `STAGE ${info.id} / ${STAGE_INFO.length}`;
  elStageName.textContent = info.name;
  elRunMode.textContent = state.practiceMode ? 'PRACTICE' : 'FULL RUN';
  elRunMode.classList.toggle('practice', state.practiceMode);
  elPbDisplay.textContent = pbData ? `PB ${formatTime(pbData.time)}` : 'PB --:--.--';
  // Keep fall-respawn floor responsive to current downhill stage elevation!
  physics.waterY = Math.max(world.waterY, info.deckY - 48);
}

function applyWeather(index) {
  state.weatherIndex = ((index % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
  const p = WEATHER_PRESETS[state.weatherIndex];
  sky.uniforms.topColor.value.setHex(p.skyTop);
  sky.uniforms.bottomColor.value.setHex(p.skyHorizon);
  scene.fog.color.setHex(p.fogColor);
  scene.fog.density = p.fogDensity;
  sunLight.color.setHex(p.sunColor);
  sunLight.intensity = p.sunIntensity;
  sunLight.position.set(...p.sunPos);
  hemiLight.color.setHex(p.hemiSky);
  hemiLight.groundColor.setHex(p.hemiGround);
  hemiLight.intensity = p.hemiIntensity;
  world.waterMat.color.setHex(p.waterColor);
  world.rainPoints.visible = p.rain;

  const icon = state.weatherIndex === 0 ? '☀' : state.weatherIndex === 1 ? '🌧' : '🌙';
  elWeatherChip.textContent = `${icon} ${p.name} [T]`;
  elWeatherSelect.value = String(state.weatherIndex);
}

function restartFullRun(showMsg = true) {
  const s1 = STAGE_INFO[0];
  physics.noclip = false;
  elNoclipChip.style.display = 'none';
  physics.teleport(s1.spawn, s1.yaw, -0.04);
  state.currentStage = 1;
  state.highestStageThisRun = 1;
  state.practiceMode = false;
  state.timerState = 'ready';
  state.runTime = 0;
  state.inStartZone = true;
  state.stageSplits = {};
  state.recording = [];
  state.recordAccum = 0;
  elSplitDelta.textContent = '';
  elSplitDelta.className = '';
  elFinishBanner.style.display = 'none';
  updateStageHUD();
  if (showMsg) showToast("Cave Hill Summit — Full Downhill Run Armed", 1.6);
}

function teleportToStage(stageId, isPractice = true) {
  const idx = Math.max(0, Math.min(stageId - 1, STAGE_INFO.length - 1));
  const info = STAGE_INFO[idx];
  physics.noclip = false;
  elNoclipChip.style.display = 'none';
  physics.teleport(info.spawn, info.yaw, -0.04);
  state.currentStage = info.id;
  if (isPractice && info.id > 1) {
    state.practiceMode = true;
    state.timerState = 'running';
  }
  updateStageHUD();
  showToast(`Stage ${info.id}: ${info.name}`, 1.8);
}

function respawnCurrentStage() {
  if (state.currentStage === 1 && !state.practiceMode) {
    restartFullRun(false);
    return;
  }
  const info = STAGE_INFO[Math.min(state.currentStage - 1, STAGE_INFO.length - 1)];
  physics.teleport(info.spawn, info.yaw, -0.04);
  showToast(`Respawned — Stage ${info.id}`, 1.1);
}

function handleFinish() {
  if (state.timerState === 'finished') return;
  state.timerState = 'finished';
  // Gently arrest forward speed so you land safely on Napoleon's Nose Overlook instead of overshooting
  physics.vel.x *= 0.35;
  physics.vel.z *= 0.35;
  if (physics.vel.y > 2) physics.vel.y = 2;

  audio.playFinishFanfare();
  finishBurst.trigger(physics.pos);

  if (state.practiceMode) {
    const msg = `🏁 MAP COMPLETE — TITANIC QUARTER! (Practice Mode • Press R for a Full Timed Run)`;
    showToast(msg, 6.0);
    elFinishBanner.textContent = msg;
    elFinishBanner.style.display = 'block';
    elStageBadge.textContent = 'FINISHED!';
    elStageName.textContent = 'Titanic Quarter Slipway — Press R to Restart';
    return;
  }

  const finalTime = state.runTime;
  const isNewPB = !pbData || finalTime < pbData.time;
  const prevPB = pbData ? pbData.time : null;

  if (isNewPB) {
    pbData = {
      time: finalTime,
      splits: state.stageSplits,
      ghost: state.recording,
    };
    try {
      localStorage.setItem(PB_STORAGE_KEY, JSON.stringify(pbData));
    } catch {
      // Ignore storage quota issues
    }
  }

  const diffStr = prevPB !== null ? ` (${formatDelta(finalTime - prevPB)} vs prev PB)` : ' — NEW PERSONAL BEST!';
  const bannerMsg = `🏁 surf_belfast COMPLETE in ${formatTime(finalTime)}${isNewPB ? ' 🏆 NEW PB!' : diffStr} • Press R to race again!`;
  showToast(bannerMsg, 7.0);
  elFinishBanner.textContent = bannerMsg;
  elFinishBanner.style.display = 'block';
  updateStageHUD();
  elStageBadge.textContent = 'FINISHED!';
  elStageName.textContent = 'Titanic Quarter Slipway — Press R to Restart';
}

function updateTouchMode() {
  if (state.touchPref === 'on') state.touchMode = true;
  else if (state.touchPref === 'off') state.touchMode = false;
  else state.touchMode = isLikelyTouchDevice;
  document.body.classList.toggle('touch-mode', state.touchMode);
  if (elPlayBtn && !state.playing) {
    elPlayBtn.textContent = state.touchMode ? 'TAP TO SURF' : 'CLICK TO SURF';
  }
}

function clearTouchInputs() {
  touchKeys.KeyW = false;
  touchKeys.KeyA = false;
  touchKeys.KeyS = false;
  touchKeys.KeyD = false;
  touchKeys.Space = false;
  if (elTouchW) elTouchW.classList.remove('active');
  if (elTouchA) elTouchA.classList.remove('active');
  if (elTouchD) elTouchD.classList.remove('active');
  if (elTouchJumpBtn) elTouchJumpBtn.classList.remove('active');
}

function pauseToMenu() {
  state.playing = false;
  clearTouchInputs();
  if (document.pointerLockElement === canvas && document.exitPointerLock) {
    document.exitPointerLock();
  }
  elOverlay.classList.remove('hidden');
  elPlayBtn.textContent = 'RESUME SURFING';
}

// =========================================================================
// INPUT, POINTER LOCK & MULTI-TOUCH HANDLERS
// =========================================================================
function startPlay() {
  audio.init();
  if (state.touchMode || !canvas.requestPointerLock) {
    state.playing = true;
    elOverlay.classList.add('hidden');
    elPlayBtn.textContent = 'RESUME SURFING';
    // Gently try fullscreen on Android browsers (fails silently on iOS Safari)
    if (state.touchMode && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    return;
  }
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {
        // Fallback if pointer lock is unavailable
        state.touchMode = true;
        document.body.classList.add('touch-mode');
        state.playing = true;
        elOverlay.classList.add('hidden');
      });
    }
  } catch {
    state.touchMode = true;
    document.body.classList.add('touch-mode');
    state.playing = true;
    elOverlay.classList.add('hidden');
  }
}

elPlayBtn.addEventListener('click', () => {
  startPlay();
});

elRestartBtn.addEventListener('click', () => {
  restartFullRun();
  startPlay();
});

document.querySelectorAll('.stage-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const st = Number(btn.dataset.stage);
    if (st === 1) restartFullRun();
    else teleportToStage(st, true);
    startPlay();
  });
});

elSensSlider.addEventListener('input', () => {
  state.sensitivity = parseFloat(elSensSlider.value);
  elSensLabel.textContent = state.sensitivity.toFixed(2);
});

function applyDifficulty(key) {
  physics.setDifficulty(key);
  elDifficultySelect.value = key;
  elModeChip.textContent = key === 'smooth' ? '⚡ Smooth Surf [V]' : '🔥 Classic CS [V]';
}

elDifficultySelect.addEventListener('change', () => {
  applyDifficulty(elDifficultySelect.value);
});

elTouchSelect.addEventListener('change', () => {
  state.touchPref = elTouchSelect.value;
  updateTouchMode();
});

elWeatherSelect.addEventListener('change', () => {
  applyWeather(Number(elWeatherSelect.value));
});

// Mobile Top-Left Action Buttons
elMobPause.addEventListener('click', (e) => {
  e.stopPropagation();
  pauseToMenu();
});
elMobStage.addEventListener('click', (e) => {
  e.stopPropagation();
  respawnCurrentStage();
});
elMobRestart.addEventListener('click', (e) => {
  e.stopPropagation();
  restartFullRun();
});
elMobInspect.addEventListener('click', (e) => {
  e.stopPropagation();
  knife.triggerInspect();
  audio.playKnifeInspect();
});

// Multi-touch Left-Thumb Surf Pad (supports smooth thumb sliding between W / A / D!)
let moveTouchId = null;
function applyMoveTouchAt(clientX, clientY) {
  touchKeys.KeyW = false;
  touchKeys.KeyA = false;
  touchKeys.KeyD = false;

  const el = document.elementFromPoint(clientX, clientY);
  const btn = el ? el.closest('.touch-btn') : null;
  if (btn && btn.dataset.key) {
    touchKeys[btn.dataset.key] = true;
  } else {
    // Soft fallback based on relative position inside cluster so fast thumb slides never drop input
    const rect = elTouchMoveCluster.getBoundingClientRect();
    const relX = (clientX - rect.left) / Math.max(rect.width, 1);
    const relY = (clientY - rect.top) / Math.max(rect.height, 1);
    if (relY < 0.42) {
      touchKeys.KeyW = true;
    } else if (relX < 0.5) {
      touchKeys.KeyA = true;
    } else {
      touchKeys.KeyD = true;
    }
  }
  elTouchW.classList.toggle('active', touchKeys.KeyW);
  elTouchA.classList.toggle('active', touchKeys.KeyA);
  elTouchD.classList.toggle('active', touchKeys.KeyD);
}

elTouchMoveCluster.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (state.touchPref === 'auto' && !state.touchMode) {
    state.touchMode = true;
    document.body.classList.add('touch-mode');
  }
  if (moveTouchId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    moveTouchId = t.identifier;
    applyMoveTouchAt(t.clientX, t.clientY);
  }
}, { passive: false });

elTouchMoveCluster.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier === moveTouchId) {
      applyMoveTouchAt(t.clientX, t.clientY);
    }
  }
}, { passive: false });

const endMoveTouch = (e) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === moveTouchId) {
      moveTouchId = null;
      touchKeys.KeyW = false;
      touchKeys.KeyA = false;
      touchKeys.KeyD = false;
      elTouchW.classList.remove('active');
      elTouchA.classList.remove('active');
      elTouchD.classList.remove('active');
    }
  }
};
elTouchMoveCluster.addEventListener('touchend', endMoveTouch, { passive: false });
elTouchMoveCluster.addEventListener('touchcancel', endMoveTouch, { passive: false });

// Multi-touch Right-Thumb Jump / Auto-Bhop Button
let jumpTouchId = null;
elTouchJumpBtn.addEventListener('touchstart', (e) => {
  e.preventDefault();
  jumpQueued = true;
  if (jumpTouchId === null && e.changedTouches.length > 0) {
    jumpTouchId = e.changedTouches[0].identifier;
    touchKeys.Space = true;
    elTouchJumpBtn.classList.add('active');
  }
}, { passive: false });

const endJumpTouch = (e) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === jumpTouchId) {
      jumpTouchId = null;
      touchKeys.Space = false;
      elTouchJumpBtn.classList.remove('active');
    }
  }
};
elTouchJumpBtn.addEventListener('touchend', endJumpTouch, { passive: false });
elTouchJumpBtn.addEventListener('touchcancel', endJumpTouch, { passive: false });

// Multi-touch Camera Aim (Drag anywhere on the canvas!)
let lookTouchId = null;
let lookLastX = 0;
let lookLastY = 0;

canvas.addEventListener('touchstart', (e) => {
  if (!state.playing) return;
  e.preventDefault();
  if (lookTouchId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lookLastX = t.clientX;
    lookLastY = t.clientY;
    if (elTouchLookHint) elTouchLookHint.style.opacity = '0';
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  if (!state.playing || lookTouchId === null) return;
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier === lookTouchId) {
      const dx = t.clientX - lookLastX;
      const dy = t.clientY - lookLastY;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
      const touchScale = 0.0052 * state.sensitivity;
      physics.yaw -= dx * touchScale;
      physics.pitch -= dy * touchScale;
      physics.pitch = Math.max(-Math.PI * 0.485, Math.min(Math.PI * 0.485, physics.pitch));
      state.mouseDeltaX += dx * 1.4;
      state.mouseDeltaY += dy * 1.4;
    }
  }
}, { passive: false });

const endLookTouch = (e) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === lookTouchId) {
      lookTouchId = null;
    }
  }
};
canvas.addEventListener('touchend', endLookTouch, { passive: false });
canvas.addEventListener('touchcancel', endLookTouch, { passive: false });

document.addEventListener('pointerlockchange', () => {
  state.locked = document.pointerLockElement === canvas;
  if (!state.touchMode) {
    state.playing = state.locked;
    elOverlay.classList.toggle('hidden', state.locked);
    if (state.locked) {
      elPlayBtn.textContent = 'RESUME SURFING';
    }
  }
});

document.addEventListener('mousemove', (e) => {
  if (!state.locked) return;
  const scale = 0.0021 * state.sensitivity;
  physics.yaw -= e.movementX * scale;
  physics.pitch -= e.movementY * scale;
  physics.pitch = Math.max(-Math.PI * 0.485, Math.min(Math.PI * 0.485, physics.pitch));
  state.mouseDeltaX += e.movementX;
  state.mouseDeltaY += e.movementY;
});

window.addEventListener('keydown', (e) => {
  if (e.code in keys) {
    keys[e.code] = true;
    if (e.code === 'Space') {
      jumpQueued = true;
      if (state.playing) e.preventDefault();
    }
  }

  if (e.repeat) return;

  if (e.code === 'KeyR') {
    restartFullRun();
  } else if (e.code === 'KeyB' || e.code === 'Backspace') {
    respawnCurrentStage();
  } else if (e.code === 'KeyF') {
    knife.triggerInspect();
    audio.playKnifeInspect();
  } else if (e.code === 'KeyN') {
    physics.noclip = !physics.noclip;
    if (physics.noclip && state.timerState === 'running') {
      state.practiceMode = true;
      updateStageHUD();
    }
    elNoclipChip.style.display = physics.noclip ? 'block' : 'none';
    showToast(physics.noclip ? 'Noclip ON — Explore Belfast!' : 'Noclip OFF', 1.4);
  } else if (e.code === 'KeyT') {
    applyWeather(state.weatherIndex + 1);
    showToast(`Weather: ${WEATHER_PRESETS[state.weatherIndex].name}`, 1.4);
  } else if (e.code === 'KeyV') {
    const next = physics.difficultyKey === 'smooth' ? 'classic' : 'smooth';
    applyDifficulty(next);
    showToast(`Physics: ${DIFFICULTY_PRESETS[next].name}`, 1.6);
  } else if (e.code === 'KeyM') {
    const on = audio.toggle();
    showToast(on ? 'Audio ON' : 'Audio MUTED', 1.2);
  } else if (e.code === 'KeyG') {
    state.showGhost = !state.showGhost;
    elGhostChip.textContent = `👻 Ghost: ${state.showGhost ? 'ON' : 'OFF'} [G]`;
  } else if (e.code === 'BracketLeft') {
    state.sensitivity = Math.max(0.25, +(state.sensitivity - 0.1).toFixed(2));
    elSensSlider.value = String(state.sensitivity);
    elSensLabel.textContent = state.sensitivity.toFixed(2);
    showToast(`Sensitivity: ${state.sensitivity.toFixed(2)}`, 1.0);
  } else if (e.code === 'BracketRight') {
    state.sensitivity = Math.min(3.0, +(state.sensitivity + 0.1).toFixed(2));
    elSensSlider.value = String(state.sensitivity);
    elSensLabel.textContent = state.sensitivity.toFixed(2);
    showToast(`Sensitivity: ${state.sensitivity.toFixed(2)}`, 1.0);
  } else if (e.code >= 'Digit1' && e.code <= 'Digit6') {
    const stageNum = Number(e.code.replace('Digit', ''));
    if (stageNum === 1) restartFullRun();
    else teleportToStage(stageNum, true);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code in keys) {
    keys[e.code] = false;
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================================
// FIXED 128-TICK SIMULATION & RENDER LOOP
// =========================================================================
const FIXED_DT = 1 / SURF_CONFIG.tickRate;
let accumulator = 0;
let lastFrameTime = performance.now();

restartFullRun(false);
applyWeather(1);
applyDifficulty('smooth');
updateTouchMode();

function updateGhostVisual() {
  if (!state.showGhost || !pbData || !pbData.ghost || pbData.ghost.length < 2 || state.timerState !== 'running' || state.practiceMode) {
    ghostMesh.visible = false;
    return;
  }
  const ghost = pbData.ghost;
  const sampleInterval = 0.05;
  const fIdx = state.runTime / sampleInterval;
  const i0 = Math.floor(fIdx);
  if (i0 >= ghost.length - 1) {
    ghostMesh.visible = false;
    return;
  }
  const frac = fIdx - i0;
  const a = ghost[i0];
  const b = ghost[i0 + 1];
  ghostMesh.position.set(
    a[0] + (b[0] - a[0]) * frac,
    a[1] + (b[1] - a[1]) * frac,
    a[2] + (b[2] - a[2]) * frac
  );
  ghostMesh.visible = true;
}

function updateRain(dt) {
  if (!world.rainPoints.visible) return;
  const posAttr = world.rainPoints.geometry.attributes.position;
  const px = physics.pos.x;
  const py = physics.pos.y;
  const pz = physics.pos.z;
  for (let i = 0; i < posAttr.count; i++) {
    let x = posAttr.getX(i) - 3.5 * dt;
    let y = posAttr.getY(i) - 34 * dt;
    let z = posAttr.getZ(i);
    if (y < py - 18) {
      x = px + (Math.random() - 0.5) * 90;
      y = py + 24 + Math.random() * 24;
      z = pz + (Math.random() - 0.5) * 90;
    }
    posAttr.setXYZ(i, x, y, z);
  }
  posAttr.needsUpdate = true;
}

function animate(now) {
  requestAnimationFrame(animate);

  const rawDt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  // Animate boost rings
  const tSec = now * 0.001;
  for (let i = 0; i < world.animatedRings.length; i++) {
    const r = world.animatedRings[i];
    r.rotation.z = tSec * 1.15 + i;
    const pulse = 1 + Math.sin(tSec * 3.5 + i) * 0.035;
    r.scale.set(pulse, pulse, 1);
  }

  // Step physics when active (pointer-locked on PC or playing in touch mode)
  if (state.playing) {
    accumulator += rawDt;
    const wDown = keys.KeyW || touchKeys.KeyW;
    const sDown = keys.KeyS || touchKeys.KeyS;
    const aDown = keys.KeyA || touchKeys.KeyA;
    const dDown = keys.KeyD || touchKeys.KeyD;
    const spDown = keys.Space || touchKeys.Space;

    const input = {
      forward: (wDown ? 1 : 0) - (sDown ? 1 : 0),
      right: (dDown ? 1 : 0) - (aDown ? 1 : 0),
      jump: spDown,
      jumpPressed: jumpQueued,
      crouch: keys.ShiftLeft || keys.ControlLeft,
    };
    jumpQueued = false;

    while (accumulator >= FIXED_DT) {
      let touchedStartZone = false;

      physics.step(FIXED_DT, input, {
        onJump: () => audio.playJump(),
        onBoost: () => audio.playBoost(),
        onWaterFall: () => {
          audio.playSplash();
          respawnCurrentStage();
        },
        onZoneEnter: (zone) => {
          if (zone.type === 'start') {
            touchedStartZone = true;
            if (!state.practiceMode && state.timerState === 'running' && state.currentStage === 1) {
              // Stepped back into start zone — re-arm clean timer
              state.timerState = 'ready';
              state.runTime = 0;
              state.recording = [];
              state.recordAccum = 0;
            }
          } else if (zone.type === 'stage') {
            if (zone.stageId > state.currentStage) {
              state.currentStage = zone.stageId;
              if (zone.stageId > state.highestStageThisRun) {
                state.highestStageThisRun = zone.stageId;
                audio.playStageChime(zone.stageId);
                const info = STAGE_INFO[zone.stageId - 1];
                if (!state.practiceMode && state.timerState === 'running') {
                  state.stageSplits[zone.stageId] = state.runTime;
                  if (pbData && pbData.splits && pbData.splits[zone.stageId] !== undefined) {
                    const delta = state.runTime - pbData.splits[zone.stageId];
                    elSplitDelta.textContent = formatDelta(delta);
                    elSplitDelta.className = delta <= 0 ? 'ahead' : 'behind';
                  }
                }
                showToast(`STAGE ${info.id} — ${info.name}`, 2.1);
                updateStageHUD();
              }
            }
          } else if (zone.type === 'finish') {
            handleFinish();
          }
        },
      });

      // Leaving start zone triggers live run timer!
      if (state.timerState === 'ready' && !touchedStartZone && !physics.noclip) {
        state.timerState = 'running';
        state.runTime = 0;
        state.recording = [];
        state.recordAccum = 0;
      }
      state.inStartZone = touchedStartZone;

      if (state.timerState === 'running') {
        state.runTime += FIXED_DT;
        if (!state.practiceMode) {
          state.recordAccum += FIXED_DT;
          if (state.recordAccum >= 0.05 && state.recording.length < 3600) {
            state.recordAccum -= 0.05;
            state.recording.push([
              +physics.pos.x.toFixed(2),
              +physics.pos.y.toFixed(2),
              +physics.pos.z.toFixed(2),
            ]);
          }
        }
      }

      // Only treat jumpPressed as a single-tick trigger
      input.jumpPressed = false;
      accumulator -= FIXED_DT;
    }

    // Update audio & viewmodel
    const speedU = physics.getHorizontalSpeedUnits();
    audio.update(speedU, physics.isSurfing, rawDt);
    knife.update(rawDt, speedU, physics.isSurfing, input.right, state.mouseDeltaX, state.mouseDeltaY);
    state.mouseDeltaX = 0;
    state.mouseDeltaY = 0;

    // Update HUD speed & FOV
    const targetFov = 94 + Math.min(Math.max((speedU - 450) / 1700, 0), 1) * 18;
    camera.fov += (targetFov - camera.fov) * Math.min(1, rawDt * 8);
    camera.updateProjectionMatrix();

    state.currentRoll += (physics.surfTiltTarget - state.currentRoll) * Math.min(1, rawDt * 12);

    const roundedSpd = Math.round(speedU);
    elSpeedVal.textContent = String(roundedSpd);
    if (roundedSpd > state.prevSpeedDisplay + 6) {
      elSpeedTrend.textContent = '▲';
      elSpeedTrend.style.color = '#45e0a8';
    } else if (roundedSpd < state.prevSpeedDisplay - 6) {
      elSpeedTrend.textContent = '▼';
      elSpeedTrend.style.color = '#ff7b54';
    } else {
      elSpeedTrend.textContent = '';
    }
    state.prevSpeedDisplay = roundedSpd;

    // Dynamic speedometer color gradient
    if (roundedSpd >= 1600) elSpeedVal.style.color = '#ff7b54';
    else if (roundedSpd >= 1100) elSpeedVal.style.color = '#f4b81b';
    else if (roundedSpd >= 650) elSpeedVal.style.color = '#38d9f5';
    else elSpeedVal.style.color = '#ffffff';

    elSpeedFill.style.width = `${Math.min(100, (roundedSpd / 2000) * 100)}%`;
    elSpeedVignette.style.opacity = String(Math.min(0.85, Math.max(0, (roundedSpd - 950) / 1300)));

    elSurfTag.textContent = physics.noclip
      ? 'NOCLIP'
      : physics.isSurfing
        ? 'SURFING'
        : physics.onGround
          ? 'GROUNDED'
          : 'AIRBORNE';
    elSurfTag.classList.toggle('surfing', physics.isSurfing);
    elCrosshair.classList.toggle('surfing', physics.isSurfing);

    elTimerValue.textContent = formatTime(state.runTime);
    elSyncVal.textContent = `${physics.syncPercent}%`;

    elKeyW.classList.toggle('active', wDown);
    elKeyA.classList.toggle('active', aDown);
    elKeyS.classList.toggle('active', sDown);
    elKeyD.classList.toggle('active', dDown);
    elKeySpace.classList.toggle('active', spDown);
  }

  // Position camera at player eye height
  camera.position.set(physics.pos.x, physics.pos.y + SURF_CONFIG.eyeHeight, physics.pos.z);
  camera.rotation.set(physics.pitch, physics.yaw, state.currentRoll);

  // Keep sky dome centered around camera
  sky.mesh.position.copy(camera.position);

  // Toast fadeout
  if (state.toastTimer > 0) {
    state.toastTimer -= rawDt;
    if (state.toastTimer <= 0) {
      elToast.classList.remove('visible');
    }
  }

  updateGhostVisual();
  updateRain(rawDt);
  finishBurst.update(rawDt);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
