import * as THREE from '../vendor/three.module.js';
import { createRampCollider, createBoxCollider } from './physics.js';

export const STAGE_INFO = [
  {
    id: 1,
    name: 'Titanic Slipways & H&W Cranes',
    spawn: new THREE.Vector3(0, 32.15, 2),
    yaw: 0,
    accent: '#f4b81b',
  },
  {
    id: 2,
    name: 'River Lagan & The Big Fish',
    spawn: new THREE.Vector3(8, 8.15, -133),
    yaw: 0.06,
    accent: '#38d9f5',
  },
  {
    id: 3,
    name: 'Albert Clock & Cathedral Quarter',
    spawn: new THREE.Vector3(10, 16.15, -301),
    yaw: 0.10,
    accent: '#ff9f43',
  },
  {
    id: 4,
    name: 'Belfast City Hall & Donegall Sq',
    spawn: new THREE.Vector3(16, 7.15, -445),
    yaw: 0.08,
    accent: '#45e0a8',
  },
  {
    id: 5,
    name: 'Victoria Square & Belfast Mural',
    spawn: new THREE.Vector3(18, 9.15, -611),
    yaw: 0.14,
    accent: '#ff7b54',
  },
  {
    id: 6,
    name: "Cave Hill & Napoleon's Nose",
    spawn: new THREE.Vector3(14, 19.15, -781),
    yaw: 0.08,
    accent: '#f4d35e',
  },
];

export const WEATHER_PRESETS = [
  {
    name: 'Golden Hour',
    skyTop: 0x1e3c68,
    skyHorizon: 0xd98a52,
    fogColor: 0x9aa8ba,
    fogDensity: 0.00145,
    sunColor: 0xffc67d,
    sunIntensity: 2.3,
    sunPos: [-180, 145, -380],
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
    fogDensity: 0.0021,
    sunColor: 0xc9d7e6,
    sunIntensity: 1.25,
    sunPos: [-120, 180, -300],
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
    fogDensity: 0.00165,
    sunColor: 0x7ea8e8,
    sunIntensity: 0.75,
    sunPos: [-160, 170, -420],
    hemiSky: 0x2a4575,
    hemiGround: 0x151822,
    hemiIntensity: 0.65,
    waterColor: 0x0b1c2e,
    rain: false,
  },
];

/**
 * Build a visual triangular surf ramp mesh that matches createRampCollider identically.
 */
function buildRampMesh(cfg, material, edgeColor = 0xf4b81b) {
  const { center, yaw = 0, pitch = 0, length = 24, halfWidth = 4.6, height = 5.4, side = 'both' } = cfg;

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
  // Center along Z so it occupies [-length/2, +length/2]
  extrudeGeom.translate(0, 0, -length * 0.5);

  // Clean UVs so chevrons always point along -Z (forward) on both slopes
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

  // Glowing top ridge rail & bottom edge rails for razor-sharp readability at 2000 u/s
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
 * Helper: create a glowing floating holographic zone sign above platforms.
 * Uses a high-res 1024x256 canvas with auto-fit text and proper front/back faces (never clipped or mirrored).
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

  // Dark translucent glass backing
  ctx.fillStyle = 'rgba(10, 16, 26, 0.90)';
  ctx.fillRect(0, 0, w, h);

  // Subtle accent header sheen
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 10, w - 20, h - 20);

  // Crisp border
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Auto-fit main title so it never clips horizontally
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

  // Auto-fit subtitle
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

  // Front face (facing approaching player coming from +Z)
  const front = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  front.position.z = 0.06;
  group.add(front);

  // Back face (rotated 180 deg so text is upright, never mirrored when looking back!)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  back.position.z = -0.06;
  back.rotation.y = Math.PI;
  group.add(back);

  return group;
}

/**
 * Build Samson & Goliath (Iconic Harland & Wolff yellow shipyard gantry cranes)
 */
function createHWCranes(textures) {
  const group = new THREE.Group();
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

  const makeCrane = (x, z, span, height, yaw = 0, name = 'Goliath') => {
    const crane = new THREE.Group();
    crane.position.set(x, -4, z);
    crane.rotation.y = yaw;

    // Massive horizontal girder beam with "H & W" on front & back faces
    const beamLength = span + 28;
    const beamH = 8.5;
    const beamD = 5.5;
    const beamMats = [
      yellowMat,
      yellowMat,
      yellowMat,
      yellowMat,
      beamSideMat,
      beamSideMat,
    ];
    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(beamLength, beamH, beamD), beamMats);
    mainBeam.position.set(0, height, 0);
    mainBeam.castShadow = true;
    crane.add(mainBeam);

    // Trolley & cabin beneath girder
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 6.2), darkSteel);
    trolley.position.set(name === 'Goliath' ? -14 : 16, height - 5.2, 0);
    crane.add(trolley);

    // A-frame angled steel legs on left & right sides
    const legHalfSpan = span * 0.5;
    [-1, 1].forEach((side) => {
      const legX = side * legHalfSpan;
      // Front & back angled struts forming iconic H&W A-frame leg
      [-1, 1].forEach((fb) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(3.2, height * 1.04, 2.8), yellowMat);
        strut.position.set(legX, height * 0.5, fb * 8.5);
        strut.rotation.x = fb * 0.14;
        strut.castShadow = true;
        crane.add(strut);
      });
      // Cross braces along leg
      for (let y = 18; y < height - 10; y += 22) {
        const spread = (1 - y / height) * 16 + 4;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.0, spread), yellowMat);
        brace.position.set(legX, y, 0);
        crane.add(brace);
      }
      // Concrete rail bogie plinth at bottom
      const base = new THREE.Mesh(new THREE.BoxGeometry(7.5, 6, 28), darkSteel);
      base.position.set(legX, 3, 0);
      crane.add(base);
    });

    // Aviation warning beacons on top of crane
    [-beamLength * 0.46, 0, beamLength * 0.46].forEach((bx) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 10), beaconMat);
      b.position.set(bx, height + beamH * 0.5 + 1.2, 0);
      crane.add(b);
    });

    return crane;
  };

  // Goliath straddling Ramp 1A/1B directly overhead!
  group.add(makeCrane(2, -62, 86, 86, 0.04, 'Goliath'));
  // Samson slightly taller, straddling Ramp 1B / Stage 2 approach!
  group.add(makeCrane(14, -118, 92, 96, -0.05, 'Samson'));

  return group;
}

/**
 * Build Titanic Belfast (iconic 4-prow shimmering faceted aluminum hull building)
 */
function createTitanicBelfast(textures) {
  const group = new THREE.Group();
  group.position.set(-46, -4, -18);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.titanicHull,
    metalness: 0.72,
    roughness: 0.24,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x2b3440,
    roughness: 0.8,
  });

  // Slipway concrete plaza
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(64, 4, 68), plinthMat);
  plaza.position.set(0, 2, 0);
  group.add(plaza);

  // Central atrium core
  const core = new THREE.Mesh(new THREE.BoxGeometry(20, 34, 20), hullMat);
  core.position.set(0, 21, 0);
  group.add(core);

  // 4 dramatic outward-cantilevered Titanic ship-prow wings (exact architectural signature!)
  const prowAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  prowAngles.forEach((angle) => {
    const wing = new THREE.Group();
    wing.rotation.y = angle + Math.PI * 0.25;

    // Tapered sharp ship prow geometry using a 4-sided cone/prism
    const prowShape = new THREE.Shape();
    prowShape.moveTo(-7, 0);
    prowShape.lineTo(7, 0);
    prowShape.lineTo(0, 20);
    prowShape.closePath();

    const geom = new THREE.ExtrudeGeometry(prowShape, {
      depth: 36,
      bevelEnabled: false,
    });
    // Stand vertically and tilt prow outward like the real Titanic Belfast hull
    geom.rotateX(-Math.PI * 0.5);
    const prowMesh = new THREE.Mesh(geom, hullMat);
    prowMesh.position.set(0, 4, -5);
    prowMesh.rotation.x = -0.14;
    prowMesh.castShadow = true;
    wing.add(prowMesh);

    group.add(wing);
  });

  // Warm illuminated glass entrance band
  const glowBand = new THREE.Mesh(
    new THREE.BoxGeometry(30, 5.5, 30),
    new THREE.MeshBasicMaterial({ color: 0xffe0a3 })
  );
  glowBand.position.set(0, 6.8, 0);
  group.add(glowBand);

  return group;
}

/**
 * Build The Big Fish (Salmon of Knowledge) on Donegall Quay.
 * Local space: Head at +Z (lifted slightly), Flared tail at -Z, angled toward the approaching surfer.
 */
function createBigFish(textures) {
  const group = new THREE.Group();
  group.position.set(-25, -1.2, -214);
  // 3/4 profile facing toward the surfer approaching from Stage 2 (+X, +Z)
  group.rotation.y = 0.55;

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

  // Plinth on river embankment
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(12, 3, 24),
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 })
  );
  plinth.position.set(0, -2.5, 0);
  group.add(plinth);

  // Sleek salmon body (head at +Z lifted slightly, tail tapering toward -Z)
  const body = new THREE.Mesh(new THREE.SphereGeometry(4.2, 22, 16), fishMat);
  body.scale.set(0.68, 1.0, 2.55);
  body.position.set(0, 4.4, 0);
  body.rotation.x = -0.14;
  group.add(body);

  // Flared tail fin at -Z (narrow cone apex plugs into body at +Z; wide fan flares out at -Z)
  const tail = new THREE.Mesh(new THREE.ConeGeometry(3.8, 5.8, 4), finMat);
  tail.scale.set(0.24, 1, 1);
  tail.position.set(0, 3.3, -11.4);
  tail.rotation.x = Math.PI * 0.52;
  group.add(tail);

  // Swept-back dorsal fin (tilted back toward -Z tail)
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.4, 4), finMat);
  dorsal.scale.set(0.26, 1, 1.5);
  dorsal.position.set(0, 8.6, -0.8);
  dorsal.rotation.x = -0.45;
  group.add(dorsal);

  // Pectoral side fins sweeping gently back toward tail
  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.2, 4), finMat);
    pec.scale.set(0.25, 1, 1.1);
    pec.position.set(side * 2.6, 3.4, 2.6);
    pec.rotation.set(-0.6, side * 0.25, -side * 0.95);
    group.add(pec);
  });

  // Ceramic mosaic eyes on both sides of the head (+Z)
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf6f9fc });
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x0f1a28 });
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), eyeWhiteMat);
    eye.position.set(side * 2.05, 6.2, 6.8);
    group.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), eyePupilMat);
    pupil.position.set(side * 2.38, 6.22, 7.05);
    group.add(pupil);
  });

  return group;
}

/**
 * Build Albert Memorial Clock Tower (famous leaning Belfast clock!)
 */
function createAlbertClock(textures) {
  const group = new THREE.Group();
  group.position.set(-19, -4, -378);
  // Subtle iconic Belfast lean!
  group.rotation.z = -0.045;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    roughness: 0.82,
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({
    color: 0x26313a,
    roughness: 0.65,
  });
  const dialMat = new THREE.MeshStandardMaterial({
    map: textures.clockFace,
    emissive: 0xffe49e,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  // Base pedestal
  const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11, 10.5), stoneMat);
  base.position.y = 5.5;
  group.add(base);

  // Main Gothic shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.2, 24, 8.2), stoneMat);
  shaft.position.y = 23;
  group.add(shaft);

  // Ornate clock housing
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(9.0, 8.2, 9.0), stoneMat);
  clockBox.position.y = 38;
  group.add(clockBox);

  // 4 illuminated clock dials
  const dialOffsets = [
    [0, 38, 4.6, 0],
    [0, 38, -4.6, Math.PI],
    [4.6, 38, 0, Math.PI * 0.5],
    [-4.6, 38, 0, -Math.PI * 0.5],
  ];
  dialOffsets.forEach(([dx, dy, dz, ry]) => {
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), dialMat);
    dial.position.set(dx, dy, dz);
    dial.rotation.y = ry;
    group.add(dial);
  });

  // Spire roof & pinnacle
  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.6, 15, 4), darkRoofMat);
  spire.position.y = 49.5;
  spire.rotation.y = Math.PI * 0.25;
  group.add(spire);

  return group;
}

/**
 * Build Cathedral Quarter pub terraces & overhead warm festoon string lights
 */
function createCathedralQuarter(textures) {
  const group = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.belfastBrick,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x232930, roughness: 0.75 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });

  // Red-brick buildings lining both sides of Stage 3
  const buildings = [
    { x: -34, z: -332, w: 18, h: 24, d: 28 },
    { x: -36, z: -412, w: 20, h: 22, d: 30 },
    { x: 38, z: -338, w: 20, h: 26, d: 32 },
    { x: 40, z: -385, w: 20, h: 23, d: 34 },
    { x: 42, z: -424, w: 18, h: 25, d: 28 },
  ];
  buildings.forEach((b) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), brickMat);
    mesh.position.set(b.x, b.h * 0.5 - 4, b.z);
    group.add(mesh);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 1.4, b.d + 0.8), roofMat);
    roof.position.set(b.x, b.h - 3.4, b.z);
    group.add(roof);
  });

  // Iconic Commercial Court / Duke of York overhead festoon lights arching over ramps!
  const festoonZs = [-330, -352, -374, -398, -420];
  festoonZs.forEach((fz) => {
    const pts = [];
    const bulbs = 11;
    for (let i = 0; i <= bulbs; i++) {
      const t = i / bulbs;
      const x = -24 + t * 56;
      const sag = Math.sin(t * Math.PI) * 3.8;
      const y = 26.5 - sag;
      pts.push(new THREE.Vector3(x, y, fz));
      if (i > 0 && i < bulbs) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), bulbMat);
        bulb.position.set(x, y - 0.25, fz);
        group.add(bulb);
      }
    }
    const wireGeom = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(wireGeom, wireMat));
  });

  return group;
}

/**
 * Build Belfast City Hall (Portland limestone + grand verdigris copper dome!)
 */
function createCityHall(textures) {
  const group = new THREE.Group();
  group.position.set(-38, -4, -530);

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

  // Donegall Square manicured green grounds
  const square = new THREE.Mesh(new THREE.BoxGeometry(74, 3, 98), lawnMat);
  square.position.set(6, 1.5, 0);
  group.add(square);

  // Main classical wings
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(44, 22, 74), stoneMat);
  mainBody.position.set(0, 14, 0);
  group.add(mainBody);

  // Grand east portico facing the surfer
  const portico = new THREE.Mesh(new THREE.BoxGeometry(8, 19, 26), stoneMat);
  portico.position.set(24, 12.5, 0);
  group.add(portico);

  // Portico columns
  for (let z = -10; z <= 10; z += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 15, 10), stoneMat);
    col.position.set(28.2, 10.5, z);
    group.add(col);
  }

  // Central drum + iconic verdigris copper dome!
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 13.5, 13, 24), stoneMat);
  drum.position.set(2, 31, 0);
  group.add(drum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12.6, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    domeMat
  );
  dome.position.set(2, 37, 0);
  group.add(dome);

  // Lantern cupola & golden finial on top of dome
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 6, 12), stoneMat);
  lantern.position.set(2, 51, 0);
  group.add(lantern);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
  cap.position.set(2, 54, 0);
  group.add(cap);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.8, 8), goldMat);
  finial.position.set(2, 58.2, 0);
  group.add(finial);

  // 4 corner Baroque corner domes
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
 * Build Victoria Square Glass Dome, Obel Tower, Europa Hotel, and Belfast Cultural Mural
 */
function createModernBelfastAndMural(textures) {
  const group = new THREE.Group();

  // 1. Obel Tower (tallest building in Belfast overlooking River Lagan)
  const glassMat = new THREE.MeshStandardMaterial({
    map: textures.glassTower,
    metalness: 0.65,
    roughness: 0.18,
  });
  const obel = new THREE.Mesh(new THREE.BoxGeometry(16, 84, 22), glassMat);
  obel.position.set(56, 38, -225);
  group.add(obel);

  // 2. Victoria Square Glass Dome (Stage 5 left)
  const vsGroup = new THREE.Group();
  vsGroup.position.set(-34, -4, -668);
  const vsBase = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 22, 22, 20),
    new THREE.MeshStandardMaterial({ map: textures.limestone, roughness: 0.7 })
  );
  vsBase.position.y = 11;
  vsGroup.add(vsBase);

  const vsGlass = new THREE.Mesh(
    new THREE.SphereGeometry(16, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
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
  vsGlass.position.y = 22;
  vsGroup.add(vsGlass);

  const vsWire = new THREE.Mesh(
    new THREE.SphereGeometry(16.25, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({ color: 0xe6f6ff, wireframe: true })
  );
  vsWire.position.y = 22;
  vsGroup.add(vsWire);
  group.add(vsGroup);

  // 3. Europa Hotel silhouette (Stage 5 right)
  const europa = new THREE.Mesh(
    new THREE.BoxGeometry(20, 56, 30),
    new THREE.MeshStandardMaterial({ color: 0x1e2c42, roughness: 0.5, metalness: 0.4 })
  );
  europa.position.set(62, 24, -660);
  group.add(europa);

  // 4. Illuminated Belfast Cultural Mural Wall (Stage 5 right, angled squarely toward approaching surfer!)
  const muralGroup = new THREE.Group();
  muralGroup.position.set(44, 13, -718);
  muralGroup.rotation.y = 0.58;
  const wallBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 22, 46),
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

  // Main face angled directly toward the surfer approaching from Stage 5 (+Z, -X)
  const muralFront = new THREE.Mesh(new THREE.PlaneGeometry(44, 20), muralMat);
  muralFront.position.set(-1.35, 0, 0);
  muralFront.rotation.y = -Math.PI * 0.5;
  muralGroup.add(muralFront);

  // Back face as well so it still looks finished when viewed from Stage 6 / noclip
  const muralBack = new THREE.Mesh(new THREE.PlaneGeometry(44, 20), muralMat);
  muralBack.position.set(1.35, 0, 0);
  muralBack.rotation.y = Math.PI * 0.5;
  muralGroup.add(muralBack);

  group.add(muralGroup);

  return group;
}

/**
 * Build Cave Hill ("Napoleon's Nose") towering basalt ridge + Belfast Castle!
 */
function createCaveHillAndCastle(textures) {
  const group = new THREE.Group();

  const hillGreen = new THREE.MeshStandardMaterial({ color: 0x2f5334, roughness: 0.95 });
  const basaltCliff = new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.9 });
  const castleStone = new THREE.MeshStandardMaterial({ map: textures.sandstone, roughness: 0.78 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x25303d, roughness: 0.65 });

  // Sweeping Cave Hill ridge rising majestically behind the finish plateau
  const ridgeBlocks = [
    { x: -135, y: 42, z: -1025, rx: 115, ry: 72, rz: 85, mat: hillGreen },
    { x: -45, y: 66, z: -1075, rx: 105, ry: 96, rz: 90, mat: hillGreen },
    // Napoleon's Nose prominent basalt crag silhouette!
    { x: 18, y: 78, z: -1090, rx: 72, ry: 104, rz: 74, mat: basaltCliff },
    { x: 98, y: 58, z: -1065, rx: 95, ry: 82, rz: 80, mat: hillGreen },
    { x: 175, y: 36, z: -1010, rx: 110, ry: 60, rz: 95, mat: hillGreen },
    // Lower green slopes flanking Stage 6
    { x: -72, y: 12, z: -875, rx: 64, ry: 34, rz: 92, mat: hillGreen },
    { x: 78, y: 10, z: -885, rx: 62, ry: 30, rz: 90, mat: hillGreen },
  ];

  ridgeBlocks.forEach((b) => {
    const geom = new THREE.DodecahedronGeometry(1, 1);
    const m = new THREE.Mesh(geom, b.mat);
    m.scale.set(b.rx, b.ry, b.rz);
    m.position.set(b.x, b.y, b.z);
    group.add(m);
  });

  // Belfast Castle (Scottish Baronial sandstone castle with iconic conical turrets)
  const castle = new THREE.Group();
  castle.position.set(-34, 15, -834);
  castle.rotation.y = 0.35;

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(36, 14, 28), basaltCliff);
  terrace.position.y = -7;
  castle.add(terrace);

  const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(24, 15, 16), castleStone);
  mainKeep.position.y = 7.5;
  castle.add(mainKeep);

  const pitchedRoof = new THREE.Mesh(new THREE.ConeGeometry(16, 7, 4), slateMat);
  pitchedRoof.position.y = 18.5;
  pitchedRoof.rotation.y = Math.PI * 0.25;
  castle.add(pitchedRoof);

  // Turrets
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
 * Build background Belfast skyline & River Lagan embankments for rich atmosphere
 */
function createCityBackdrop(textures) {
  const group = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.belfastBrick, roughness: 0.85 });
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x383e47, roughness: 0.9 });

  // River Lagan Embankment walls running alongside Stages 1-4
  const leftQuay = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 860), quayMat);
  leftQuay.position.set(-76, -5.5, -430);
  group.add(leftQuay);

  const rightQuay = new THREE.Mesh(new THREE.BoxGeometry(58, 6, 860), quayMat);
  rightQuay.position.set(86, -5.5, -430);
  group.add(rightQuay);

  // Lagan Weir stylized piers crossing below Stage 2
  for (let x = -42; x <= 52; x += 18) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.5, 8, 9), quayMat);
    pier.position.set(x, -4, -248);
    group.add(pier);
  }
  const weirDeck = new THREE.Mesh(new THREE.BoxGeometry(108, 1.4, 4.5), quayMat);
  weirDeck.position.set(6, -1.2, -248);
  group.add(weirDeck);

  // Scattered distant red-brick Belfast terraces & industrial docks
  const fillerCoords = [
    [-68, -165, 22, 18, 28], [-72, -265, 24, 24, 34], [-70, -475, 24, 22, 32],
    [-68, -595, 22, 26, 30], [-72, -735, 26, 20, 34],
    [76, -165, 24, 22, 32], [80, -295, 26, 26, 36], [76, -485, 24, 24, 30],
    [78, -575, 26, 28, 34], [76, -770, 24, 20, 30],
  ];
  fillerCoords.forEach(([x, z, w, h, d]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    b.position.set(x, h * 0.5 - 3, z);
    group.add(b);
  });

  return group;
}

/**
 * Create a glowing circular updraft boost ring (with visual animation handle)
 */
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
      opacity: 0.16,
      side: THREE.DoubleSide,
    })
  );
  g.add(innerDisc);

  return g;
}

/**
 * Main map builder: creates colliders, trigger zones, boost pads, and full Three.js scene geometry.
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

    // Glowing perimeter trim
    const trimCol = new THREE.Color(color);
    const trimMat = new THREE.MeshBasicMaterial({ color: trimCol });
    const topY = maxV.y + 0.04;
    const frontEdge = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.14, 0.35), trimMat);
    frontEdge.position.set(cx, topY, minV.z + 0.2);
    scene.add(frontEdge);

    const backEdge = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.14, 0.35), trimMat);
    backEdge.position.set(cx, topY, maxV.z - 0.2);
    scene.add(backEdge);

    // Support pylons down to the Lagan
    const pylonH = maxV.y + 8;
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.8 });
    [[-sx * 0.38, -sz * 0.38], [sx * 0.38, -sz * 0.38], [-sx * 0.38, sz * 0.38], [sx * 0.38, sz * 0.38]].forEach(
      ([ox, oz]) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, pylonH, 1.1), pylonMat);
        p.position.set(cx + ox, maxV.y - pylonH * 0.5 - sy, cz + oz);
        scene.add(p);
      }
    );

    if (zoneType) {
      zones.push({
        type: zoneType,
        stageId,
        min: new THREE.Vector3(minV.x, maxV.y, minV.z),
        max: new THREE.Vector3(maxV.x, maxV.y + 7.5, maxV.z),
      });

      // Translucent glowing zone curtain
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

  const addBooster = ({ pos, radius = 6.2, launchY = 15, minForward = 27, dirX = 0, dirZ = -1, color = 0x38d9f5 }) => {
    const vPos = new THREE.Vector3(...pos);
    boosters.push({
      mode: 'launch',
      min: new THREE.Vector3(vPos.x - radius, vPos.y - radius, vPos.z - 3.6),
      max: new THREE.Vector3(vPos.x + radius, vPos.y + radius, vPos.z + 3.6),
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
  // STAGE 1: TITANIC SLIPWAYS & HARLAND & WOLFF CRANES (Z: +8 to -146)
  // =========================================================================
  addPlatform({
    min: [-11, 30, -10],
    max: [11, 32, 8],
    zoneType: 'start',
    stageId: 1,
    label: 'START • TITANIC QUARTER',
    sub: 'Drop onto either side of the ramp & glide!',
    color: '#45e0a8',
  });

  // Ramp 1A: Extra-wide welcoming drop-in right under Goliath crane
  addRamp({
    center: new THREE.Vector3(0, 21.0, -36),
    yaw: 0,
    pitch: -0.14,
    length: 50,
    halfWidth: 8.8,
    height: 9.0,
    side: 'both',
    id: 'r1a',
  }, 'gold', 0xf4b81b);

  // Ramp 1B: Wide sweeping shipyard ramp under Samson crane
  addRamp({
    center: new THREE.Vector3(2.5, 10.5, -92),
    yaw: -0.04,
    pitch: -0.07,
    length: 50,
    halfWidth: 9.0,
    height: 9.2,
    side: 'both',
    id: 'r1b',
  }, 'gold', 0xf4b81b);

  // =========================================================================
  // STAGE 2: RIVER LAGAN & THE BIG FISH (Z: -120 to -312)
  // =========================================================================
  addPlatform({
    min: [-7, 6, -146],
    max: [22, 8, -120],
    zoneType: 'stage',
    stageId: 2,
    label: 'STAGE 2 • RIVER LAGAN',
    sub: 'Weave past The Big Fish & Lagan Weir',
    color: '#38d9f5',
  });

  // Ramp 2A: Drop-in over River Lagan, angling gently left toward The Big Fish
  addRamp({
    center: new THREE.Vector3(7, -0.5, -172),
    yaw: 0.08,
    pitch: -0.08,
    length: 48,
    halfWidth: 8.8,
    height: 9.0,
    side: 'both',
    id: 'r2a',
  }, 'cyan', 0x38d9f5);

  // Ramp 2B: Broad crossover ramp skimming past the mosaic Salmon of Knowledge
  addRamp({
    center: new THREE.Vector3(0, -2.5, -220),
    yaw: -0.09,
    pitch: -0.04,
    length: 48,
    halfWidth: 9.0,
    height: 9.2,
    side: 'both',
    id: 'r2b',
  }, 'cyan', 0x38d9f5);

  // Lagan Weir Updraft Ring (generous 10.5m diameter) lifting player over Ramp 2C
  addBooster({
    pos: [5, 7.5, -249],
    radius: 10.5,
    launchY: 18.0,
    minForward: 25,
    dirX: 0.14,
    dirZ: -0.99,
    color: 0x38d9f5,
  });

  // Ramp 2C: Catch ramp gliding into Cathedral Quarter
  addRamp({
    center: new THREE.Vector3(9, 6.8, -276),
    yaw: -0.04,
    pitch: 0.02,
    length: 42,
    halfWidth: 9.2,
    height: 9.2,
    side: 'both',
    id: 'r2c',
  }, 'cyan', 0x38d9f5);

  // =========================================================================
  // STAGE 3: ALBERT MEMORIAL CLOCK & CATHEDRAL QUARTER (Z: -292 to -456)
  // =========================================================================
  addPlatform({
    min: [-4, 14, -314],
    max: [24, 16, -292],
    zoneType: 'stage',
    stageId: 3,
    label: 'STAGE 3 • ALBERT CLOCK',
    sub: 'Carve beneath the Cathedral Quarter lights',
    color: '#ff9f43',
  });

  // Ramp 3A: Drop-in toward the leaning Albert Memorial Clock
  addRamp({
    center: new THREE.Vector3(10, 6.5, -337),
    yaw: 0.11,
    pitch: -0.08,
    length: 48,
    halfWidth: 8.8,
    height: 9.0,
    side: 'both',
    id: 'r3a',
  }, 'gold', 0xff9f43);

  // Ramp 3B: Seamless sweeping 56m ramp carving right past the leaning Albert Memorial Clock!
  addRamp({
    center: new THREE.Vector3(10.5, 1.4, -396),
    yaw: -0.09,
    pitch: -0.04,
    length: 56,
    halfWidth: 9.4,
    height: 9.4,
    side: 'both',
    id: 'r3b',
  }, 'gold', 0xff9f43);

  // =========================================================================
  // STAGE 4: BELFAST CITY HALL & DONEGALL SQUARE (Z: -432 to -622)
  // =========================================================================
  addPlatform({
    min: [2, 5, -456],
    max: [30, 7, -432],
    zoneType: 'stage',
    stageId: 4,
    label: 'STAGE 4 • BELFAST CITY HALL',
    sub: 'Soar past the verdigris copper dome',
    color: '#45e0a8',
  });

  // Ramp 4A: Fast downhill drop beside Donegall Square
  addRamp({
    center: new THREE.Vector3(16, -1.2, -480),
    yaw: 0.08,
    pitch: -0.11,
    length: 48,
    halfWidth: 9.0,
    height: 9.2,
    side: 'both',
    id: 'r4a',
  }, 'emerald', 0x45e0a8);

  // City Hall Updraft Ring
  addBooster({
    pos: [13, 6.2, -506],
    radius: 10.5,
    launchY: 18.0,
    minForward: 27,
    dirX: -0.04,
    dirZ: -1.0,
    color: 0x45e0a8,
  });

  // Ramp 4B: Long wide panoramic surf directly alongside City Hall's green dome
  addRamp({
    center: new THREE.Vector3(12, 3.5, -542),
    yaw: -0.05,
    pitch: -0.05,
    length: 52,
    halfWidth: 9.2,
    height: 9.4,
    side: 'both',
    id: 'r4b',
  }, 'emerald', 0x45e0a8);

  // Ramp 4C: Launch ramp into Stage 5
  addRamp({
    center: new THREE.Vector3(16, 1.2, -583),
    yaw: -0.02,
    pitch: 0.04,
    length: 40,
    halfWidth: 9.2,
    height: 9.2,
    side: 'both',
    id: 'r4c',
  }, 'emerald', 0x45e0a8);

  // =========================================================================
  // STAGE 5: VICTORIA SQUARE & BELFAST MURAL (Z: -602 to -792)
  // =========================================================================
  addPlatform({
    min: [4, 7, -624],
    max: [32, 9, -602],
    zoneType: 'stage',
    stageId: 5,
    label: 'STAGE 5 • VICTORIA SQUARE',
    sub: 'Max speed past the Glass Dome & Belfast Mural',
    color: '#ff7b54',
  });

  // Ramp 5A: High-speed dive left past Victoria Square Dome
  addRamp({
    center: new THREE.Vector3(17, -0.5, -648),
    yaw: 0.13,
    pitch: -0.11,
    length: 48,
    halfWidth: 9.0,
    height: 9.2,
    side: 'both',
    id: 'r5a',
  }, 'coral', 0xff7b54);

  // Ramp 5B: Crossover banking right past the Belfast Cultural Mural
  addRamp({
    center: new THREE.Vector3(8, -2.5, -692),
    yaw: -0.13,
    pitch: -0.05,
    length: 48,
    halfWidth: 9.2,
    height: 9.4,
    side: 'both',
    id: 'r5b',
  }, 'coral', 0xff7b54);

  // High-power Updraft Ring launching toward Belfast Castle Terrace
  addBooster({
    pos: [13, 5.0, -720],
    radius: 11.0,
    launchY: 22.0,
    minForward: 28,
    dirX: 0.06,
    dirZ: -0.99,
    color: 0xff7b54,
  });

  // Ramp 5C: Catch & glide onto Stage 6
  addRamp({
    center: new THREE.Vector3(14, 8.2, -755),
    yaw: 0.0,
    pitch: 0.03,
    length: 42,
    halfWidth: 9.4,
    height: 9.4,
    side: 'both',
    id: 'r5c',
  }, 'coral', 0xff7b54);

  // =========================================================================
  // STAGE 6: CAVE HILL & NAPOLEON'S NOSE FINALE (Z: -772 to -968)
  // =========================================================================
  addPlatform({
    min: [0, 17, -794],
    max: [28, 19, -772],
    zoneType: 'stage',
    stageId: 6,
    label: 'STAGE 6 • CAVE HILL ASCENT',
    sub: "Final surf past Belfast Castle to Napoleon's Nose!",
    color: '#f4d35e',
  });

  // Ramp 6A: Fast drop beside Belfast Castle
  addRamp({
    center: new THREE.Vector3(14, 9.2, -818),
    yaw: 0.08,
    pitch: -0.10,
    length: 48,
    halfWidth: 9.2,
    height: 9.4,
    side: 'both',
    id: 'r6a',
  }, 'gold', 0xf4d35e);

  // Cave Hill Thermal Boost 1
  addBooster({
    pos: [10, 15.8, -846],
    radius: 11.0,
    launchY: 21.5,
    minForward: 28,
    dirX: -0.08,
    dirZ: -0.99,
    color: 0xf4d35e,
  });

  // Ramp 6B: High ridge surf right below Napoleon's Nose basalt crags
  addRamp({
    center: new THREE.Vector3(7, 16.0, -883),
    yaw: -0.07,
    pitch: -0.04,
    length: 48,
    halfWidth: 9.4,
    height: 9.6,
    side: 'both',
    id: 'r6b',
  }, 'gold', 0xf4d35e);

  // Final Summit Thermal Boost onto Napoleon's Nose Finish Plateau!
  addBooster({
    pos: [8, 25.0, -908],
    radius: 11.5,
    launchY: 20.0,
    minForward: 28,
    dirX: 0.0,
    dirZ: -1.0,
    color: 0xf4d35e,
  });

  // FINISH PLATFORM: NAPOLEON'S NOSE SUMMIT OVERLOOK (End of Course!)
  addPlatform({
    min: [-16, 28, -980],
    max: [32, 31, -922],
    zoneType: 'finish',
    stageId: 7,
    label: "🏁 FINISH • NAPOLEON'S NOSE",
    sub: 'MAP COMPLETE! Turn around for the Belfast skyline • Press R to race again',
    color: '#ffd700',
  });

  // Solid basalt summit wall & golden guardrails enclosing back/sides of Finish Platform
  // so high-speed finishers never fly off the back edge into the void!
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.88 });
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

  // Tall back overlook wall at z = -980 (stops any speedrunner safely on the finish summit!)
  addFinishBarrier([-16, 31, -982], [32, 43, -979.2], wallMat);
  // Left & right summit walls
  addFinishBarrier([-16.8, 31, -980], [-15.2, 37, -922], wallMat);
  addFinishBarrier([31.2, 31, -980], [32.8, 37, -922], wallMat);

  // Celebratory golden Finish Entry Arch right at the front of the summit plateau (z = -924)
  const archLeft = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.4), goldRailMat);
  archLeft.position.set(-6, 36.5, -924);
  scene.add(archLeft);
  const archRight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.4), goldRailMat);
  archRight.position.set(22, 36.5, -924);
  scene.add(archRight);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(29.4, 1.4, 1.4), goldRailMat);
  archTop.position.set(8, 42, -924);
  scene.add(archTop);

  // Floating subtle directional guide beacons over ramp transitions so next line is unmistakable
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf4b81b, transparent: true, opacity: 0.72 });
  const guideCoords = [
    [2, 23, -64], [6, 14, -118],
    [4, 8, -196], [10, 16, -290],
    [7, 15, -356], [13, 14, -430],
    [14, 10, -566], [17, 11, -598],
    [12, 8, -670], [14, 19, -768],
  ];
  guideCoords.forEach(([gx, gy, gz]) => {
    const chev = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), beaconMat);
    chev.position.set(gx, gy, gz);
    chev.scale.set(1.2, 0.7, 2.0);
    scene.add(chev);
  });

  // =========================================================================
  // RIVER LAGAN WATER SURFACE & BELFAST LANDMARKS
  // =========================================================================
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x194766,
    roughness: 0.22,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1800), waterMat);
  water.rotation.x = -Math.PI * 0.5;
  water.position.set(0, -6.0, -480);
  water.receiveShadow = true;
  scene.add(water);

  // Add all Belfast architectural landmarks!
  scene.add(createTitanicBelfast(textures));
  scene.add(createHWCranes(textures));
  scene.add(createBigFish(textures));
  scene.add(createAlbertClock(textures));
  scene.add(createCathedralQuarter(textures));
  scene.add(createCityHall(textures));
  scene.add(createModernBelfastAndMural(textures));
  scene.add(createCaveHillAndCastle(textures));
  scene.add(createCityBackdrop(textures));

  // Stylized Belfast Drizzle rain particle system (toggled with weather preset)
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
