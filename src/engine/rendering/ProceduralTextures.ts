import * as THREE from 'three';

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSandstoneTexture(
  baseHex: string,
  size: number,
  anisotropy: number,
  repeat = 2
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [canvas, ctx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Plaster mottling and mineral grain
  for (let i = 0; i < size * 6; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * (size / 64);
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,248,232,0.06)' : 'rgba(48,30,14,0.06)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = bright ? 'rgba(220,220,220,0.09)' : 'rgba(40,40,40,0.09)';
    bCtx.fillRect(x, y, r * 1.4, r * 1.4);
  }

  // Subtle Sudanese mud/stone horizontal coursing lines
  const rows = 8;
  const rowH = size / rows;
  ctx.strokeStyle = 'rgba(55, 34, 16, 0.12)';
  bCtx.strokeStyle = 'rgba(40, 40, 40, 0.35)';
  ctx.lineWidth = Math.max(1, size / 256);
  bCtx.lineWidth = Math.max(1, size / 256);
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  return {
    map: finalizeColorTexture(canvas, repeat, repeat, anisotropy),
    bumpMap: finalizeDataTexture(bumpCanvas, repeat, repeat, anisotropy),
  };
}

export function createNubianPatternTexture(
  baseHex: string,
  accentHex: string,
  size: number,
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Traditional Nubian triangular & diamond frieze bands
  const bandH = size / 4;
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, size * 0.1, size, bandH * 0.18);
  ctx.fillRect(0, size * 0.72, size, bandH * 0.18);

  const step = size / 8;
  for (let i = 0; i < 8; i++) {
    const x = i * step;
    // Upper triangles
    ctx.fillStyle = i % 2 === 0 ? accentHex : '#2c4c63';
    ctx.beginPath();
    ctx.moveTo(x, size * 0.16);
    ctx.lineTo(x + step / 2, size * 0.34);
    ctx.lineTo(x + step, size * 0.16);
    ctx.closePath();
    ctx.fill();

    // Central diamonds
    ctx.fillStyle = i % 2 === 0 ? '#a94832' : accentHex;
    ctx.beginPath();
    ctx.moveTo(x + step / 2, size * 0.42);
    ctx.lineTo(x + step * 0.85, size * 0.52);
    ctx.lineTo(x + step / 2, size * 0.62);
    ctx.lineTo(x + step * 0.15, size * 0.52);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, 2, 1, anisotropy);
}

export function createPavingTilesTexture(
  size: number,
  anisotropy: number,
  repeatX: number,
  repeatY: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [canvas, ctx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);

  ctx.fillStyle = '#cbb799';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  const grid = 8;
  const tile = size / grid;
  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const x = gx * tile;
      const y = gy * tile;
      const shade = (gx + gy) % 2 === 0 ? '#d2bf9f' : '#c0aa88';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

      bCtx.fillStyle = '#b4b4b4';
      bCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

      ctx.fillStyle = 'rgba(70, 50, 30, 0.08)';
      ctx.fillRect(x + 2, y + 2, tile - 4, 3);
    }
  }

  return {
    map: finalizeColorTexture(canvas, repeatX, repeatY, anisotropy),
    bumpMap: finalizeDataTexture(bumpCanvas, repeatX, repeatY, anisotropy),
  };
}

export function createAsphaltRoadTexture(
  size: number,
  anisotropy: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = '#2d2d2f';
  ctx.fillRect(0, 0, size, size);

  // Aggregate mineral speckle
  for (let i = 0; i < size * 8; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Sandy dust shoulders on edges
  const gradL = ctx.createLinearGradient(0, 0, size * 0.14, 0);
  gradL.addColorStop(0, 'rgba(196, 165, 118, 0.55)');
  gradL.addColorStop(1, 'rgba(196, 165, 118, 0)');
  ctx.fillStyle = gradL;
  ctx.fillRect(0, 0, size * 0.14, size);

  const gradR = ctx.createLinearGradient(size * 0.86, 0, size, 0);
  gradR.addColorStop(0, 'rgba(196, 165, 118, 0)');
  gradR.addColorStop(1, 'rgba(196, 165, 118, 0.55)');
  ctx.fillStyle = gradR;
  ctx.fillRect(size * 0.86, 0, size * 0.14, size);

  // Crisp center dashed road markings
  ctx.fillStyle = '#e8c474';
  ctx.fillRect(size * 0.485, size * 0.08, size * 0.03, size * 0.34);
  ctx.fillRect(size * 0.485, size * 0.58, size * 0.03, size * 0.34);

  return finalizeColorTexture(canvas, repeatX, repeatY, anisotropy);
}

export function createDesertTerrainTexture(
  size: number,
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = '#c8a675';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < size * 7; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 4 + Math.random() * 14;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(218,186,138,0.16)' : 'rgba(146,108,65,0.14)';
    ctx.fillRect(x, y, w, 2);
  }
  return finalizeColorTexture(canvas, 24, 24, anisotropy);
}

export function createFabricTexture(
  baseHex: string,
  pattern: 'jalabiya_embroidery' | 'cotton_weave' | 'denim' | 'amama_fold',
  size: number,
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven threads
  ctx.strokeStyle = 'rgba(0,0,0,0.05)';
  ctx.lineWidth = 1;
  const step = Math.max(4, size / 64);
  for (let i = 0; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  if (pattern === 'jalabiya_embroidery') {
    // Subtle gold/beige Sudanese placket embroidery strip
    ctx.fillStyle = 'rgba(196, 152, 74, 0.35)';
    ctx.fillRect(size * 0.46, 0, size * 0.08, size * 0.42);
    ctx.strokeStyle = 'rgba(165, 118, 42, 0.65)';
    ctx.lineWidth = Math.max(2, size / 128);
    ctx.strokeRect(size * 0.465, 0, size * 0.07, size * 0.41);
  } else if (pattern === 'amama_fold') {
    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    ctx.lineWidth = Math.max(2, size / 64);
    for (let y = 0; y < size; y += size / 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + 8, size * 0.66, y - 8, size, y);
      ctx.stroke();
    }
  } else if (pattern === 'denim') {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  }

  return finalizeColorTexture(canvas, 1, 1, anisotropy);
}
