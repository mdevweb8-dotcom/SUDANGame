import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

export function disposeSignageTextures(): void {
  textureCache.forEach((tex) => tex.dispose());
  textureCache.clear();
}

export function createArabicSignMaterial(params: {
  key: string;
  titleAr: string;
  subtitleAr?: string;
  bgColor: string;
  textColor: string;
  borderColor?: string;
  emissive?: boolean;
  widthPx?: number;
  heightPx?: number;
}): THREE.MeshStandardMaterial {
  const w = params.widthPx ?? 512;
  const h = params.heightPx ?? 128;
  const cacheKey = `${params.key}_${w}_${h}`;

  let tex = textureCache.get(cacheKey);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = params.bgColor;
    ctx.fillRect(0, 0, w, h);

    // Architectural border trim
    ctx.strokeStyle = params.borderColor ?? '#d69f4c';
    ctx.lineWidth = Math.max(4, Math.floor(h * 0.06));
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = params.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';

    if (params.subtitleAr) {
      ctx.font = `700 ${Math.floor(h * 0.34)}px "Cairo", "Segoe UI", sans-serif`;
      ctx.fillText(params.titleAr, w * 0.5, h * 0.38, w - 40);
      ctx.font = `600 ${Math.floor(h * 0.22)}px "Cairo", "Segoe UI", sans-serif`;
      ctx.globalAlpha = 0.85;
      ctx.fillText(params.subtitleAr, w * 0.5, h * 0.72, w - 40);
      ctx.globalAlpha = 1;
    } else {
      ctx.font = `700 ${Math.floor(h * 0.44)}px "Cairo", "Segoe UI", sans-serif`;
      ctx.fillText(params.titleAr, w * 0.5, h * 0.52, w - 36);
    }

    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textureCache.set(cacheKey, tex);
  }

  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.42,
    metalness: 0.08,
    emissive: params.emissive ? new THREE.Color(params.bgColor) : new THREE.Color('#000000'),
    emissiveMap: params.emissive ? tex : null,
    emissiveIntensity: params.emissive ? 0.35 : 0,
  });
}

export function createHouseNumberMesh(
  numberText: string,
  bgColor = '#1e3a5f',
  textColor = '#faf6ee'
): THREE.Mesh {
  const mat = createArabicSignMaterial({
    key: `housenum_${numberText}_${bgColor}`,
    titleAr: `رقم ${numberText}`,
    bgColor,
    textColor,
    borderColor: '#d69f4c',
    widthPx: 256,
    heightPx: 128,
  });
  return new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.06), mat);
}

export function createBillboardSign(
  key: string,
  titleAr: string,
  subtitleAr: string,
  bgColor = '#172536'
): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#2b3036',
    roughness: 0.45,
    metalness: 0.75,
  });

  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), metalMat);
  postL.position.set(-2.1, 2.2, 0);
  postL.castShadow = true;
  g.add(postL);

  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), metalMat);
  postR.position.set(2.1, 2.2, 0);
  postR.castShadow = true;
  g.add(postR);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.1, 0.18), metalMat);
  frame.position.set(0, 4.4, 0);
  frame.castShadow = true;
  g.add(frame);

  const faceMat = createArabicSignMaterial({
    key: `billboard_${key}`,
    titleAr,
    subtitleAr,
    bgColor,
    textColor: '#faf6ee',
    borderColor: '#d69f4c',
    emissive: true,
    widthPx: 640,
    heightPx: 256,
  });

  const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 1.85), faceMat);
  faceFront.position.set(0, 4.4, 0.1);
  g.add(faceFront);

  const faceBack = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 1.85), faceMat);
  faceBack.position.set(0, 4.4, -0.1);
  faceBack.rotation.y = Math.PI;
  g.add(faceBack);

  return g;
}
