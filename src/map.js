import * as THREE from '../vendor/three.module.js';
import { createRampCollider, createBoxCollider } from './physics.js';

// Escalating downhill Belfast descent: Cave Hill (162m) -> City Centre -> River Lagan -> Titanic Quarter (4m)!
export const STAGE_INFO = [
  {
    id: 1,
    name: "Cave Hill & Napoleon's Nose",
    spawn: new THREE.Vector3(0, 162.15, 2),
    yaw: 0.12,
    deckY: 162,
    accent: '#f4d35e',
  },
  {
    id: 2,
    name: 'Victoria Square & Belfast Mural',
    spawn: new THREE.Vector3(12, 134.15, -152),
    yaw: 0.22,
    deckY: 134,
    accent: '#ff7b54',
  },
  {
    id: 3,
    name: 'Belfast City Hall — Big-Air Launch',
    spawn: new THREE.Vector3(11, 104.15, -314),
    yaw: 0.14,
    deckY: 104,
    accent: '#45e0a8',
  },
  {
    id: 4,
    name: 'Albert Clock — Technical Switchback',
    spawn: new THREE.Vector3(9, 74.15, -496),
    yaw: -0.18,
    deckY: 74,
    accent: '#ff9f43',
  },
  {
    id: 5,
    name: 'River Lagan & The Big Fish Double-Gap',
    spawn: new THREE.Vector3(11, 41.15, -654),
    yaw: 0.22,
    deckY: 41,
    accent: '#38d9f5',
  },
  {
    id: 6,
    name: 'Samson & Goliath — Final Gauntlet',
    spawn: new THREE.Vector3(9, 14.15, -854),
    yaw: 0.20,
    deckY: 14,
    accent: '#f4b81b',
  },
];

export const WEATHER_PRESETS = [
  {
    name: 'Golden Hour',
    skyTop: 0x1e3c68,
    skyHorizon: 0xd98a52,
    fogColor: 0x9aa8ba,
    fogDensity: 0.00095,
    sunColor: 0xffc67d,
    sunIntensity: 2.3,
    sunPos: [-220, 240, -420],
    hemiSky: 0x89b4e6,
    hemiGround: 0x3b352d,
    hemiIntensity: 0.85,
    waterColor: 0x194766,
    rain: false,
  },
  {
    name: 'Belfast Drizzle',
    skyTop: 0x3a4756,
    skyHorizon: 0x7a8a99,
    fogColor: 0x6f7f8f,
    fogDensity: 0.00125,
    sunColor: 0xc9d7e6,
    sunIntensity: 1.3,
    sunPos: [-160, 260, -340],
    hemiSky: 0x9fb0c2,
    hemiGround: 0x2d353d,
    hemiIntensity: 1.05,
    waterColor: 0x1a3547,
    rain: true,
  },
  {
    name: 'Harbour Night',
    skyTop: 0x070d1c,
    skyHorizon: 0x192a4a,
    fogColor: 0x121e36,
    fogDensity: 0.0011,
    sunColor: 0x7ea8e8,
    sunIntensity: 0.8,
    sunPos: [-180, 240, -450],
    hemiSky: 0x2a4575,
    hemiGround: 0x151822,
    hemiIntensity: 0.68,
    waterColor: 0x0b1c2e,
    rain: false,
  },
];

/**
 * Build a visual triangular surf ramp mesh that matches createRampCollider identically.
 */
function buildRampMesh(cfg, material, edgeColor = 0xf4b81b) {
  const { center, yaw = 0, pitch = 0, length = 24, halfWidth = 8.8, height = 9.0, side = 'both' } = cfg;

  const shape = new THREE.Shape();
  if (side === 'right') {
    shape.moveTo(-0.35, 0);
    shape.lineTo(halfWidth, 0);
    shape.lineTo(-0.35, height);
  } else if (side === 'left') {
    shape.moveTo(-halfWidth, 0);
    shape.lineTo(0.35, 0);
    shape.lineTo(0.35, height);
  } else {
    shape.moveTo(-halfWidth, 0);
    shape.lineTo(halfWidth, 0);
    shape.lineTo(0, height);
  }
  shape.closePath();

  const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  extrudeGeom.translate(0, 0, -length * 0.5);

  const pos = extrudeGeom.attributes.position;
  const uv = extrudeGeom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const slopeCoord = Math.hypot(Math.abs(x), y) / Math.max(halfWidth, height);
    uv.setXY(i, slopeCoord, (-z + length * 0.5) / 14);
  }
  uv.needsUpdate = true;

  const group = new THREE.Group();
  group.position.copy(center);
  group.rotation.order = 'YXZ';
  group.rotation.set(pitch, yaw, 0);

  const mesh = new THREE.Mesh(extrudeGeom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const railMat = new THREE.MeshStandardMaterial({
    color: edgeColor,
    emissive: edgeColor,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const ridgeX = side === 'right' ? -0.35 : side === 'left' ? 0.35 : 0;
  const ridgeRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, length), railMat);
  ridgeRail.position.set(ridgeX, height + 0.02, 0);
  group.add(ridgeRail);

  if (side !== 'left') {
    const rightRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, length), railMat);
    rightRail.position.set(halfWidth - 0.05, 0.08, 0);
    group.add(rightRail);
  }
  if (side !== 'right') {
    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, length), railMat);
    leftRail.position.set(-halfWidth + 0.05, 0.08, 0);
    group.add(leftRail);
  }

  return group;
}

/**
 * Helper: high-res 1024x256 double-sided floating stage sign (auto-fit text, never clipped or mirrored).
 */
function createStageSign(text, subtext, accentColor = '#f4b81b') {
  const w = 1024;
  const h = 256;
  const padX = 48;
  const maxTextW = w - padX * 2;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(10, 16, 26, 0.90)';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 10, w - 20, h - 20);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let titleSize = 58;
  ctx.font = `900 ${titleSize}px "Arial Black", Impact, sans-serif`;
  while (titleSize > 28 && ctx.measureText(text).width > maxTextW) {
    titleSize -= 2;
    ctx.font = `900 ${titleSize}px "Arial Black", Impact, sans-serif`;
  }
  ctx.fillStyle = accentColor;
  ctx.fillText(text, w * 0.5, 92, maxTextW);

  let subSize = 32;
  ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  while (subSize > 20 && ctx.measureText(subtext).width > maxTextW) {
    subSize -= 2;
    ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  }
  ctx.fillStyle = '#edf5ff';
  ctx.fillText(subtext, w * 0.5, 178, maxTextW);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const group = new THREE.Group();
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const signW = 14.4;
  const signH = 3.6;

  const front = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  front.position.z = 0.06;
  group.add(front);

  const back = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  back.position.z = -0.06;
  back.rotation.y = Math.PI;
  group.add(back);

  return group;
}

/**
 * STAGE 1 LANDMARK: Cave Hill ("Napoleon's Nose") summit ridge & Belfast Castle!
 */
function createCaveHillAndCastle(textures) {
  const group = new THREE.Group();

  const hillGreen = new THREE.MeshStandardMaterial({ color: 0x2f5334, roughness: 0.95 });
  const basaltCliff = new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.9 });
  const castleStone = new THREE.MeshStandardMaterial({ map: textures.sandstone, roughness: 0.78 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x25303d, roughness: 0.65 });

  // Massive Cave Hill escarpment cradling the Stage 1 summit start (behind & flanking you!)
  const ridgeBlocks = [
    { x: -120, y: 135, z: 32, rx: 105, ry: 90, rz: 95, mat: hillGreen },
    { x: 0, y: 122, z: 75, rx: 120, ry: 96, rz: 82, mat: basaltCliff },
    { x: 115, y: 130, z: 25, rx: 100, ry: 85, rz: 90, mat: hillGreen },
    { x: -82, y: 108, z: -72, rx: 64, ry: 55, rz: 95, mat: hillGreen },
    { x: 88, y: 102, z: -80, rx: 64, ry: 52, rz: 95, mat: hillGreen },
    { x: -92, y: 74, z: -200, rx: 62, ry: 48, rz: 92, mat: hillGreen },
    { x: 96, y: 70, z: -210, rx: 62, ry: 46, rz: 92, mat: hillGreen },
  ];

  ridgeBlocks.forEach((b) => {
    const geom = new THREE.DodecahedronGeometry(1, 1);
    const m = new THREE.Mesh(geom, b.mat);
    m.scale.set(b.rx, b.ry, b.rz);
    m.position.set(b.x, b.y, b.z);
    group.add(m);
  });

  // Belfast Castle (Scottish Baronial sandstone castle perched on Cave Hill's left slope overlooking Stage 1!)
  const castle = new THREE.Group();
  castle.position.set(-44, 144, -74);
  castle.rotation.y = 0.45;

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(36, 34, 28), basaltCliff);
  terrace.position.y = -17;
  castle.add(terrace);

  const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(24, 15, 16), castleStone);
  mainKeep.position.y = 7.5;
  castle.add(mainKeep);

  const pitchedRoof = new THREE.Mesh(new THREE.ConeGeometry(16, 7, 4), slateMat);
  pitchedRoof.position.y = 18.5;
  pitchedRoof.rotation.y = Math.PI * 0.25;
  castle.add(pitchedRoof);

  [[-12, 8, 22], [12, 8, 19], [-12, -8, 18], [12, -8, 25]].forEach(([tx, tz, th]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, th, 10), castleStone);
    t.position.set(tx, th * 0.5, tz);
    castle.add(t);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7.5, 10), slateMat);
    cone.position.set(tx, th + 3.6, tz);
    castle.add(cone);
  });

  group.add(castle);

  return group;
}

/**
 * STAGE 2 LANDMARKS: Victoria Square Glass Dome, Europa Hotel, and Belfast Cultural Mural!
 */
function createVictoriaAndMural(textures) {
  const group = new THREE.Group();

  // 1. Victoria Square Glass Dome (Stage 2 left, rising on terraced city block right beside Ramp 2A/2B)
  const vsGroup = new THREE.Group();
  vsGroup.position.set(-48, 92, -216);
  const vsBase = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 22, 32, 20),
    new THREE.MeshStandardMaterial({ map: textures.limestone, roughness: 0.7 })
  );
  vsBase.position.y = 16;
  vsGroup.add(vsBase);

  const vsGlass = new THREE.Mesh(
    new THREE.SphereGeometry(16.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      emissive: 0x1d5d82,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.78,
      metalness: 0.5,
      roughness: 0.15,
    })
  );
  vsGlass.position.y = 32;
  vsGroup.add(vsGlass);

  const vsWire = new THREE.Mesh(
    new THREE.SphereGeometry(16.75, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({ color: 0xe6f6ff, wireframe: true })
  );
  vsWire.position.y = 32;
  vsGroup.add(vsWire);
  group.add(vsGroup);

  // 2. Europa Hotel silhouette (Stage 2 right)
  const europa = new THREE.Mesh(
    new THREE.BoxGeometry(20, 74, 30),
    new THREE.MeshStandardMaterial({ color: 0x1e2c42, roughness: 0.5, metalness: 0.4 })
  );
  europa.position.set(62, 102, -198);
  group.add(europa);

  // 3. Illuminated Belfast Cultural Mural Wall (Stage 2 right, angled squarely toward approaching surfer!)
  const muralGroup = new THREE.Group();
  muralGroup.position.set(42, 114, -278);
  muralGroup.rotation.y = 0.56;
  const wallBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 24, 48),
    new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.85 })
  );
  muralGroup.add(wallBack);

  const muralMat = new THREE.MeshStandardMaterial({
    map: textures.belfastMural,
    emissive: 0xffffff,
    emissiveMap: textures.belfastMural,
    emissiveIntensity: 0.38,
    roughness: 0.55,
  });

  const muralFront = new THREE.Mesh(new THREE.PlaneGeometry(46, 22), muralMat);
  muralFront.position.set(-1.35, 0, 0);
  muralFront.rotation.y = -Math.PI * 0.5;
  muralGroup.add(muralFront);

  const muralBack = new THREE.Mesh(new THREE.PlaneGeometry(46, 22), muralMat);
  muralBack.position.set(1.35, 0, 0);
  muralBack.rotation.y = Math.PI * 0.5;
  muralGroup.add(muralBack);

  group.add(muralGroup);

  return group;
}

/**
 * STAGE 3 LANDMARK: Belfast City Hall (Portland limestone + grand verdigris copper dome!)
 */
function createCityHall(textures) {
  const group = new THREE.Group();
  // Positioned so you soar right past its grand green copper dome on the Stage 3 Big-Air jump!
  group.position.set(-48, 48, -425);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.limestone,
    roughness: 0.72,
  });
  const domeMat = new THREE.MeshStandardMaterial({
    map: textures.copperDome,
    roughness: 0.42,
    metalness: 0.35,
  });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x2d5e3b, roughness: 0.92 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c44e, metalness: 0.7, roughness: 0.3 });

  // Donegall Square manicured green grounds & deep plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(74, 48, 98), new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.9 }));
  plinth.position.set(6, -24, 0);
  group.add(plinth);

  const square = new THREE.Mesh(new THREE.BoxGeometry(74, 3, 98), lawnMat);
  square.position.set(6, 1.5, 0);
  group.add(square);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(44, 22, 74), stoneMat);
  mainBody.position.set(0, 14, 0);
  group.add(mainBody);

  const portico = new THREE.Mesh(new THREE.BoxGeometry(8, 19, 26), stoneMat);
  portico.position.set(24, 12.5, 0);
  group.add(portico);

  for (let z = -10; z <= 10; z += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 15, 10), stoneMat);
    col.position.set(28.2, 10.5, z);
    group.add(col);
  }

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 13.5, 13, 24), stoneMat);
  drum.position.set(2, 31, 0);
  group.add(drum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12.6, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    domeMat
  );
  dome.position.set(2, 37, 0);
  group.add(dome);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 6, 12), stoneMat);
  lantern.position.set(2, 51, 0);
  group.add(lantern);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
  cap.position.set(2, 54, 0);
  group.add(cap);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.8, 8), goldMat);
  finial.position.set(2, 58.2, 0);
  group.add(finial);

  [[-18, -32], [18, -32], [-18, 32], [18, 32]].forEach(([cx, cz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 8, 14), stoneMat);
    tower.position.set(cx, 28, cz);
    group.add(tower);
    const smallDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      domeMat
    );
    smallDome.position.set(cx, 32, cz);
    group.add(smallDome);
  });

  return group;
}

/**
 * STAGE 4 LANDMARKS: Leaning Albert Memorial Clock Tower & Cathedral Quarter Festoon Lights!
 */
function createAlbertClockAndCathedralQuarter(textures) {
  const group = new THREE.Group();

  // Albert Memorial Clock Tower (glowing clock dials right inside the Stage 4 switchback!)
  const clock = new THREE.Group();
  clock.position.set(-32, 26, -592);
  clock.rotation.z = -0.045; // Famous Belfast lean!

  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.sandstone, roughness: 0.82 });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x26313a, roughness: 0.65 });
  const dialMat = new THREE.MeshStandardMaterial({
    map: textures.clockFace,
    emissive: 0xffe49e,
    emissiveIntensity: 0.48,
    roughness: 0.35,
  });

  const subBase = new THREE.Mesh(new THREE.BoxGeometry(12, 28, 12), stoneMat);
  subBase.position.y = -14;
  clock.add(subBase);

  const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11, 10.5), stoneMat);
  base.position.y = 5.5;
  clock.add(base);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.2, 24, 8.2), stoneMat);
  shaft.position.y = 23;
  clock.add(shaft);

  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(9.0, 8.2, 9.0), stoneMat);
  clockBox.position.y = 38;
  clock.add(clockBox);

  [
    [0, 38, 4.6, 0],
    [0, 38, -4.6, Math.PI],
    [4.6, 38, 0, Math.PI * 0.5],
    [-4.6, 38, 0, -Math.PI * 0.5],
  ].forEach(([dx, dy, dz, ry]) => {
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), dialMat);
    dial.position.set(dx, dy, dz);
    dial.rotation.y = ry;
    clock.add(dial);
  });

  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.6, 15, 4), darkRoofMat);
  spire.position.y = 49.5;
  spire.rotation.y = Math.PI * 0.25;
  clock.add(spire);
  group.add(clock);

  // Red-brick Cathedral Quarter pub terraces & overhead warm festoon string lights!
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.belfastBrick, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x232930, roughness: 0.75 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });

  const buildings = [
    { x: -46, y: 46, z: -545, w: 18, h: 52, d: 30 },
    { x: 46, y: 46, z: -555, w: 20, h: 52, d: 34 },
    { x: 46, y: 38, z: -618, w: 20, h: 48, d: 34 },
    { x: -46, y: 34, z: -648, w: 20, h: 44, d: 28 },
  ];
  buildings.forEach((b) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), brickMat);
    mesh.position.set(b.x, b.y, b.z);
    group.add(mesh);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 1.4, b.d + 0.8), roofMat);
    roof.position.set(b.x, b.y + b.h * 0.5 + 0.7, b.z);
    group.add(roof);
  });

  // Festoon string lights stepping down with the Stage 4 switchback!
  const festoons = [
    { z: -545, y: 80 },
    { z: -572, y: 74 },
    { z: -600, y: 67 },
    { z: -628, y: 62 },
    { z: -658, y: 58 },
  ];
  festoons.forEach(({ z, y: baseY }) => {
    const pts = [];
    const bulbs = 11;
    for (let i = 0; i <= bulbs; i++) {
      const t = i / bulbs;
      const x = -22 + t * 56;
      const sag = Math.sin(t * Math.PI) * 3.5;
      const y = baseY - sag;
      pts.push(new THREE.Vector3(x, y, z));
      if (i > 0 && i < bulbs) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), bulbMat);
        bulb.position.set(x, y - 0.25, z);
        group.add(bulb);
      }
    }
    const wireGeom = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(wireGeom, wireMat));
  });

  return group;
}

/**
 * STAGE 5 LANDMARKS: The Big Fish (Salmon of Knowledge), Obel Tower & Lagan Weir!
 */
function createBigFishAndObel(textures) {
  const group = new THREE.Group();

  // 1. The Big Fish (Salmon of Knowledge) on Donegall Quay promontory — head facing surfer (+Z), flared tail at -Z!
  const fish = new THREE.Group();
  fish.position.set(-34, 18, -782);
  fish.rotation.y = 0.58;

  const fishMat = new THREE.MeshStandardMaterial({
    map: textures.bigFishMosaic,
    roughness: 0.28,
    metalness: 0.15,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x2a74b8,
    roughness: 0.35,
    metalness: 0.2,
  });

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(14, 24, 26),
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 })
  );
  plinth.position.set(0, -13, 0);
  fish.add(plinth);

  const body = new THREE.Mesh(new THREE.SphereGeometry(4.6, 22, 16), fishMat);
  body.scale.set(0.68, 1.0, 2.55);
  body.position.set(0, 4.6, 0);
  body.rotation.x = -0.14;
  fish.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(4.0, 6.2, 4), finMat);
  tail.scale.set(0.24, 1, 1);
  tail.position.set(0, 3.4, -12.4);
  tail.rotation.x = Math.PI * 0.52;
  fish.add(tail);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.6, 4), finMat);
  dorsal.scale.set(0.26, 1, 1.5);
  dorsal.position.set(0, 9.2, -0.8);
  dorsal.rotation.x = -0.45;
  fish.add(dorsal);

  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.4, 4), finMat);
    pec.scale.set(0.25, 1, 1.1);
    pec.position.set(side * 2.8, 3.6, 2.8);
    pec.rotation.set(-0.6, side * 0.25, -side * 0.95);
    fish.add(pec);
  });

  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf6f9fc });
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x0f1a28 });
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), eyeWhiteMat);
    eye.position.set(side * 2.2, 6.6, 7.4);
    fish.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), eyePupilMat);
    pupil.position.set(side * 2.55, 6.62, 7.68);
    fish.add(pupil);
  });

  group.add(fish);

  // 2. Obel Tower (tallest glass skyscraper in Belfast on the Lagan waterfront!)
  const glassMat = new THREE.MeshStandardMaterial({
    map: textures.glassTower,
    metalness: 0.65,
    roughness: 0.18,
  });
  const obel = new THREE.Mesh(new THREE.BoxGeometry(18, 92, 24), glassMat);
  obel.position.set(58, 40, -762);
  group.add(obel);

  // 3. Lagan Weir crossing below Stage 5
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x383e47, roughness: 0.9 });
  for (let x = -46; x <= 56; x += 18) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.5, 10, 9), quayMat);
    pier.position.set(x, -3, -795);
    group.add(pier);
  }
  const weirDeck = new THREE.Mesh(new THREE.BoxGeometry(116, 1.6, 5), quayMat);
  weirDeck.position.set(6, 0.5, -795);
  group.add(weirDeck);

  return group;
}

/**
 * STAGE 6 & FINISH LANDMARKS: Samson & Goliath Cranes + Titanic Belfast!
 */
function createHWCranesAndTitanic(textures) {
  const group = new THREE.Group();

  // --- Samson & Goliath (Iconic yellow Harland & Wolff gantry cranes straddling Stage 6!) ---
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xf2b519,
    roughness: 0.45,
    metalness: 0.35,
  });
  const beamSideMat = new THREE.MeshStandardMaterial({
    map: textures.hwBeam,
    roughness: 0.42,
    metalness: 0.32,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x222933,
    roughness: 0.6,
    metalness: 0.5,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const makeCrane = (x, z, span, height, yaw = 0, name = 'Samson') => {
    const crane = new THREE.Group();
    crane.position.set(x, -4, z);
    crane.rotation.y = yaw;

    const beamLength = span + 28;
    const beamH = 9.0;
    const beamD = 5.5;
    const beamMats = [yellowMat, yellowMat, yellowMat, yellowMat, beamSideMat, beamSideMat];
    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(beamLength, beamH, beamD), beamMats);
    mainBeam.position.set(0, height, 0);
    mainBeam.castShadow = true;
    crane.add(mainBeam);

    const trolley = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 6.2), darkSteel);
    trolley.position.set(name === 'Samson' ? -15 : 16, height - 5.4, 0);
    crane.add(trolley);

    const legHalfSpan = span * 0.5;
    [-1, 1].forEach((side) => {
      const legX = side * legHalfSpan;
      [-1, 1].forEach((fb) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(3.4, height * 1.04, 2.8), yellowMat);
        strut.position.set(legX, height * 0.5, fb * 8.5);
        strut.rotation.x = fb * 0.14;
        strut.castShadow = true;
        crane.add(strut);
      });
      for (let y = 18; y < height - 10; y += 22) {
        const spread = (1 - y / height) * 16 + 4;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.0, spread), yellowMat);
        brace.position.set(legX, y, 0);
        crane.add(brace);
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(7.5, 6, 28), darkSteel);
      base.position.set(legX, 3, 0);
      crane.add(base);
    });

    [-beamLength * 0.46, 0, beamLength * 0.46].forEach((bx) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), beaconMat);
      b.position.set(bx, height + beamH * 0.5 + 1.2, 0);
      crane.add(b);
    });

    return crane;
  };

  // Samson & Goliath framing your final Stage 6 slalom & slingshot into Titanic Quarter!
  group.add(makeCrane(2, -932, 98, 98, 0.08, 'Samson'));
  group.add(makeCrane(10, -1012, 94, 88, -0.08, 'Goliath'));

  // --- Titanic Belfast (shimmering 4-prow silver hull monument framing the Finish Slipway!) ---
  const titanic = new THREE.Group();
  titanic.position.set(-46, -4, -1072);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.titanicHull,
    metalness: 0.72,
    roughness: 0.24,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.8 });

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(64, 4, 68), plinthMat);
  plaza.position.set(0, 2, 0);
  titanic.add(plaza);

  const core = new THREE.Mesh(new THREE.BoxGeometry(20, 36, 20), hullMat);
  core.position.set(0, 22, 0);
  titanic.add(core);

  [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((angle) => {
    const wing = new THREE.Group();
    wing.rotation.y = angle + Math.PI * 0.25;
    const prowShape = new THREE.Shape();
    prowShape.moveTo(-7, 0);
    prowShape.lineTo(7, 0);
    prowShape.lineTo(0, 20);
    prowShape.closePath();
    const geom = new THREE.ExtrudeGeometry(prowShape, { depth: 38, bevelEnabled: false });
    geom.rotateX(-Math.PI * 0.5);
    const prowMesh = new THREE.Mesh(geom, hullMat);
    prowMesh.position.set(0, 4, -5);
    prowMesh.rotation.x = -0.14;
    prowMesh.castShadow = true;
    wing.add(prowMesh);
    titanic.add(wing);
  });

  const glowBand = new THREE.Mesh(
    new THREE.BoxGeometry(30, 5.5, 30),
    new THREE.MeshBasicMaterial({ color: 0xffe0a3 })
  );
  glowBand.position.set(0, 6.8, 0);
  titanic.add(glowBand);

  group.add(titanic);

  return group;
}

/**
 * Background Belfast skyline & River Lagan embankments
 */
function createCityBackdrop(textures) {
  const group = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.belfastBrick, roughness: 0.85 });
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x383e47, roughness: 0.9 });

  const leftQuay = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 1260), quayMat);
  leftQuay.position.set(-86, -5.5, -560);
  group.add(leftQuay);

  const rightQuay = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 1260), quayMat);
  rightQuay.position.set(96, -5.5, -560);
  group.add(rightQuay);

  // Scattered Belfast skyline terraces stepping gently down from hills to harbour
  const fillerCoords = [
    [-82, -330, 24, 52, 34], [88, -335, 24, 54, 34],
    [-84, -475, 24, 42, 32], [90, -470, 26, 44, 34],
    [-82, -700, 22, 26, 30], [88, -695, 24, 28, 32],
    [-84, -885, 24, 20, 32], [92, -880, 24, 22, 34],
  ];
  fillerCoords.forEach(([x, z, w, h, d]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    b.position.set(x, h * 0.5 - 3, z);
    group.add(b);
  });

  return group;
}

function createBoostRingVisual(pos, radius, colorHex) {
  const g = new THREE.Group();
  g.position.copy(pos);

  const ringMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.36, 12, 32), ringMat);
  g.add(torus);

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(radius - 0.3, 24),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    })
  );
  g.add(innerDisc);

  return g;
}

/**
 * Main map builder: Strictly downhill 6-stage surf descent from Cave Hill (152m) to Titanic Quarter (4m)!
 */
export function buildBelfastMap(scene, textures) {
  const colliders = [];
  const zones = [];
  const boosters = [];
  const animatedRings = [];

  const rampMaterials = {
    gold: new THREE.MeshStandardMaterial({ map: textures.rampGold, roughness: 0.34, metalness: 0.42 }),
    cyan: new THREE.MeshStandardMaterial({ map: textures.rampCyan, roughness: 0.34, metalness: 0.42 }),
    emerald: new THREE.MeshStandardMaterial({ map: textures.rampEmerald, roughness: 0.34, metalness: 0.42 }),
    coral: new THREE.MeshStandardMaterial({ map: textures.rampCoral, roughness: 0.34, metalness: 0.42 }),
  };

  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.slipwayDeck,
    roughness: 0.65,
    metalness: 0.2,
  });

  const addPlatform = ({ min, max, zoneType = null, stageId = 0, label = '', sub = '', color = '#f4b81b' }) => {
    const minV = new THREE.Vector3(...min);
    const maxV = new THREE.Vector3(...max);
    colliders.push(createBoxCollider(minV, maxV, `plat_${stageId}`));

    const sx = maxV.x - minV.x;
    const sy = maxV.y - minV.y;
    const sz = maxV.z - minV.z;
    const cx = (minV.x + maxV.x) * 0.5;
    const cy = (minV.y + maxV.y) * 0.5;
    const cz = (minV.z + maxV.z) * 0.5;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), deckMat);
    mesh.position.set(cx, cy, cz);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);

    const trimCol = new THREE.Color(color);
    const trimMat = new THREE.MeshBasicMaterial({ color: trimCol });
    const topY = maxV.y + 0.04;
    const frontEdge = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.14, 0.35), trimMat);
    frontEdge.position.set(cx, topY, minV.z + 0.2);
    scene.add(frontEdge);

    const backEdge = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.14, 0.35), trimMat);
    backEdge.position.set(cx, topY, maxV.z - 0.2);
    scene.add(backEdge);

    // Structural support pylons descending cleanly below deck
    const pylonH = Math.min(maxV.y + 8, 90);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.8 });
    [[-sx * 0.38, -sz * 0.38], [sx * 0.38, -sz * 0.38], [-sx * 0.38, sz * 0.38], [sx * 0.38, sz * 0.38]].forEach(
      ([ox, oz]) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, pylonH, 1.2), pylonMat);
        p.position.set(cx + ox, maxV.y - pylonH * 0.5 - sy, cz + oz);
        scene.add(p);
      }
    );

    if (zoneType) {
      zones.push({
        type: zoneType,
        stageId,
        min: new THREE.Vector3(minV.x, maxV.y, minV.z),
        max: new THREE.Vector3(maxV.x, maxV.y + 9.0, maxV.z),
      });

      const zoneMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.4, 3.6, sz - 0.4),
        new THREE.MeshBasicMaterial({
          color: trimCol,
          transparent: true,
          opacity: zoneType === 'finish' ? 0.22 : 0.11,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      zoneMesh.position.set(cx, maxV.y + 1.8, cz);
      scene.add(zoneMesh);
    }

    if (label) {
      const sign = createStageSign(label, sub, color);
      sign.position.set(cx, maxV.y + 6.4, minV.z + 0.5);
      scene.add(sign);
    }
  };

  const addRamp = (cfg, style = 'gold', edgeColor = 0xf4b81b) => {
    const collider = createRampCollider(cfg);
    colliders.push(collider);
    const mesh = buildRampMesh(cfg, rampMaterials[style], edgeColor);
    scene.add(mesh);
  };

  /**
   * Place a ramp by its exact FRONT RIDGE ENTRY point (entryX, entryY, entryZ)
   * so angled/yawed ramps always align precisely with platforms and air-strafe exits!
   */
  const addRampFromEntry = (
    { entry, yaw = 0, pitch = 0, length = 48, halfWidth = 7.2, height = 8.2, side = 'both', id = '' },
    style = 'gold',
    edgeColor = 0xf4b81b
  ) => {
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    // In local space, the front top ridge sits at (ridgeX, height, +length/2)
    const ridgeX = side === 'right' ? -0.35 : side === 'left' ? 0.35 : 0;
    const localEntry = new THREE.Vector3(ridgeX, height, length * 0.5).applyQuaternion(quat);
    const center = new THREE.Vector3(entry[0], entry[1], entry[2]).sub(localEntry);
    addRamp({ center, yaw, pitch, length, halfWidth, height, side, id }, style, edgeColor);
  };

  const addBooster = ({ pos, radius = 10.5, launchY = 7.5, minForward = 32, dirX = 0, dirZ = -1, color = 0x38d9f5 }) => {
    const vPos = new THREE.Vector3(...pos);
    boosters.push({
      mode: 'launch',
      min: new THREE.Vector3(vPos.x - radius, vPos.y - radius, vPos.z - 4.0),
      max: new THREE.Vector3(vPos.x + radius, vPos.y + radius, vPos.z + 4.0),
      launchY,
      minForward,
      dirX,
      dirZ,
      cooldown: 0.45,
    });
    const visual = createBoostRingVisual(vPos, radius, color);
    scene.add(visual);
    animatedRings.push(visual);
  };

  // =========================================================================
  // STAGE 1: CAVE HILL WARM-UP (Y: 162m -> 134m, Z: +8 to -142)
  // =========================================================================
  addPlatform({
    min: [-10, 160, -10],
    max: [10, 162, 8],
    zoneType: 'start',
    stageId: 1,
    label: 'START • CAVE HILL SUMMIT',
    sub: 'Warm-up carve downhill past Belfast Castle!',
    color: '#f4d35e',
  });

  // Ramp 1A: Starts right off Start Platform at (0, 161.2, -11.5), carves gently left -> exits around (-3.8, 154, -59)
  addRampFromEntry({
    entry: [0, 161.2, -11.5],
    yaw: 0.08,
    pitch: -0.15,
    length: 48,
    halfWidth: 7.8,
    height: 8.6,
    side: 'both',
    id: 'r1a',
  }, 'gold', 0xf4d35e);

  // Clean 10m diagonal transfer right onto Ramp 1B -> exits around (+9.5, 145, -119)
  addRampFromEntry({
    entry: [-0.5, 151.0, -69],
    yaw: -0.16,
    pitch: -0.11,
    length: 52,
    halfWidth: 7.6,
    height: 8.5,
    side: 'both',
    id: 'r1b',
  }, 'gold', 0xf4d35e);

  // =========================================================================
  // STAGE 2: VICTORIA SQUARE DIAGONAL S-TRANSFER (Y: 134m -> 104m, Z: -138 to -304)
  // =========================================================================
  addPlatform({
    min: [2, 132, -166],
    max: [22, 134, -138],
    zoneType: 'stage',
    stageId: 2,
    label: 'STAGE 2 • VICTORIA SQUARE',
    sub: 'Carve hard left, then bank right past the Mural!',
    color: '#ff7b54',
  });

  // Ramp 2A: Sharp 14° dive left toward Victoria Square Dome -> exits around (0.2, 126, -214)
  addRampFromEntry({
    entry: [12, 133.2, -167.5],
    yaw: 0.25,
    pitch: -0.15,
    length: 48,
    halfWidth: 7.2,
    height: 8.2,
    side: 'both',
    id: 'r2a',
  }, 'coral', 0xff7b54);

  // 19m diagonal air-strafe onto angled catch bank carving hard back right past the Belfast Mural!
  addRampFromEntry({
    entry: [-10.0, 118.5, -234],
    yaw: -0.24,
    pitch: -0.10,
    length: 56,
    halfWidth: 7.6,
    height: 8.4,
    side: 'both',
    id: 'r2b',
  }, 'coral', 0xff7b54);

  // =========================================================================
  // STAGE 3: BELFAST CITY HALL — BIG-AIR LAUNCH (Y: 104m -> 74m, Z: -304 to -486)
  // =========================================================================
  addPlatform({
    min: [0, 102, -328],
    max: [22, 104, -304],
    zoneType: 'stage',
    stageId: 3,
    label: 'STAGE 3 • CITY HALL BIG AIR',
    sub: 'Build speed & launch across the 32m dome chasm!',
    color: '#45e0a8',
  });

  // Ramp 3A: Steep downhill speed-builder -> exits around (+3.4, 95, -377)
  addRampFromEntry({
    entry: [11, 103.2, -329.5],
    yaw: 0.16,
    pitch: -0.17,
    length: 48,
    halfWidth: 7.0,
    height: 8.2,
    side: 'both',
    id: 'r3a',
  }, 'emerald', 0x45e0a8);

  // Big-Air Kicker Ring right at the end of Ramp 3A — flings you across a 32m chasm past City Hall Dome!
  addBooster({
    pos: [2, 92.5, -384],
    radius: 9.5,
    launchY: 11.5,
    minForward: 35,
    dirX: -0.26,
    dirZ: -0.96,
    color: 0x45e0a8,
  });

  // Catch Ramp 3B across the 32m gap, banking right toward Albert Clock -> exits around (+6, 84.5, -468)
  addRampFromEntry({
    entry: [-9.5, 92.0, -418],
    yaw: -0.24,
    pitch: -0.09,
    length: 56,
    halfWidth: 7.6,
    height: 8.4,
    side: 'both',
    id: 'r3b',
  }, 'emerald', 0x45e0a8);

  // =========================================================================
  // STAGE 4: ALBERT CLOCK TECHNICAL SWITCHBACK (Y: 74m -> 44m, Z: -486 to -650)
  // =========================================================================
  addPlatform({
    min: [-2, 72, -510],
    max: [20, 74, -486],
    zoneType: 'stage',
    stageId: 4,
    label: 'STAGE 4 • ALBERT SWITCHBACK',
    sub: 'Left bank (D) turning right -> Right bank (A) turning left!',
    color: '#ff9f43',
  });

  // Ramp 4A: True bobsled outer bank! Single-sided LEFT slope (hold D!) curving RIGHT -> exits around (+23, 66, -558)
  addRampFromEntry({
    entry: [10, 73.2, -511.5],
    yaw: -0.26,
    pitch: -0.15,
    length: 48,
    halfWidth: 7.6,
    height: 8.4,
    side: 'left',
    id: 'r4a',
  }, 'gold', 0xff9f43);

  // 19m diagonal air-strafe onto outer RIGHT bank (hold A!) curving sharply LEFT toward Stage 5!
  addRampFromEntry({
    entry: [16.5, 56.5, -575],
    yaw: 0.26,
    pitch: -0.04,
    length: 58,
    halfWidth: 7.8,
    height: 8.4,
    side: 'right',
    id: 'r4b',
  }, 'gold', 0xff9f43);

  // =========================================================================
  // STAGE 5: RIVER LAGAN & BIG FISH DOUBLE-GAP (Y: 41m -> 14m, Z: -644 to -844)
  // =========================================================================
  addPlatform({
    min: [0, 39, -670],
    max: [22, 41, -644],
    zoneType: 'stage',
    stageId: 5,
    label: 'STAGE 5 • LAGAN DOUBLE-GAP',
    sub: 'Two diagonal river jumps past The Big Fish!',
    color: '#38d9f5',
  });

  // Ramp 5A: Fast diagonal dive left across the Lagan -> exits around (+0.6, 34, -714)
  addRampFromEntry({
    entry: [11, 40.2, -671.5],
    yaw: 0.24,
    pitch: -0.15,
    length: 44,
    halfWidth: 6.8,
    height: 8.0,
    side: 'both',
    id: 'r5a',
  }, 'cyan', 0x38d9f5);

  // Ramp 5B: Diagonal river jump onto mid-river island ramp skimming right past The Big Fish -> exits around (+5.7, 27, -774)
  addRampFromEntry({
    entry: [-4.5, 30.2, -733],
    yaw: -0.25,
    pitch: -0.07,
    length: 42,
    halfWidth: 7.0,
    height: 8.0,
    side: 'both',
    id: 'r5b',
  }, 'cyan', 0x38d9f5);

  // Ramp 5C: Crisp 9m transfer after The Big Fish -> glides cleanly onto Stage 6 deck!
  addRampFromEntry({
    entry: [7.0, 22.8, -783],
    yaw: 0.0,
    pitch: -0.06,
    length: 46,
    halfWidth: 7.4,
    height: 8.2,
    side: 'both',
    id: 'r5c',
  }, 'cyan', 0x38d9f5);

  // =========================================================================
  // STAGE 6: SAMSON & GOLIATH FINAL GAUNTLET (Y: 14m -> 4m, Z: -840 to -1088)
  // =========================================================================
  addPlatform({
    min: [-2, 12, -868],
    max: [20, 14, -840],
    zoneType: 'stage',
    stageId: 6,
    label: 'STAGE 6 • SAMSON & GOLIATH',
    sub: 'Slingshot 34m under the H&W cranes to Titanic Belfast!',
    color: '#f4b81b',
  });

  // Ramp 6A: Steep angled dive left under Samson crane -> exits around (-1.0, 10, -917)
  addRampFromEntry({
    entry: [9, 13.2, -869.5],
    yaw: 0.22,
    pitch: -0.08,
    length: 48,
    halfWidth: 7.0,
    height: 8.0,
    side: 'both',
    id: 'r6a',
  }, 'gold', 0xf4b81b);

  // Diagonal Shipyard Slingshot Ring: hurls you 34m diagonally right under Goliath!
  addBooster({
    pos: [-2, 11.0, -926],
    radius: 9.5,
    launchY: 12.8,
    minForward: 36,
    dirX: 0.34,
    dirZ: -0.94,
    color: 0xf4b81b,
  });

  // Catch Ramp 6B across the huge 34m chasm, carving straight under Goliath into Titanic Finish!
  addRampFromEntry({
    entry: [9.5, 11.5, -962],
    yaw: -0.14,
    pitch: -0.03,
    length: 50,
    halfWidth: 7.2,
    height: 8.2,
    side: 'both',
    id: 'r6b',
  }, 'gold', 0xf4b81b);

  // FINISH PLATFORM: TITANIC QUARTER SLIPWAY (Sea Level Waterfront!)
  addPlatform({
    min: [-12, 1, -1088],
    max: [36, 4, -1024],
    zoneType: 'finish',
    stageId: 7,
    label: '🏁 FINISH • TITANIC QUARTER',
    sub: 'MAP COMPLETE! Turn around to see the full descent • Press R to race again',
    color: '#ffd700',
  });

  // Solid waterfront dock walls & golden Finish Entry Arch so speedrunners never overshoot into the Lough!
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.85 });
  const goldRailMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0x6b5200,
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.25,
  });

  const addFinishBarrier = (minArr, maxArr, mat = wallMat) => {
    const minV = new THREE.Vector3(...minArr);
    const maxV = new THREE.Vector3(...maxArr);
    colliders.push(createBoxCollider(minV, maxV, 'finish_barrier'));
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(maxV.x - minV.x, maxV.y - minV.y, maxV.z - minV.z),
      mat
    );
    m.position.set(
      (minV.x + maxV.x) * 0.5,
      (minV.y + maxV.y) * 0.5,
      (minV.z + maxV.z) * 0.5
    );
    scene.add(m);
  };

  addFinishBarrier([-12, 4, -1090], [36, 16, -1087.2], wallMat);
  addFinishBarrier([-12.8, 4, -1088], [-11.2, 10, -1030], wallMat);
  addFinishBarrier([35.2, 4, -1088], [36.8, 10, -1030], wallMat);

  const archLeft = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 1.4), goldRailMat);
  archLeft.position.set(-2, 10, -1032);
  scene.add(archLeft);
  const archRight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 1.4), goldRailMat);
  archRight.position.set(26, 10, -1032);
  scene.add(archRight);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(29.4, 1.4, 1.4), goldRailMat);
  archTop.position.set(12, 16, -1032);
  scene.add(archTop);

  // Floating directional guide beacons marking the diagonal air-strafe lines!
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf4b81b, transparent: true, opacity: 0.78 });
  const guideCoords = [
    [-2, 152, -68], [12, 140, -134],
    [-2, 124, -225], [10, 110, -295],
    [-4, 95, -400], [8, 80, -478],
    [22, 64, -568], [12, 50, -642],
    [-2, 35, -728], [8, 25, -786], [9, 21, -844],
    [4, 15, -944], [14, 9, -1022],
  ];
  guideCoords.forEach(([gx, gy, gz]) => {
    const chev = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), beaconMat);
    chev.position.set(gx, gy, gz);
    chev.scale.set(1.2, 0.7, 2.0);
    scene.add(chev);
  });

  // =========================================================================
  // RIVER LAGAN / BELFAST LOUGH WATER SURFACE & ALL LANDMARKS
  // =========================================================================
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x194766,
    roughness: 0.22,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2400), waterMat);
  water.rotation.x = -Math.PI * 0.5;
  water.position.set(0, -6.0, -580);
  water.receiveShadow = true;
  scene.add(water);

  scene.add(createCaveHillAndCastle(textures));
  scene.add(createVictoriaAndMural(textures));
  scene.add(createCityHall(textures));
  scene.add(createAlbertClockAndCathedralQuarter(textures));
  scene.add(createBigFishAndObel(textures));
  scene.add(createHWCranesAndTitanic(textures));
  scene.add(createCityBackdrop(textures));

  // Belfast Drizzle rain particles
  const rainCount = 1600;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 90;
    rainPositions[i * 3 + 1] = Math.random() * 60;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xc8ddf2,
    size: 0.22,
    transparent: true,
    opacity: 0.55,
  });
  const rainPoints = new THREE.Points(rainGeom, rainMat);
  rainPoints.visible = false;
  scene.add(rainPoints);

  return {
    colliders,
    zones,
    boosters,
    water,
    waterMat,
    animatedRings,
    rainPoints,
    waterY: -5.5,
  };
}
