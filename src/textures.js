import * as THREE from '../vendor/three.module.js';

function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

export function createTextureLibrary() {
  // 1. Surf Ramp texture — dark shipyard steel with subtle directional chevrons & glowing edge lines
  const makeRampTex = (accent = '#f4b81b', baseA = '#1c2430', baseB = '#232e3d') =>
    makeCanvasTexture(512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, baseA);
      grad.addColorStop(0.5, baseB);
      grad.addColorStop(1, baseA);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Brushed metal horizontal grain
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, (i * 17) % h, w, 2);
      }

      // Seam grid
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Directional flow chevrons along surf direction (Z / V)
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 8;
      for (let y = 32; y < h; y += 128) {
        ctx.beginPath();
        ctx.moveTo(w * 0.25, y + 40);
        ctx.lineTo(w * 0.5, y);
        ctx.lineTo(w * 0.75, y + 40);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Crisp edge trim guides
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);

      // Rivet dots near edges
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let y = 16; y < h; y += 32) {
        ctx.beginPath();
        ctx.arc(28, y, 3, 0, Math.PI * 2);
        ctx.arc(w - 28, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 1, 4);

  // 2. Harland & Wolff crane yellow steel with bold "H & W" lettering
  const hwBeam = makeCanvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efb318';
    ctx.fillRect(0, 0, w, h);

    // Subtle weathering and vertical girder ribs
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 4, 0, 2, h);
    }

    // Top & bottom dark flange trim
    ctx.fillStyle = '#2d2412';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);

    // Bold black H & W logo
    ctx.fillStyle = '#151515';
    ctx.font = '900 154px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H  &  W', w / 2, h / 2 + 6);
  }, 1, 1);

  // 3. Titanic Belfast shimmering aluminum geometric hull panels
  const titanicHull = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c8d4e0';
    ctx.fillRect(0, 0, w, h);
    const cols = 8;
    const rows = 8;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const shade1 = 190 + ((r * 13 + c * 29) % 45);
        const shade2 = 165 + ((r * 23 + c * 17) % 40);
        // Faceted triangles mimicking Titanic Belfast anodized aluminum shards
        ctx.fillStyle = `rgb(${shade1}, ${shade1 + 6}, ${shade1 + 14})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cw, y);
        ctx.lineTo(x, y + rh);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = `rgb(${shade2}, ${shade2 + 8}, ${shade2 + 16})`;
        ctx.beginPath();
        ctx.moveTo(x + cw, y);
        ctx.lineTo(x + cw, y + rh);
        ctx.lineTo(x, y + rh);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, cw, rh);
      }
    }
  }, 3, 2);

  // 4. Classic Belfast red brick
  const belfastBrick = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a3d38'; // mortar
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const cols = 8;
    const bh = h / rows;
    const bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * bw + offset;
        const by = r * bh;
        const v = ((r * 37 + c * 53) & 31) - 15;
        ctx.fillStyle = `rgb(${145 + v}, ${62 + Math.floor(v * 0.5)}, ${48 + Math.floor(v * 0.4)})`;
        ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      }
    }
    // Warm lit windows inset pattern
    for (let r = 1; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 24 + c * 124;
        const wy = 32 + r * 116;
        const lit = (r * 3 + c * 5) % 3 !== 0;
        ctx.fillStyle = '#251e1c';
        ctx.fillRect(wx - 4, wy - 4, 54, 74);
        ctx.fillStyle = lit ? '#f6c879' : '#263445';
        ctx.fillRect(wx, wy, 46, 66);
        ctx.strokeStyle = '#1e1918';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wx + 23, wy);
        ctx.lineTo(wx + 23, wy + 66);
        ctx.moveTo(wx, wy + 33);
        ctx.lineTo(wx + 46, wy + 33);
        ctx.stroke();
      }
    }
  }, 2, 2);

  // 5. Portland limestone (City Hall) & Sandstone (Albert Clock)
  const limestone = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d9d3c5';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const shift = ((y / 32) % 2) * 32;
        const d = ((x * 7 + y * 13) % 14) - 7;
        ctx.fillStyle = `rgb(${214 + d}, ${208 + d}, ${194 + d})`;
        ctx.fillRect((x + shift) % w, y, 62, 30);
      }
    }
  }, 3, 2);

  const sandstone = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b99c74';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const shift = ((y / 32) % 2) * 32;
        const d = ((x * 11 + y * 19) % 18) - 9;
        ctx.fillStyle = `rgb(${184 + d}, ${152 + d}, ${112 + d})`;
        ctx.fillRect((x + shift) % w, y, 62, 30);
      }
    }
  }, 2, 4);

  // 6. Verdigris copper dome (Belfast City Hall)
  const copperDome = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#59a892');
    g.addColorStop(0.5, '#3e8c78');
    g.addColorStop(1, '#2d6c5d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Vertical dome ribs
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 4, 0, 3, h);
    }
  }, 2, 1);

  // 7. Albert Memorial Clock dial
  const clockFace = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.43;

    // Warm backlit cream dial
    const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
    rad.addColorStop(0, '#fff7dc');
    rad.addColorStop(0.85, '#f2d99b');
    rad.addColorStop(1, '#c99b49');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#2d2317';
    ctx.lineWidth = 14;
    ctx.stroke();

    // Hour ticks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#1b1510';
      ctx.fillRect(-5, -r + 18, 10, 34);
      ctx.restore();
    }

    // Clock hands (approx 10:10)
    ctx.strokeStyle = '#1b1510';
    ctx.lineCap = 'round';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - r * 0.45, cy - r * 0.25);
    ctx.stroke();

    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r * 0.56, cy - r * 0.36);
    ctx.stroke();

    ctx.fillStyle = '#1b1510';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
  }, 1, 1);

  // 8. The Big Fish (Salmon of Knowledge) ceramic tile mosaic
  const bigFishMosaic = makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e7eef5';
    ctx.fillRect(0, 0, w, h);
    const tile = 24;
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        const pattern = (x / tile + y / tile) % 5;
        let col = '#dce8f4';
        if (pattern === 0) col = '#1d5fa3';
        else if (pattern === 2) col = '#3d8ad1';
        else if (pattern === 4 && (x + y) % 48 === 0) col = '#d8a63c';
        ctx.fillStyle = col;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }
    // Stylized scale arcs
    ctx.strokeStyle = 'rgba(20, 62, 110, 0.45)';
    ctx.lineWidth = 3;
    for (let y = 0; y <= h; y += 32) {
      for (let x = 0; x <= w; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI);
        ctx.stroke();
      }
    }
  }, 2, 1);

  // 9. Colorful Belfast Cultural Mural (Cathedral Quarter / Shipyard heritage)
  const belfastMural = makeCanvasTexture(1024, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#132a47');
    bg.addColorStop(0.5, '#1e4b6e');
    bg.addColorStop(1, '#c85b35');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sunburst behind Cave Hill silhouette
    ctx.fillStyle = '#f4b81b';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.46, 130, 0, Math.PI * 2);
    ctx.fill();

    // Stylized Cave Hill ridge
    ctx.fillStyle = '#14332a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.72);
    ctx.lineTo(w * 0.28, h * 0.54);
    ctx.lineTo(w * 0.52, h * 0.58);
    ctx.lineTo(w * 0.78, h * 0.42);
    ctx.lineTo(w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Stylized Samson & Goliath cranes
    ctx.strokeStyle = '#f4b81b';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(150, h * 0.85);
    ctx.lineTo(175, h * 0.34);
    ctx.moveTo(310, h * 0.85);
    ctx.lineTo(285, h * 0.34);
    ctx.moveTo(120, h * 0.36);
    ctx.lineTo(350, h * 0.36);
    ctx.stroke();

    // Decorative teal waves
    ctx.strokeStyle = '#4adbc8';
    ctx.lineWidth = 8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = h * 0.82 + i * 24 + Math.sin(x * 0.03 + i) * 10;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Bold mural typography
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 88px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BELFAST', w * 0.5, 118);

    ctx.fillStyle = '#f8d264';
    ctx.font = '700 30px sans-serif';
    ctx.fillText('LAGAN  •  SHIPYARD  •  CAVE HILL  •  SURF', w * 0.5, 166);
  }, 1, 1);

  // 10. Slipway / Stage Deck tarmac
  const slipwayDeck = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2c333c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.strokeStyle = 'rgba(244, 184, 27, 0.55)';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  }, 2, 2);

  // 11. Glass skyscraper facade (Obel Tower / Victoria Square)
  const glassTower = makeCanvasTexture(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#366085');
    grad.addColorStop(0.5, '#5b90b8');
    grad.addColorStop(1, '#26445f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(220,240,255,0.32)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  }, 2, 4);

  return {
    rampGold: makeRampTex('#f4b81b', '#1b2430', '#243141'),
    rampCyan: makeRampTex('#38d9f5', '#172534', '#1f3347'),
    rampEmerald: makeRampTex('#45e0a8', '#172a28', '#1e3936'),
    rampCoral: makeRampTex('#ff7b54', '#271f2b', '#332839'),
    hwBeam,
    titanicHull,
    belfastBrick,
    limestone,
    sandstone,
    copperDome,
    clockFace,
    bigFishMosaic,
    belfastMural,
    slipwayDeck,
    glassTower,
  };
}
