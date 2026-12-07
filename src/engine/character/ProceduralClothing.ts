import * as THREE from 'three';
import {
  PolyClothingOption,
  PolyHairOption,
  PolyPantsOption,
  PolyShoesOption,
} from '../../types/poly';
import {
  applyAnatomicalSkinWeights,
  applySkirtSkinWeights,
  CANONICAL_LANDMARKS,
  createAnatomicalTubeGeometry,
  mergeCompatibleGeometries,
} from './ProceduralBodyGeometry';

export interface ClothingBuildResult {
  topGeometry: THREE.BufferGeometry | null;
  bottomGeometry: THREE.BufferGeometry | null;
  shoesGeometry: THREE.BufferGeometry | null;
  accentGeometry: THREE.BufferGeometry | null;
  accentColor: string;
  accentRoughness: number;
  accentMetalness: number;
  coversUpperArms: boolean;
  coversFullArms: boolean;
  coversLegs: boolean;
  coversFeet: boolean;
  includesHeadWrap: boolean;
  topRoughness: number;
  bottomRoughness: number;
}

export interface ClothingDefinition {
  id: PolyClothingOption;
  categoryAr: string;
  coversUpperArms: boolean;
  coversFullArms: boolean;
  fullLengthRobe: boolean;
  topRoughness: number;
  defaultAccentColor: string;
  buildTop: (
    gender: 'male' | 'female',
    clothingColor: string
  ) => { main: THREE.BufferGeometry; accent: THREE.BufferGeometry | null };
}

/**
 * Helper: Builds a sculpted torso garment shell using LatheGeometry matching the
 * anatomical torso contours with customizable collar height, hem length, flare, and subtle pleats.
 */
function buildTorsoGarmentShell(opts: {
  gender: 'male' | 'female';
  bottomY: number;
  topY: number;
  offset: number;
  hemRadiusExtra?: number;
  pleats?: number;
  pleatDepth?: number;
  openFrontGap?: boolean;
}): THREE.BufferGeometry {
  const isFemale = opts.gender === 'female';
  const rBottom =
    (opts.bottomY < 0.5 ? 0.24 : 0.162) + opts.offset + (opts.hemRadiusExtra ?? 0);

  const rawProfile: [number, number][] = [];
  if (opts.bottomY < 0.7) {
    rawProfile.push([rBottom, opts.bottomY]);
    rawProfile.push([0.195 + opts.offset, (opts.bottomY + 0.88) * 0.5]);
  } else {
    rawProfile.push([0.158 + opts.offset, opts.bottomY]);
  }

  const anchors: [number, number][] = [
    [0.162 + opts.offset, 0.91],
    [isFemale ? 0.128 + opts.offset : 0.140 + opts.offset, 1.07],
    [isFemale ? 0.144 + opts.offset : 0.157 + opts.offset, 1.19],
    [isFemale ? 0.158 + opts.offset : 0.172 + opts.offset, 1.32],
    [isFemale ? 0.150 + opts.offset : 0.168 + opts.offset, 1.39],
    [0.132 + opts.offset * 0.85, 1.448],
    [0.070 + opts.offset * 0.4, opts.topY],
  ];

  for (const [r, y] of anchors) {
    if (y > opts.bottomY + 0.02 && y <= opts.topY + 0.005) {
      rawProfile.push([r, y]);
    }
  }

  const rawPts = rawProfile.map(([r, y]) => new THREE.Vector2(r, y));
  const smoothProfile =
    rawPts.length >= 4
      ? new THREE.SplineCurve(rawPts).getPoints(opts.bottomY < 0.7 ? 26 : 18)
      : rawPts;
  const geo = new THREE.LatheGeometry(smoothProfile, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const neckBlend = THREE.MathUtils.smoothstep(y, 1.43, 1.49);
    const robeBlend = THREE.MathUtils.smoothstep(y, 0.92, 0.35);

    const xScale = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(isFemale ? 1.13 : 1.19, 1.02, robeBlend),
      1.0,
      neckBlend
    );
    const zScale = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.77, 0.94, robeBlend), 1.0, neckBlend);

    x *= xScale;
    z *= zScale;

    if (opts.pleats && opts.pleatDepth && y < 0.95) {
      const angle = Math.atan2(z, x);
      const pleat = Math.sin(angle * opts.pleats) * opts.pleatDepth * THREE.MathUtils.smoothstep(y, 0.95, opts.bottomY);
      const len = Math.hypot(x, z) || 1;
      x += (x / len) * pleat;
      z += (z / len) * pleat;
    }

    const shoulderMask = Math.exp(-Math.pow((y - 1.38) / 0.065, 2));
    x *= 1 + shoulderMask * (isFemale ? 0.09 : 0.16);

    const lumbarCurve = Math.exp(-Math.pow((y - 1.08) / 0.11, 2)) * 0.013;
    const chestCurve = Math.exp(-Math.pow((y - 1.31) / 0.12, 2)) * -0.007;
    z += lumbarCurve + chestCurve;

    if (z > 0.02 && y > 1.15 && y < 1.43) {
      const chestFront = Math.exp(-Math.pow((y - 1.30) / 0.075, 2));
      z += chestFront * (isFemale ? 0.027 : 0.017);
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted garment sleeves along the exact CatmullRomCurve3 arm paths,
 * smoothly joining the torso deltoid socket without protruding corners or skin gaps.
 */
function buildSleevesGeometry(opts: {
  lengthFraction: number; // e.g. 0.42 for short sleeve, 0.96 for full wrist sleeve
  radiusOffset: number;
  cuffFlare?: number;
}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1] as const) {
    const basePts = side === 1 ? CANONICAL_LANDMARKS.leftArmPoints : CANONICAL_LANDMARKS.rightArmPoints;
    const fullCurve = new THREE.CatmullRomCurve3(basePts, false, 'catmullrom', 0.45);
    const subPts: THREE.Vector3[] = [];
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const pt = fullCurve.getPointAt((i / steps) * opts.lengthFraction);
      if (i === 0) {
        pt.y -= 0.006;
      }
      subPts.push(pt);
    }
    const subCurve = new THREE.CatmullRomCurve3(subPts, false, 'catmullrom', 0.45);

    const sleeve = createAnatomicalTubeGeometry(subCurve, 18, 16, (t) => {
      const globalT = t * opts.lengthFraction;
      let r = 0.056;
      if (globalT < 0.22) {
        r = THREE.MathUtils.lerp(0.062, 0.056, globalT / 0.22);
      } else if (globalT < 0.5) {
        r = THREE.MathUtils.lerp(0.056, 0.048, (globalT - 0.22) / 0.28);
      } else {
        r = THREE.MathUtils.lerp(0.048, 0.039, (globalT - 0.5) / 0.5);
      }
      r += opts.radiusOffset;
      if (t < 0.08) {
        r *= THREE.MathUtils.lerp(0.95, 1.0, THREE.MathUtils.smoothstep(t, 0.0, 0.08));
      }
      if (opts.cuffFlare && t > 0.78) {
        r += opts.cuffFlare * THREE.MathUtils.smoothstep(t, 0.78, 1.0);
      }
      return { rx: r * 1.02, rz: r * 0.95 };
    });

    applyAnatomicalSkinWeights(sleeve, side === 1 ? 'arm_L' : 'arm_R');
    parts.push(sleeve);
  }
  return mergeCompatibleGeometries(parts);
}

/**
 * Extensible Registry of all 7+ Sudanese & Occupational Clothing Systems.
 */
export const CLOTHING_REGISTRY: Record<PolyClothingOption, ClothingDefinition> = {
  جلابية: {
    id: 'جلابية',
    categoryAr: 'زي سوداني تقليدي',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: true,
    topRoughness: 0.78,
    defaultAccentColor: '#d6a456',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const robe = buildTorsoGarmentShell({
        gender,
        bottomY: 0.30,
        topY: 1.49,
        offset: 0.016,
        hemRadiusExtra: 0.012,
        pleats: 10,
        pleatDepth: 0.006,
      });
      // Smooth 4-bone blend: upper follows torso, lower tracks both hips + knees cleanly
      applySkirtSkinWeights(robe, 0.30, 0.90, 0.92);
      mainParts.push(robe);

      // Wide flowing Jalabiya sleeves
      const sleeves = buildSleevesGeometry({
        lengthFraction: 0.94,
        radiusOffset: 0.014,
        cuffFlare: 0.012,
      });
      mainParts.push(sleeves);

      // Raised collar band around neck
      const collar = new THREE.CylinderGeometry(0.068, 0.074, 0.042, 20, 1, true);
      collar.translate(0, 1.49, 0.008);
      applyAnatomicalSkinWeights(collar, 'torso_neck');
      mainParts.push(collar);

      // Embroidered chest placket trim (accent)
      const placket = new THREE.BoxGeometry(0.038, 0.24, 0.018);
      placket.translate(0, 1.33, 0.145);
      applyAnatomicalSkinWeights(placket, 'torso_neck');

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: placket,
      };
    },
  },

  'توب سوداني': {
    id: 'توب سوداني',
    categoryAr: 'الزي النسائي السوداني',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: true,
    topRoughness: 0.72,
    defaultAccentColor: '#d9a441',
    buildTop: () => {
      const mainParts: THREE.BufferGeometry[] = [];
      // Modest draped inner gown
      const gown = buildTorsoGarmentShell({
        gender: 'female',
        bottomY: 0.27,
        topY: 1.48,
        offset: 0.014,
        hemRadiusExtra: 0.014,
        pleats: 8,
        pleatDepth: 0.005,
      });
      applySkirtSkinWeights(gown, 0.27, 0.90, 0.90);
      mainParts.push(gown);

      // Sleeves
      mainParts.push(buildSleevesGeometry({ lengthFraction: 0.94, radiusOffset: 0.011 }));

      // Diagonal Sudanese Thobe wrap sash draped over torso & left shoulder
      const sashCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.18, 0.72, 0.13),
        new THREE.Vector3(0.0, 1.06, 0.165),
        new THREE.Vector3(0.15, 1.38, 0.115),
        new THREE.Vector3(0.12, 1.44, -0.10),
        new THREE.Vector3(-0.08, 1.15, -0.155),
      ]);
      const sash = createAnatomicalTubeGeometry(sashCurve, 22, 10, () => ({ rx: 0.055, rz: 0.018 }));
      applyAnatomicalSkinWeights(sash, 'torso_neck');

      // Thobe head-drape (طرحة التوب) curving from crown down back of neck
      const headDrape = new THREE.SphereGeometry(0.128, 22, 16, Math.PI * 0.18, Math.PI * 1.64, 0, Math.PI * 0.68);
      headDrape.rotateY(Math.PI * 0.5);
      headDrape.scale(0.96, 1.15, 1.06);
      headDrape.translate(0, 1.665, -0.012);
      applyAnatomicalSkinWeights(headDrape, 'head');
      mainParts.push(headDrape);

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: sash,
      };
    },
  },

  تيشيرت: {
    id: 'تيشيرت',
    categoryAr: 'ملابس مدنية يومية',
    coversUpperArms: true,
    coversFullArms: false,
    fullLengthRobe: false,
    topRoughness: 0.76,
    defaultAccentColor: '#e2e8f0',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const torso = buildTorsoGarmentShell({
        gender,
        bottomY: 0.87,
        topY: 1.465,
        offset: 0.008,
      });
      applyAnatomicalSkinWeights(torso, 'torso_neck');
      mainParts.push(torso);

      const sleeves = buildSleevesGeometry({
        lengthFraction: 0.40,
        radiusOffset: 0.009,
        cuffFlare: 0.003,
      });
      mainParts.push(sleeves);

      // Crew neck collar trim
      const collar = new THREE.TorusGeometry(0.068, 0.010, 8, 22);
      collar.rotateX(Math.PI / 2 - 0.15);
      collar.translate(0, 1.47, 0.012);
      applyAnatomicalSkinWeights(collar, 'torso_neck');

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: collar,
      };
    },
  },

  فنيلة: {
    id: 'فنيلة',
    categoryAr: 'ملابس مدنية يومية',
    coversUpperArms: false,
    coversFullArms: false,
    fullLengthRobe: false,
    topRoughness: 0.78,
    defaultAccentColor: '#cbd5e1',
    buildTop: (gender) => {
      const torso = buildTorsoGarmentShell({
        gender,
        bottomY: 0.88,
        topY: 1.43,
        offset: 0.006,
      });
      applyAnatomicalSkinWeights(torso, 'torso_neck');
      return { main: torso, accent: null };
    },
  },

  قميص: {
    id: 'قميص',
    categoryAr: 'ملابس الموظفين',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: false,
    topRoughness: 0.65,
    defaultAccentColor: '#1e293b',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const shirt = buildTorsoGarmentShell({
        gender,
        bottomY: 0.86,
        topY: 1.48,
        offset: 0.009,
      });
      applyAnatomicalSkinWeights(shirt, 'torso_neck');
      mainParts.push(shirt);

      const sleeves = buildSleevesGeometry({
        lengthFraction: 0.94,
        radiusOffset: 0.008,
      });
      mainParts.push(sleeves);

      // Folded Shirt Collar
      const collar = new THREE.CylinderGeometry(0.072, 0.078, 0.042, 18, 1, true);
      collar.translate(0, 1.485, 0.008);
      applyAnatomicalSkinWeights(collar, 'torso_neck');
      mainParts.push(collar);

      // Accent: Office ID lanyard + pocket badge + belt
      const accentParts: THREE.BufferGeometry[] = [];
      const badge = new THREE.BoxGeometry(0.045, 0.065, 0.014);
      badge.translate(-0.075, 1.24, 0.145);
      applyAnatomicalSkinWeights(badge, 'torso_neck');
      accentParts.push(badge);

      const belt = new THREE.CylinderGeometry(0.144, 0.148, 0.04, 24);
      belt.scale(1.16, 1, 0.78);
      belt.translate(0, 0.91, 0.005);
      applyAnatomicalSkinWeights(belt, 'torso_neck');
      accentParts.push(belt);

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: mergeCompatibleGeometries(accentParts),
      };
    },
  },

  بدلة: {
    id: 'بدلة',
    categoryAr: 'ملابس رسمية',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: false,
    topRoughness: 0.54,
    defaultAccentColor: '#8f1d1d',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const jacket = buildTorsoGarmentShell({
        gender,
        bottomY: 0.78,
        topY: 1.47,
        offset: 0.016,
        hemRadiusExtra: 0.01,
      });
      applyAnatomicalSkinWeights(jacket, 'torso_neck');
      mainParts.push(jacket);

      const sleeves = buildSleevesGeometry({
        lengthFraction: 0.94,
        radiusOffset: 0.012,
      });
      mainParts.push(sleeves);

      // Structured blazer lapels
      for (const side of [1, -1]) {
        const lapel = new THREE.BoxGeometry(0.045, 0.24, 0.022);
        lapel.rotateZ(side * 0.16);
        lapel.translate(side * 0.048, 1.33, 0.142);
        applyAnatomicalSkinWeights(lapel, 'torso_neck');
        mainParts.push(lapel);
      }

      // Accent: Tie + White Dress Shirt V-front
      const tie = new THREE.CylinderGeometry(0.014, 0.025, 0.25, 6);
      tie.translate(0, 1.27, 0.152);
      applyAnatomicalSkinWeights(tie, 'torso_neck');

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: tie,
      };
    },
  },

  'ملابس عمال': {
    id: 'ملابس عمال',
    categoryAr: 'ملابس العمال',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: false,
    topRoughness: 0.82,
    defaultAccentColor: '#ea580c',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const shirt = buildTorsoGarmentShell({
        gender,
        bottomY: 0.85,
        topY: 1.47,
        offset: 0.01,
      });
      applyAnatomicalSkinWeights(shirt, 'torso_neck');
      mainParts.push(shirt);

      mainParts.push(buildSleevesGeometry({ lengthFraction: 0.92, radiusOffset: 0.01 }));

      // Accent: High-Visibility Safety Vest shell over torso
      const vest = buildTorsoGarmentShell({
        gender,
        bottomY: 0.92,
        topY: 1.44,
        offset: 0.021,
      });
      applyAnatomicalSkinWeights(vest, 'torso_neck');

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: vest,
      };
    },
  },

  'لبس طبيب': {
    id: 'لبس طبيب',
    categoryAr: 'ملابس المهن الطبية',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: false,
    topRoughness: 0.62,
    defaultAccentColor: '#0284c7',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      // Knee-length white Doctor Lab Coat
      const coat = buildTorsoGarmentShell({
        gender,
        bottomY: 0.56,
        topY: 1.47,
        offset: 0.016,
        hemRadiusExtra: 0.025,
      });
      applySkirtSkinWeights(coat, 0.54, 0.90, 0.52);
      mainParts.push(coat);
      mainParts.push(buildSleevesGeometry({ lengthFraction: 0.94, radiusOffset: 0.012 }));

      // Accent: Medical stethoscope curved around neck + inner scrub collar
      const stethCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.065, 1.45, 0.07),
        new THREE.Vector3(-0.075, 1.49, -0.04),
        new THREE.Vector3(0.0, 1.50, -0.08),
        new THREE.Vector3(0.075, 1.49, -0.04),
        new THREE.Vector3(0.065, 1.45, 0.07),
        new THREE.Vector3(0.055, 1.31, 0.148),
      ]);
      const steth = createAnatomicalTubeGeometry(stethCurve, 20, 8, () => ({ rx: 0.008, rz: 0.008 }));
      applyAnatomicalSkinWeights(steth, 'torso_neck');

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: steth,
      };
    },
  },

  'لبس شرطة': {
    id: 'لبس شرطة',
    categoryAr: 'ملابس الشرطة والأمن',
    coversUpperArms: true,
    coversFullArms: true,
    fullLengthRobe: false,
    topRoughness: 0.58,
    defaultAccentColor: '#d4af37',
    buildTop: (gender) => {
      const mainParts: THREE.BufferGeometry[] = [];
      const tunic = buildTorsoGarmentShell({
        gender,
        bottomY: 0.80,
        topY: 1.48,
        offset: 0.013,
      });
      applyAnatomicalSkinWeights(tunic, 'torso_neck');
      mainParts.push(tunic);
      mainParts.push(buildSleevesGeometry({ lengthFraction: 0.94, radiusOffset: 0.01 }));

      const accentParts: THREE.BufferGeometry[] = [];
      // Shoulder Epaulets
      for (const side of [1, -1]) {
        const ep = new THREE.BoxGeometry(0.09, 0.014, 0.042);
        ep.rotateZ(-side * 0.15);
        ep.translate(side * 0.155, 1.445, -0.005);
        applyAnatomicalSkinWeights(ep, 'torso_neck');
        accentParts.push(ep);
      }
      // Police Chest Badge & Utility Belt Buckle
      const badge = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8);
      badge.rotateX(Math.PI / 2);
      badge.translate(0.075, 1.32, 0.152);
      applyAnatomicalSkinWeights(badge, 'torso_neck');
      accentParts.push(badge);

      const buckle = new THREE.BoxGeometry(0.055, 0.042, 0.022);
      buckle.translate(0, 0.92, 0.13);
      applyAnatomicalSkinWeights(buckle, 'torso_neck');
      accentParts.push(buckle);

      return {
        main: mergeCompatibleGeometries(mainParts),
        accent: mergeCompatibleGeometries(accentParts),
      };
    },
  },
};

/**
 * Builds Trousers / Sirwal / Shorts along the leg CatmullRomCurve3 paths.
 */
const pantsGeometryCache = new Map<string, THREE.BufferGeometry>();

export function buildPantsGeometry(
  pantsStyle: PolyPantsOption,
  isFullRobe: boolean
): THREE.BufferGeometry | null {
  const cacheKey = `${pantsStyle}|${isFullRobe ? 1 : 0}`;
  const cached = pantsGeometryCache.get(cacheKey);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];
  const isShorts = pantsStyle === 'شورت' && !isFullRobe;
  const minFraction = isFullRobe ? 0.72 : 0.0;
  const maxFraction = isShorts ? 0.44 : 0.96;

  // Under a full robe (Jalabiya/Thobe), skip upper thigh tubes completely so inner pants
  // NEVER poke through the outer robe front/back during running, leaving clean lower Sirwal cuffs.
  if (!isFullRobe) {
    const pelvisCover = new THREE.CylinderGeometry(0.142, 0.148, 0.13, 22);
    pelvisCover.scale(1.12, 1, 0.75);
    pelvisCover.translate(0, 0.895, 0);
    applyAnatomicalSkinWeights(pelvisCover, 'torso_neck');
    parts.push(pelvisCover);
  }

  for (const side of [1, -1] as const) {
    const basePts = side === 1 ? CANONICAL_LANDMARKS.leftLegPoints : CANONICAL_LANDMARKS.rightLegPoints;
    const fullCurve = new THREE.CatmullRomCurve3(basePts, false, 'catmullrom', 0.45);
    const subPts: THREE.Vector3[] = [];
    const steps = isFullRobe ? 4 : 6;
    for (let i = 0; i <= steps; i++) {
      const frac = THREE.MathUtils.lerp(minFraction, maxFraction, i / steps);
      subPts.push(fullCurve.getPointAt(frac));
    }
    const subCurve = new THREE.CatmullRomCurve3(subPts, false, 'catmullrom', 0.45);

    const legCloth = createAnatomicalTubeGeometry(subCurve, isFullRobe ? 10 : 20, 14, (t) => {
      const gt = THREE.MathUtils.lerp(minFraction, maxFraction, t);
      let r = 0.072;
      if (gt < 0.48) {
        r = THREE.MathUtils.lerp(0.092, 0.068, gt / 0.48);
      } else if (gt < 0.78) {
        r = THREE.MathUtils.lerp(0.068, 0.066, (gt - 0.48) / 0.30);
      } else {
        r = THREE.MathUtils.lerp(0.066, 0.054, (gt - 0.78) / 0.22);
      }
      if (isFullRobe) {
        r *= 0.84;
      } else if (pantsStyle === 'جلابية') {
        r += 0.008; // Loose Sudanese Sirwal cut
      }
      return { rx: r, rz: r * 1.04 };
    });

    applyAnatomicalSkinWeights(legCloth, side === 1 ? 'leg_L' : 'leg_R');
    parts.push(legCloth);
  }

  const merged = mergeCompatibleGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingBox();
  merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
  merged.userData.__sharedCached = true;
  pantsGeometryCache.set(cacheKey, merged);
  return merged;
}

/**
 * Builds sculpted Shoes (Markoub / Sneakers / Boots) grounded cleanly at y = 0.00.
 */
const shoesGeometryCache = new Map<PolyShoesOption, THREE.BufferGeometry>();

export function buildShoesGeometry(shoesStyle: PolyShoesOption): THREE.BufferGeometry {
  const cached = shoesGeometryCache.get(shoesStyle);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];

  for (const side of [1, -1] as const) {
    const ankle = side === 1 ? CANONICAL_LANDMARKS.leftLegPoints[5] : CANONICAL_LANDMARKS.rightLegPoints[5];
    const footParts: THREE.BufferGeometry[] = [];

    // Grounded outsole
    const sole = new THREE.CapsuleGeometry(0.044, 0.11, 6, 12);
    sole.rotateX(Math.PI / 2);
    sole.scale(1.02, 0.35, 1.05);
    sole.translate(ankle.x, 0.016, 0.048);
    footParts.push(sole);

    if (shoesStyle === 'سفنجة') {
      // Sudanese Markoub / Sandal upper (sleek curved leather toe + low heel cup)
      const upper = new THREE.CapsuleGeometry(0.040, 0.085, 6, 12);
      upper.rotateX(Math.PI / 2);
      upper.scale(0.95, 0.60, 1.0);
      upper.translate(ankle.x, 0.036, 0.052);
      footParts.push(upper);
    } else if (shoesStyle === 'جزمة') {
      // High-collar formal or work boot
      const upper = new THREE.CapsuleGeometry(0.044, 0.10, 6, 12);
      upper.rotateX(Math.PI / 2);
      upper.scale(1.0, 0.72, 1.04);
      upper.translate(ankle.x, 0.042, 0.048);
      footParts.push(upper);

      const cuff = new THREE.CylinderGeometry(0.048, 0.048, 0.095, 14);
      cuff.translate(ankle.x, 0.085, ankle.z + 0.004);
      footParts.push(cuff);
    } else {
      // Sneakers (كوتشي)
      const upper = new THREE.CapsuleGeometry(0.043, 0.098, 6, 12);
      upper.rotateX(Math.PI / 2);
      upper.scale(1.0, 0.70, 1.02);
      upper.translate(ankle.x, 0.040, 0.048);
      footParts.push(upper);

      const collar = new THREE.CylinderGeometry(0.044, 0.046, 0.045, 14);
      collar.translate(ankle.x, 0.068, ankle.z + 0.002);
      footParts.push(collar);
    }

    const footGeo = mergeCompatibleGeometries(footParts);
    footParts.forEach((p) => p.dispose());
    applyAnatomicalSkinWeights(footGeo, side === 1 ? 'foot_L' : 'foot_R');
    parts.push(footGeo);
  }

  const merged = mergeCompatibleGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingBox();
  merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
  merged.userData.__sharedCached = true;
  shoesGeometryCache.set(shoesStyle, merged);
  return merged;
}

const hairHeadwearCache = new Map<
  string,
  {
    hairGeo: THREE.BufferGeometry | null;
    headwearGeo: THREE.BufferGeometry | null;
    headwearBandGeo: THREE.BufferGeometry | null;
  }
>();

/**
 * Builds hair & headwear geometries bound cleanly to the Head bone.
 */
export function buildHairAndHeadwearGeometry(
  hairStyle: PolyHairOption,
  clothingStyle: PolyClothingOption
): {
  hairGeo: THREE.BufferGeometry | null;
  headwearGeo: THREE.BufferGeometry | null;
  headwearBandGeo: THREE.BufferGeometry | null;
} {
  const isPolice = clothingStyle === 'لبس شرطة';
  const cacheKey = `${hairStyle}|${isPolice ? 1 : 0}`;
  const cached = hairHeadwearCache.get(cacheKey);
  if (cached) return cached;

  const r = CANONICAL_LANDMARKS.headRadius;
  const cy = CANONICAL_LANDMARKS.headCenterY;

  let hairGeo: THREE.BufferGeometry | null = null;
  let headwearGeo: THREE.BufferGeometry | null = null;
  let headwearBandGeo: THREE.BufferGeometry | null = null;

  if (hairStyle === 'قصير') {
    const cap = new THREE.SphereGeometry(r * 1.03, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(0.92, 1.15, 1.04);
    cap.translate(0, cy + 0.008, -0.006);
    applyAnatomicalSkinWeights(cap, 'head');
    hairGeo = cap;
  } else if (hairStyle === 'طويل') {
    const parts: THREE.BufferGeometry[] = [];
    const crown = new THREE.SphereGeometry(r * 1.05, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
    crown.scale(0.93, 1.16, 1.05);
    crown.translate(0, cy + 0.008, -0.008);
    parts.push(crown);

    const drape = new THREE.CylinderGeometry(r * 0.88, r * 1.04, 0.22, 18, 1, false, Math.PI * 0.62, Math.PI * 0.76);
    drape.translate(0, cy - 0.065, -0.025);
    parts.push(drape);

    hairGeo = mergeCompatibleGeometries(parts);
    parts.forEach((p) => p.dispose());
    applyAnatomicalSkinWeights(hairGeo, 'head');
  } else if (hairStyle === 'كيرلي') {
    const afro = new THREE.SphereGeometry(r * 1.18, 20, 16);
    afro.scale(0.98, 1.12, 1.05);
    afro.translate(0, cy + 0.022, -0.01);
    applyAnatomicalSkinWeights(afro, 'head');
    hairGeo = afro;
  }

  // Headwear (Tagia, Police Cap, Baseball Cap)
  if (hairStyle === 'طاقية') {
    const tagia = new THREE.CylinderGeometry(r * 0.94, r * 1.01, 0.088, 22);
    tagia.scale(0.94, 1, 1.04);
    tagia.translate(0, cy + 0.095, -0.004);
    applyAnatomicalSkinWeights(tagia, 'head');
    headwearGeo = tagia;

    const band = new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.018, 22);
    band.scale(0.94, 1, 1.04);
    band.translate(0, cy + 0.06, -0.004);
    applyAnatomicalSkinWeights(band, 'head');
    headwearBandGeo = band;
  } else if (hairStyle === 'كاب' || isPolice) {
    const parts: THREE.BufferGeometry[] = [];
    const dome = new THREE.SphereGeometry(r * 1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    dome.scale(0.95, 1.08, 1.05);
    dome.translate(0, cy + 0.015, -0.005);
    parts.push(dome);

    const visor = new THREE.CylinderGeometry(r * 0.96, r * 1.08, 0.014, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
    visor.rotateX(0.14);
    visor.translate(0, cy + 0.028, 0.070);
    parts.push(visor);

    headwearGeo = mergeCompatibleGeometries(parts);
    parts.forEach((p) => p.dispose());
    applyAnatomicalSkinWeights(headwearGeo, 'head');
  }

  for (const g of [hairGeo, headwearGeo, headwearBandGeo]) {
    if (g) {
      g.computeBoundingBox();
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
      g.userData.__sharedCached = true;
    }
  }

  const res = { hairGeo, headwearGeo, headwearBandGeo };
  hairHeadwearCache.set(cacheKey, res);
  return res;
}

const topClothingCache = new Map<
  string,
  { main: THREE.BufferGeometry; accent: THREE.BufferGeometry | null }
>();

/**
 * High-level builder combining selected clothing, pants, shoes, and headwear.
 */
export function buildFullClothingPackage(opts: {
  gender: 'male' | 'female';
  clothingStyle: PolyClothingOption;
  clothingColor: string;
  pantsStyle: PolyPantsOption;
  shoesStyle: PolyShoesOption;
}): ClothingBuildResult {
  const def = CLOTHING_REGISTRY[opts.clothingStyle] ?? CLOTHING_REGISTRY['جلابية'];
  const topKey = `${def.id}|${opts.gender}`;
  let topPack = topClothingCache.get(topKey);
  if (!topPack) {
    const built = def.buildTop(opts.gender, opts.clothingColor);
    built.main.computeBoundingBox();
    built.main.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
    built.main.userData.__sharedCached = true;
    if (built.accent) {
      built.accent.computeBoundingBox();
      built.accent.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
      built.accent.userData.__sharedCached = true;
    }
    topPack = built;
    topClothingCache.set(topKey, topPack);
  }
  const { main: topGeometry, accent: accentGeometry } = topPack;

  const bottomGeometry = buildPantsGeometry(opts.pantsStyle, def.fullLengthRobe);
  const shoesGeometry = buildShoesGeometry(opts.shoesStyle);

  const bottomRoughness =
    opts.pantsStyle === 'قماش' ? 0.68 : opts.pantsStyle === 'جلابية' ? 0.78 : 0.82;

  return {
    topGeometry,
    bottomGeometry,
    shoesGeometry,
    accentGeometry,
    accentColor: def.defaultAccentColor,
    accentRoughness: opts.clothingStyle === 'لبس شرطة' ? 0.32 : 0.58,
    accentMetalness: opts.clothingStyle === 'لبس شرطة' ? 0.65 : 0.04,
    coversUpperArms: def.coversUpperArms,
    coversFullArms: def.coversFullArms,
    coversLegs: opts.pantsStyle !== 'شورت' || def.fullLengthRobe,
    coversFeet: true,
    includesHeadWrap: opts.clothingStyle === 'توب سوداني',
    topRoughness: def.topRoughness,
    bottomRoughness,
  };
}
