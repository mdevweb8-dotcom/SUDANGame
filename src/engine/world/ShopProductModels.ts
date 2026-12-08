import * as THREE from 'three';
import { ShopProductModelId } from '../../types/shop';

const PROD_MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function getMat(
  color: string,
  roughness = 0.55,
  metalness = 0.05,
  transparent = false,
  opacity = 1
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}_${transparent ? 1 : 0}_${opacity.toFixed(2)}`;
  let mat = PROD_MAT_CACHE.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      transparent,
      opacity,
    });
    mat.userData.__sharedCached = true;
    PROD_MAT_CACHE.set(key, mat);
  }
  return mat;
}

// Shared cached geometries across all shop product meshes (Android & Windows friendly)
const GEO = {
  // Water Bottle
  bottleBase: new THREE.CylinderGeometry(0.044, 0.048, 0.16, 10),
  bottleShoulder: new THREE.CylinderGeometry(0.018, 0.044, 0.045, 10),
  bottleCap: new THREE.CylinderGeometry(0.02, 0.02, 0.022, 10),
  bottleLabel: new THREE.CylinderGeometry(0.0465, 0.0465, 0.065, 10),

  // Juice Pack (Tetra Pak carton + straw/cap)
  juiceBox: new THREE.BoxGeometry(0.085, 0.19, 0.065),
  juiceTopFold: new THREE.BoxGeometry(0.088, 0.018, 0.068),
  juiceCap: new THREE.CylinderGeometry(0.014, 0.014, 0.018, 8),
  juiceBand: new THREE.BoxGeometry(0.087, 0.08, 0.067),

  // Soda Can
  canBody: new THREE.CylinderGeometry(0.038, 0.038, 0.145, 12),
  canRimTop: new THREE.CylinderGeometry(0.035, 0.038, 0.012, 12),
  canRimBottom: new THREE.CylinderGeometry(0.038, 0.034, 0.01, 12),
  canStripe: new THREE.CylinderGeometry(0.039, 0.039, 0.042, 12),

  // Rice Sack (5kg plump bag + tied neck + emblem)
  riceBody: new THREE.BoxGeometry(0.24, 0.30, 0.15),
  riceCollar: new THREE.BoxGeometry(0.22, 0.045, 0.09),
  riceLabel: new THREE.BoxGeometry(0.14, 0.14, 0.156),

  // Sugar Sack (10kg tall sack + green stripe + ear corners)
  sugarBody: new THREE.BoxGeometry(0.28, 0.38, 0.18),
  sugarFold: new THREE.BoxGeometry(0.29, 0.05, 0.10),
  sugarStripe: new THREE.BoxGeometry(0.284, 0.10, 0.184),

  // Canned Ful (ribbed tin + rims + label)
  tinBody: new THREE.CylinderGeometry(0.062, 0.062, 0.15, 12),
  tinRim: new THREE.CylinderGeometry(0.064, 0.064, 0.014, 12),
  tinLabel: new THREE.CylinderGeometry(0.063, 0.063, 0.10, 12),

  // Laundry Soap Carton
  soapBox: new THREE.BoxGeometry(0.18, 0.22, 0.09),
  soapTop: new THREE.BoxGeometry(0.184, 0.025, 0.094),
  soapPanel: new THREE.BoxGeometry(0.13, 0.12, 0.094),

  // Fresh Bread Loaf
  breadLoaf: new THREE.CapsuleGeometry(0.055, 0.16, 4, 8),
  breadWrap: new THREE.BoxGeometry(0.11, 0.08, 0.12),

  // Tea Carton
  cartonBox: new THREE.BoxGeometry(0.22, 0.18, 0.16),
  cartonTape: new THREE.BoxGeometry(0.224, 0.024, 0.05),
  cartonBadge: new THREE.BoxGeometry(0.13, 0.10, 0.164),

  // Cooking Oil Bottle
  oilBody: new THREE.CylinderGeometry(0.058, 0.062, 0.21, 10),
  oilNeck: new THREE.CylinderGeometry(0.022, 0.055, 0.055, 10),
  oilHandle: new THREE.BoxGeometry(0.025, 0.11, 0.03),
  oilLabel: new THREE.CylinderGeometry(0.061, 0.062, 0.085, 10),
};

for (const g of Object.values(GEO)) {
  g.userData.__sharedCached = true;
}

/**
 * Creates a distinct, realistic multi-part procedural 3D product model anchored at bottom-center (y = 0).
 */
export function createDistinctShopProductMesh(
  modelId: ShopProductModelId,
  accentColor?: string
): THREE.Group {
  const g = new THREE.Group();
  g.name = `ProductModel_${modelId}`;

  switch (modelId) {
    case 'water_bottle': {
      const plasticMat = getMat('#bae6fd', 0.2, 0.05, true, 0.82);
      const capMat = getMat('#0284c7', 0.45, 0.05);
      const lblMat = getMat(accentColor || '#0ea5e9', 0.4, 0.02);

      const base = new THREE.Mesh(GEO.bottleBase, plasticMat);
      base.position.y = 0.08;
      g.add(base);

      const shoulder = new THREE.Mesh(GEO.bottleShoulder, plasticMat);
      shoulder.position.y = 0.182;
      g.add(shoulder);

      const cap = new THREE.Mesh(GEO.bottleCap, capMat);
      cap.position.y = 0.215;
      g.add(cap);

      const label = new THREE.Mesh(GEO.bottleLabel, lblMat);
      label.position.y = 0.095;
      g.add(label);
      break;
    }

    case 'juice_pack': {
      const cartonMat = getMat('#fef3c7', 0.65, 0.02);
      const mangoMat = getMat(accentColor || '#f59e0b', 0.45, 0.05);
      const capMat = getMat('#ea580c', 0.4, 0.05);

      const body = new THREE.Mesh(GEO.juiceBox, cartonMat);
      body.position.y = 0.095;
      g.add(body);

      const top = new THREE.Mesh(GEO.juiceTopFold, mangoMat);
      top.position.y = 0.195;
      g.add(top);

      const cap = new THREE.Mesh(GEO.juiceCap, capMat);
      cap.position.set(0.02, 0.212, 0.01);
      g.add(cap);

      const band = new THREE.Mesh(GEO.juiceBand, mangoMat);
      band.position.y = 0.10;
      g.add(band);
      break;
    }

    case 'soda_can': {
      const redMat = getMat(accentColor || '#dc2626', 0.28, 0.65);
      const metalMat = getMat('#e2e8f0', 0.2, 0.88);
      const stripeMat = getMat('#ffffff', 0.35, 0.1);

      const body = new THREE.Mesh(GEO.canBody, redMat);
      body.position.y = 0.078;
      g.add(body);

      const rimTop = new THREE.Mesh(GEO.canRimTop, metalMat);
      rimTop.position.y = 0.156;
      g.add(rimTop);

      const rimBot = new THREE.Mesh(GEO.canRimBottom, metalMat);
      rimBot.position.y = 0.005;
      g.add(rimBot);

      const stripe = new THREE.Mesh(GEO.canStripe, stripeMat);
      stripe.position.y = 0.088;
      g.add(stripe);
      break;
    }

    case 'rice_sack': {
      const sackMat = getMat(accentColor || '#f5ead6', 0.9, 0.0);
      const stitchMat = getMat('#b45309', 0.85, 0.0);
      const emblemMat = getMat('#991b1b', 0.7, 0.05);

      const body = new THREE.Mesh(GEO.riceBody, sackMat);
      body.position.y = 0.15;
      g.add(body);

      const collar = new THREE.Mesh(GEO.riceCollar, stitchMat);
      collar.position.y = 0.315;
      g.add(collar);

      const lbl = new THREE.Mesh(GEO.riceLabel, emblemMat);
      lbl.position.y = 0.16;
      g.add(lbl);
      break;
    }

    case 'sugar_sack': {
      const sackMat = getMat(accentColor || '#f8fafc', 0.88, 0.0);
      const foldMat = getMat('#cbd5e1', 0.82, 0.0);
      const stripeMat = getMat('#059669', 0.6, 0.05);

      const body = new THREE.Mesh(GEO.sugarBody, sackMat);
      body.position.y = 0.19;
      g.add(body);

      const fold = new THREE.Mesh(GEO.sugarFold, foldMat);
      fold.position.y = 0.395;
      g.add(fold);

      const stripe = new THREE.Mesh(GEO.sugarStripe, stripeMat);
      stripe.position.y = 0.21;
      g.add(stripe);
      break;
    }

    case 'canned_ful': {
      const metalMat = getMat('#cbd5e1', 0.25, 0.85);
      const lblMat = getMat(accentColor || '#d97706', 0.55, 0.05);

      const body = new THREE.Mesh(GEO.tinBody, metalMat);
      body.position.y = 0.078;
      g.add(body);

      const topRim = new THREE.Mesh(GEO.tinRim, metalMat);
      topRim.position.y = 0.153;
      g.add(topRim);

      const botRim = new THREE.Mesh(GEO.tinRim, metalMat);
      botRim.position.y = 0.007;
      g.add(botRim);

      const lbl = new THREE.Mesh(GEO.tinLabel, lblMat);
      lbl.position.y = 0.078;
      g.add(lbl);
      break;
    }

    case 'laundry_soap': {
      const boxMat = getMat(accentColor || '#10b981', 0.58, 0.02);
      const topMat = getMat('#ecfdf5', 0.5, 0.02);
      const badgeMat = getMat('#047857', 0.45, 0.05);

      const box = new THREE.Mesh(GEO.soapBox, boxMat);
      box.position.y = 0.11;
      g.add(box);

      const top = new THREE.Mesh(GEO.soapTop, topMat);
      top.position.y = 0.228;
      g.add(top);

      const badge = new THREE.Mesh(GEO.soapPanel, badgeMat);
      badge.position.y = 0.115;
      g.add(badge);
      break;
    }

    case 'fresh_bread': {
      const crustMat = getMat(accentColor || '#c88a42', 0.9, 0.0);
      const wrapMat = getMat('#fef3c7', 0.75, 0.0);

      const loaf = new THREE.Mesh(GEO.breadLoaf, crustMat);
      loaf.rotation.z = Math.PI * 0.5;
      loaf.position.y = 0.055;
      g.add(loaf);

      const wrap = new THREE.Mesh(GEO.breadWrap, wrapMat);
      wrap.position.y = 0.045;
      g.add(wrap);
      break;
    }

    case 'tea_carton': {
      const cardMat = getMat('#b48453', 0.85, 0.0);
      const tapeMat = getMat('#fde68a', 0.5, 0.05);
      const badgeMat = getMat(accentColor || '#7c2d12', 0.65, 0.05);

      const box = new THREE.Mesh(GEO.cartonBox, cardMat);
      box.position.y = 0.09;
      g.add(box);

      const tape = new THREE.Mesh(GEO.cartonTape, tapeMat);
      tape.position.y = 0.181;
      g.add(tape);

      const badge = new THREE.Mesh(GEO.cartonBadge, badgeMat);
      badge.position.y = 0.09;
      g.add(badge);
      break;
    }

    case 'cooking_oil': {
      const oilMat = getMat(accentColor || '#eab308', 0.25, 0.05, true, 0.88);
      const capMat = getMat('#dc2626', 0.45, 0.05);
      const lblMat = getMat('#fef9c3', 0.5, 0.02);

      const body = new THREE.Mesh(GEO.oilBody, oilMat);
      body.position.y = 0.105;
      g.add(body);

      const neck = new THREE.Mesh(GEO.oilNeck, oilMat);
      neck.position.y = 0.235;
      g.add(neck);

      const cap = new THREE.Mesh(GEO.bottleCap, capMat);
      cap.position.y = 0.27;
      g.add(cap);

      const handle = new THREE.Mesh(GEO.oilHandle, oilMat);
      handle.position.set(0.062, 0.145, 0);
      g.add(handle);

      const lbl = new THREE.Mesh(GEO.oilLabel, lblMat);
      lbl.position.y = 0.11;
      g.add(lbl);
      break;
    }
  }

  return g;
}
