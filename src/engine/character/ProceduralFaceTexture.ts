import * as THREE from 'three';
import { FaceFeatureSliders, PolyMustacheOption } from '../../types/poly';

export type FaceExpressionState = 'closed' | 'slightly_open' | 'talking_open';

export interface FaceTextureParams {
  skinTone: string;
  hairColor: string;
  gender?: 'male' | 'female';
  mustacheStyle?: PolyMustacheOption;
  expression: FaceExpressionState;
  eyeColor?: string;
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

function shadeHex(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  if (amount >= 0) {
    c.lerp(new THREE.Color('#ffffff'), amount);
  } else {
    c.lerp(new THREE.Color('#140a05'), -amount);
  }
  return `#${c.getHexString()}`;
}

/**
 * Generates or retrieves a cached 512x512 procedural CanvasTexture for the head SphereGeometry.
 * Designed for SphereGeometry(phiStart = -PI/2) so u=0.5 (x=256) aligns with +Z front center
 * and the UV seam is hidden at the back of the skull (-Z).
 */
export function getProceduralFaceTexture(
  params: FaceTextureParams,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = [
    params.skinTone,
    params.hairColor,
    params.gender || 'male',
    params.mustacheStyle || 'بدون',
    params.expression,
    params.eyeColor || '#23140b',
  ].join('|');

  const existing = faceTextureCache.get(key);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(size / 512, size / 512);

  const skin = params.skinTone || '#7d4a2d';
  const skinShadow = shadeHex(skin, -0.26);
  const skinDeepShadow = shadeHex(skin, -0.44);
  const skinHighlight = shadeHex(skin, 0.16);
  const lipUpperColor = shadeHex(skin, -0.34);
  const lipLowerColor = params.gender === 'female' ? shadeHex('#9e4246', -0.1) : shadeHex(skin, -0.22);
  const hairCol = params.hairColor || '#171412';

  // Base skin fill in 512x512 virtual space scaled cleanly to 256x256
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256; // exact +Z front

  // Subtle facial warmth & forehead/cheek/chin lighting gradients
  const foreheadGrad = ctx.createRadialGradient(cx, 195, 10, cx, 195, 95);
  foreheadGrad.addColorStop(0, skinHighlight);
  foreheadGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = foreheadGrad;
  ctx.fillRect(140, 100, 232, 160);
  ctx.globalAlpha = 1;

  // Under-jaw & neck ambient occlusion shadow
  const jawGrad = ctx.createLinearGradient(0, 320, 0, 460);
  jawGrad.addColorStop(0, 'rgba(0,0,0,0)');
  jawGrad.addColorStop(0.65, skinShadow);
  jawGrad.addColorStop(1, skinDeepShadow);
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, 320, 512, 140);
  ctx.globalAlpha = 1;

  // Cheekbone subtle shading
  for (const side of [-1, 1]) {
    const chGrad = ctx.createRadialGradient(cx + side * 46, 282, 4, cx + side * 46, 282, 34);
    chGrad.addColorStop(0, skinHighlight);
    chGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = chGrad;
    ctx.fillRect(cx + side * 46 - 40, 242, 80, 80);
  }
  ctx.globalAlpha = 1;

  // Eye socket soft shadow + sclera + iris + pupil + catchlight
  const eyeY = 248;
  const eyeOffsetX = 32;
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffsetX;

    // Soft orbital hollow shadow
    const orbGrad = ctx.createRadialGradient(ex, eyeY, 4, ex, eyeY, 22);
    orbGrad.addColorStop(0, skinShadow);
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(ex, eyeY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Almond sclera
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - 15, eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - 11, ex + 15, eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY + 10, ex - 15, eyeY + 1);
    ctx.closePath();
    ctx.fillStyle = '#f6f2eb';
    ctx.fill();
    ctx.clip();

    // Iris
    ctx.beginPath();
    ctx.arc(ex, eyeY, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = params.eyeColor || '#26170c';
    ctx.fill();

    // Pupil
    ctx.beginPath();
    ctx.arc(ex, eyeY, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0705';
    ctx.fill();

    // Catchlight
    ctx.beginPath();
    ctx.arc(ex + 2.2, eyeY - 2.3, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    // Upper eyelid crease & lash line
    ctx.strokeStyle = '#140b06';
    ctx.lineWidth = params.gender === 'female' ? 2.8 : 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 16, eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - 11.5, ex + 16, eyeY + 1);
    ctx.stroke();

    // Subtle lower lash line
    ctx.strokeStyle = skinDeepShadow;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ex - 12, eyeY + 2);
    ctx.quadraticCurveTo(ex, eyeY + 9, ex + 12, eyeY + 2);
    ctx.stroke();

    // Expressive Eyebrow
    ctx.strokeStyle = hairCol;
    ctx.lineWidth = params.gender === 'female' ? 4.0 : 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 16 * side, eyeY - 15);
    ctx.quadraticCurveTo(ex, eyeY - 21, ex + 15 * side, eyeY - 17);
    ctx.stroke();
  }

  // Nose bridge highlight + tip + nostrils shading
  ctx.fillStyle = skinHighlight;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.ellipse(cx, 272, 4.5, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Nose tip & wings shadow
  ctx.fillStyle = skinShadow;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(cx, 297, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Nostrils
  ctx.fillStyle = skinDeepShadow;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * 7.2, 298.5, 3.2, 2.0, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Philtrum subtle groove
  ctx.strokeStyle = skinShadow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 2.5, 304);
  ctx.lineTo(cx - 2.5, 317);
  ctx.moveTo(cx + 2.5, 304);
  ctx.lineTo(cx + 2.5, 317);
  ctx.stroke();

  // ==================== CLEAR MOUTH & 3 EXPRESSION STATES ====================
  const mouthY = 326;
  const mouthW = 24;

  if (params.expression === 'closed') {
    // Upper lip (Cupid's bow)
    ctx.fillStyle = lipUpperColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW, mouthY);
    ctx.quadraticCurveTo(cx - 8, mouthY - 7, cx - 3, mouthY - 5);
    ctx.lineTo(cx, mouthY - 3.5);
    ctx.lineTo(cx + 3, mouthY - 5);
    ctx.quadraticCurveTo(cx + 8, mouthY - 7, cx + mouthW, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 3, cx - mouthW, mouthY);
    ctx.closePath();
    ctx.fill();

    // Lower lip
    ctx.fillStyle = lipLowerColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW + 2, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 11, cx + mouthW - 2, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 2.5, cx - mouthW + 2, mouthY);
    ctx.closePath();
    ctx.fill();

    // Crisp mouth crease line so mouth is always clearly readable
    ctx.strokeStyle = skinDeepShadow;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 2.2, cx + mouthW, mouthY);
    ctx.stroke();
  } else if (params.expression === 'slightly_open') {
    // Dark parted opening + subtle upper teeth
    ctx.fillStyle = '#240b09';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 2, mouthW * 0.72, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ece8df';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 0.3, mouthW * 0.55, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper lip
    ctx.fillStyle = lipUpperColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW, mouthY);
    ctx.quadraticCurveTo(cx - 7, mouthY - 7, cx, mouthY - 4.5);
    ctx.quadraticCurveTo(cx + 7, mouthY - 7, cx + mouthW, mouthY);
    ctx.quadraticCurveTo(cx, mouthY - 1, cx - mouthW, mouthY);
    ctx.closePath();
    ctx.fill();

    // Lower lip
    ctx.fillStyle = lipLowerColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW + 3, mouthY + 2);
    ctx.quadraticCurveTo(cx, mouthY + 14, cx + mouthW - 3, mouthY + 2);
    ctx.quadraticCurveTo(cx, mouthY + 6.5, cx - mouthW + 3, mouthY + 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // talking_open: clear animated speech mouth
    ctx.fillStyle = '#1f0706';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 5, mouthW * 0.76, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper teeth & tongue hint
    ctx.fillStyle = '#f2eee6';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 0.5, mouthW * 0.58, 3.3, 0, 0, Math.PI);
    ctx.fill();

    ctx.fillStyle = '#8b3a3a';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 10, mouthW * 0.42, 3.8, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Upper lip
    ctx.fillStyle = lipUpperColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW, mouthY);
    ctx.quadraticCurveTo(cx - 7, mouthY - 8, cx, mouthY - 5);
    ctx.quadraticCurveTo(cx + 7, mouthY - 8, cx + mouthW, mouthY);
    ctx.quadraticCurveTo(cx, mouthY - 2, cx - mouthW, mouthY);
    ctx.closePath();
    ctx.fill();

    // Lower lip shifted down
    ctx.fillStyle = lipLowerColor;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW + 3, mouthY + 5);
    ctx.quadraticCurveTo(cx, mouthY + 21, cx + mouthW - 3, mouthY + 5);
    ctx.quadraticCurveTo(cx, mouthY + 13.5, cx - mouthW + 3, mouthY + 5);
    ctx.closePath();
    ctx.fill();
  }

  // Facial Hair painted softly onto skin canvas for seamless sideburns/stubble + 3D accents
  const mustache = params.mustacheStyle || 'بدون';
  if (mustache === 'شنب خفيف' || mustache === 'شنب تقيل' || mustache === 'لحية') {
    ctx.fillStyle = hairCol;
    ctx.globalAlpha = mustache === 'شنب خفيف' ? 0.52 : 0.78;
    // Mustache upper lip line
    ctx.beginPath();
    ctx.moveTo(cx - 23, mouthY - 4);
    ctx.quadraticCurveTo(cx, mouthY - 12, cx + 23, mouthY - 4);
    ctx.quadraticCurveTo(cx, mouthY - 5, cx - 23, mouthY - 4);
    ctx.fill();

    if (mustache === 'لحية') {
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(cx, 366, 42, 26, 0, 0, Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Builds an anatomically sculpted cranium + jaw SphereGeometry with:
 * - phiStart = -PI/2 so the CanvasTexture front center (u=0.5) aligns cleanly with +Z
 * - Smooth anatomical vertex sculpting (oval skull, brow ridge, cheekbones, tapered jaw/chin)
 * - Real Three.js Morph Targets ('mouthOpen' and 'blink') for animated speech & blinking
 * - Verified outward smooth vertex normals (no flatShading)
 */
export function buildSculptedHeadGeometry(
  radius = 0.112,
  faceFeatures?: Partial<FaceFeatureSliders>
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 20, 14, -Math.PI / 2, Math.PI * 2, 0, Math.PI);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const jawScale = THREE.MathUtils.clamp(faceFeatures?.jawWidth ?? 1.0, 0.85, 1.2);

  const basePositions = new Float32Array(pos.array.length);
  const mouthOpenPositions = new Float32Array(pos.array.length);
  const blinkPositions = new Float32Array(pos.array.length);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Base human cranium aspect ratio: slightly narrower X, taller Y, deeper front-to-back Z
    x *= 0.90;
    y *= 1.15;
    z *= 1.02;

    const ny = y / (radius * 1.15); // -1 (chin) .. +1 (crown)

    // Taper lower jaw and sculpt chin forward slightly
    if (ny < 0.0) {
      const jawT = THREE.MathUtils.smoothstep(-ny, 0, 1);
      x *= THREE.MathUtils.lerp(1.0, 0.68 * jawScale, jawT);
      if (z > 0) {
        z += jawT * 0.008;
      } else {
        // Taper back of neck/occiput slightly
        z *= THREE.MathUtils.lerp(1.0, 0.82, jawT);
      }
    }

    // Subtle brow ridge and eye-socket concavity on front face
    if (z > radius * 0.45 && ny > -0.1 && ny < 0.35) {
      const browFactor = Math.exp(-Math.pow((ny - 0.16) / 0.12, 2));
      z += browFactor * 0.004;
    }

    // Cheekbone projection
    if (z > radius * 0.3 && ny > -0.35 && ny < 0.1) {
      const cheekMask = Math.exp(-Math.pow((Math.abs(x) - radius * 0.45) / (radius * 0.25), 2));
      z += cheekMask * 0.005;
    }

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;

    // Morph Target 0 (relative delta): mouthOpen (drops lower lip & chin vertices smoothly)
    let dmx = 0;
    let dmy = 0;
    let dmz = 0;
    if (z > radius * 0.35 && ny < -0.18 && ny > -0.88 && Math.abs(x) < radius * 0.52) {
      const falloff =
        (1 - Math.abs(x) / (radius * 0.52)) *
        THREE.MathUtils.smoothstep(ny, -0.88, -0.45);
      dmy = -falloff * 0.014;
      dmz = -falloff * 0.004;
    }
    mouthOpenPositions[i * 3] = dmx;
    mouthOpenPositions[i * 3 + 1] = dmy;
    mouthOpenPositions[i * 3 + 2] = dmz;

    // Morph Target 1 (relative delta): blink (subtly lowers upper eyelid region vertices)
    let dby = 0;
    if (
      z > radius * 0.5 &&
      ny > 0.02 &&
      ny < 0.22 &&
      Math.abs(x) > radius * 0.16 &&
      Math.abs(x) < radius * 0.56
    ) {
      dby = -0.0045;
    }
    blinkPositions[i * 3] = 0;
    blinkPositions[i * 3 + 1] = dby;
    blinkPositions[i * 3 + 2] = 0;
  }

  pos.set(basePositions);
  pos.needsUpdate = true;

  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [
    new THREE.Float32BufferAttribute(mouthOpenPositions, 3),
    new THREE.Float32BufferAttribute(blinkPositions, 3),
  ];

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
