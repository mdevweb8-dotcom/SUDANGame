/**
 * Smooth Procedural Humanoid Character Generator for Sudan Life RP
 *
 * 100% local & offline in Three.js code — zero external CDN / GLB / texture downloads.
 * - Organic human anatomy built with CatmullRomCurve3, variable-radius TubeGeometry,
 *   sculpted LatheGeometry, SphereGeometry, CapsuleGeometry, and BufferGeometryUtils.
 * - CanvasTexture procedural facial textures (512x512, SRGBColorSpace) with 3 expression
 *   states ('closed', 'slightly_open', 'talking_open') + real Morph Targets ('mouthOpen', 'blink').
 * - True 20-bone THREE.Skeleton & THREE.SkinnedMesh binding + THREE.AnimationMixer.
 * - Modular Sudanese & occupational 3D garments (Jalabiya, Sudanese Thobe, Casual, Formal Suit,
 *   Employee, Worker, Doctor, Police) with live hot-swappable geometry and resource disposal.
 */

import * as THREE from 'three';
import {
  DEFAULT_EQUIPPED_GEAR,
  DEFAULT_FACE_FEATURES,
  EquippedGearState,
  FaceFeatureSliders,
  PolyClothingOption,
  PolyEditorCustomization,
  PolyHairOption,
  PolyMustacheOption,
  PolyPantsOption,
  PolyShoesOption,
  UNIFIED_WORLD_SCALE,
} from '../../types/poly';
import { DetectedCharacterNodes } from './PolyCharacterCustomizer';
import { createContactShadowMesh } from './HumanoidRigHelper';
import {
  applyAnatomicalSkinWeights,
  buildAnatomicalSkinParts,
  CANONICAL_LANDMARKS,
  createHumanoidSkeleton,
  mergeCompatibleGeometries,
} from './ProceduralBodyGeometry';
import {
  buildSculptedHeadGeometry,
  FaceExpressionState,
  getProceduralFaceTexture,
} from './ProceduralFaceTexture';
import {
  buildFullClothingPackage,
  buildHairAndHeadwearGeometry,
} from './ProceduralClothing';
import {
  getProceduralHumanoidClips,
  HumanoidClipName,
} from './ProceduralAnimationClips';

export interface ProceduralHumanoidRig {
  root: THREE.Group;
  modelWrapper: THREE.Group;
  nodes: DetectedCharacterNodes;
  headGroup: THREE.Object3D;
  eyeAnchor: THREE.Object3D;
  carriedCrateMesh: THREE.Group;
  contactShadow: THREE.Mesh;
  skeleton: THREE.Skeleton;
  skeletonHelper?: THREE.SkeletonHelper;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  clipActions: Record<HumanoidClipName, THREE.AnimationAction>;
  headMesh: THREE.SkinnedMesh;
  eyeHeightLocal: number;
  materials: {
    skin: THREE.MeshStandardMaterial;
    head: THREE.MeshStandardMaterial;
    hair: THREE.MeshStandardMaterial;
    top: THREE.MeshStandardMaterial;
    bottom: THREE.MeshStandardMaterial;
    shoes: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    apron: THREE.MeshStandardMaterial;
  };
  setFirstPersonHeadHidden: (hidden: boolean) => void;
  setFaceExpression: (expr: FaceExpressionState) => void;
  setHeadMorphs: (mouthOpen: number, blink: number) => void;
  setSkeletonHelperVisible: (visible: boolean) => void;
  setWireframe: (wireframe: boolean) => void;
  getGeometryStats: () => { meshes: number; triangles: number; bones: number };
  applyCustomization: (custom: PolyEditorCustomization) => void;
  applyEquippedGear: (gear: EquippedGearState) => void;
  setWorkApronVisible: (visible: boolean) => void;
  dispose: () => void;
}

export interface HumanoidBuildOptions {
  gender?: 'male' | 'female';
  skinTone?: string;
  hairStyle?: PolyHairOption;
  hairColor?: string;
  mustacheStyle?: PolyMustacheOption;
  clothingStyle?: PolyClothingOption | 'work_apron';
  clothingColor?: string;
  pantsStyle?: PolyPantsOption;
  shoesStyle?: PolyShoesOption;
  pantsColor?: string;
  shoesColor?: string;
  heightScale?: number;
  bulkScale?: number;
  faceFeatures?: FaceFeatureSliders;
  equippedGear?: EquippedGearState;
  maxAnisotropy?: number;
}

const SHARED_HUMANOID_BOUNDING_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
const cachedSkinnedHeadGeo = new Map<string, THREE.BufferGeometry>();
let cachedNoseAndEarsGeo: THREE.BufferGeometry | null = null;
const cachedFacialHairGeo = new Map<PolyMustacheOption, THREE.BufferGeometry>();
let cachedWorkApronGeo: THREE.BufferGeometry | null = null;

// Shared removable prop assets (never disposed per character instance)
let sharedPropAssets: {
  glassFrameMat: THREE.MeshStandardMaterial;
  glassLensMat: THREE.MeshStandardMaterial;
  glassLensGeo: THREE.BoxGeometry;
  glassBridgeGeo: THREE.BoxGeometry;
  bagMat: THREE.MeshStandardMaterial;
  bagTrimMat: THREE.MeshStandardMaterial;
  bagGeo: THREE.BoxGeometry;
  bagPocketGeo: THREE.BoxGeometry;
  crateMat: THREE.MeshStandardMaterial;
  crateGeo: THREE.BoxGeometry;
} | null = null;

function getSharedPropAssets() {
  if (!sharedPropAssets) {
    sharedPropAssets = {
      glassFrameMat: new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.3, metalness: 0.55 }),
      glassLensMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.35 }),
      glassLensGeo: new THREE.BoxGeometry(0.042, 0.022, 0.01),
      glassBridgeGeo: new THREE.BoxGeometry(0.024, 0.006, 0.008),
      bagMat: new THREE.MeshStandardMaterial({ color: '#3b4232', roughness: 0.78 }),
      bagTrimMat: new THREE.MeshStandardMaterial({ color: '#c88a36', roughness: 0.45 }),
      bagGeo: new THREE.BoxGeometry(0.25, 0.34, 0.13),
      bagPocketGeo: new THREE.BoxGeometry(0.19, 0.15, 0.05),
      crateMat: new THREE.MeshStandardMaterial({ color: '#c28d53', roughness: 0.85 }),
      crateGeo: new THREE.BoxGeometry(0.42, 0.30, 0.32),
    };
  }
  return sharedPropAssets;
}

function getCachedSkinnedHeadGeo(faceFeatures: FaceFeatureSliders): THREE.BufferGeometry {
  const jawScale = THREE.MathUtils.clamp(faceFeatures?.jawWidth ?? 1.0, 0.85, 1.2);
  const key = jawScale.toFixed(2);
  let geo = cachedSkinnedHeadGeo.get(key);
  if (!geo) {
    geo = buildSculptedHeadGeometry(CANONICAL_LANDMARKS.headRadius, faceFeatures);
    geo.translate(0, CANONICAL_LANDMARKS.headCenterY, 0);
    applyAnatomicalSkinWeights(geo, 'head');
    geo.computeBoundingBox();
    geo.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE.clone();
    geo.userData.__sharedCached = true;
    cachedSkinnedHeadGeo.set(key, geo);
  }
  return geo;
}

function getCachedNoseAndEarsGeo(): THREE.BufferGeometry {
  if (!cachedNoseAndEarsGeo) {
    const cy = CANONICAL_LANDMARKS.headCenterY;
    const r = CANONICAL_LANDMARKS.headRadius;
    const skinAccents: THREE.BufferGeometry[] = [];

    const noseBridge = new THREE.CapsuleGeometry(0.011, 0.032, 4, 8);
    noseBridge.rotateX(-0.28);
    noseBridge.translate(0, cy - 0.008, r * 0.94);
    skinAccents.push(noseBridge);

    const noseTip = new THREE.SphereGeometry(0.014, 10, 8);
    noseTip.scale(1.05, 0.82, 1.0);
    noseTip.translate(0, cy - 0.024, r * 1.01);
    skinAccents.push(noseTip);

    for (const side of [1, -1]) {
      const ear = new THREE.SphereGeometry(0.024, 10, 8);
      ear.scale(0.36, 1.18, 0.65);
      ear.rotateY(side * 0.18);
      ear.translate(side * r * 0.91, cy - 0.005, -0.006);
      skinAccents.push(ear);
    }

    const merged = mergeCompatibleGeometries(skinAccents);
    skinAccents.forEach((p) => p.dispose());
    applyAnatomicalSkinWeights(merged, 'head');
    merged.computeBoundingBox();
    merged.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE.clone();
    merged.userData.__sharedCached = true;
    cachedNoseAndEarsGeo = merged;
  }
  return cachedNoseAndEarsGeo;
}

function getCachedFacialHairGeo(mustacheStyle: PolyMustacheOption): THREE.BufferGeometry | null {
  if (mustacheStyle !== 'شنب خفيف' && mustacheStyle !== 'شنب تقيل' && mustacheStyle !== 'لحية') {
    return null;
  }
  let fhGeo = cachedFacialHairGeo.get(mustacheStyle);
  if (!fhGeo) {
    const cy = CANONICAL_LANDMARKS.headCenterY;
    const r = CANONICAL_LANDMARKS.headRadius;
    const fhParts: THREE.BufferGeometry[] = [];
    const thickness = mustacheStyle === 'شنب خفيف' ? 0.0065 : 0.0095;
    const stache = new THREE.CapsuleGeometry(thickness, 0.042, 4, 8);
    stache.rotateZ(Math.PI / 2);
    stache.translate(0, cy - 0.038, r * 0.95);
    fhParts.push(stache);

    if (mustacheStyle === 'لحية') {
      const chinBeard = new THREE.SphereGeometry(r * 0.92, 12, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.42);
      chinBeard.scale(0.88, 1.12, 0.98);
      chinBeard.translate(0, cy - 0.015, 0.005);
      fhParts.push(chinBeard);
    }

    fhGeo = mergeCompatibleGeometries(fhParts);
    fhParts.forEach((p) => p.dispose());
    applyAnatomicalSkinWeights(fhGeo, 'head');
    fhGeo.computeBoundingBox();
    fhGeo.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE.clone();
    fhGeo.userData.__sharedCached = true;
    cachedFacialHairGeo.set(mustacheStyle, fhGeo);
  }
  return fhGeo;
}

function getCachedWorkApronGeo(): THREE.BufferGeometry {
  if (!cachedWorkApronGeo) {
    const apronGeo = new THREE.CylinderGeometry(
      0.185,
      0.205,
      0.5,
      14,
      1,
      false,
      -Math.PI * 0.42,
      Math.PI * 0.84
    );
    apronGeo.translate(0, 1.15, 0.02);
    applyAnatomicalSkinWeights(apronGeo, 'torso_neck');
    apronGeo.computeBoundingBox();
    apronGeo.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE.clone();
    apronGeo.userData.__sharedCached = true;
    cachedWorkApronGeo = apronGeo;
  }
  return cachedWorkApronGeo;
}

function buildHeadSculptedAccents(
  skinMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  skeleton: THREE.Skeleton,
  mustacheStyle: PolyMustacheOption
): {
  noseAndEarsMesh: THREE.SkinnedMesh;
  facialHairMesh: THREE.SkinnedMesh | null;
} {
  const noseAndEarsMesh = new THREE.SkinnedMesh(getCachedNoseAndEarsGeo(), skinMat);
  noseAndEarsMesh.name = 'HeadFeatures3D';
  noseAndEarsMesh.castShadow = false;
  noseAndEarsMesh.frustumCulled = true;
  noseAndEarsMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
  noseAndEarsMesh.bind(skeleton, new THREE.Matrix4());

  let facialHairMesh: THREE.SkinnedMesh | null = null;
  const fhGeo = getCachedFacialHairGeo(mustacheStyle);
  if (fhGeo) {
    facialHairMesh = new THREE.SkinnedMesh(fhGeo, hairMat);
    facialHairMesh.name = 'FacialHair3D';
    facialHairMesh.castShadow = false;
    facialHairMesh.frustumCulled = true;
    facialHairMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
    facialHairMesh.bind(skeleton, new THREE.Matrix4());
  }

  return { noseAndEarsMesh, facialHairMesh };
}

function resolvePantsHex(pantsStyle: PolyPantsOption, clothingColor: string, fallback?: string): string {
  if (fallback) return fallback;
  if (pantsStyle === 'جلابية') return clothingColor;
  if (pantsStyle === 'قماش') return '#2c2925';
  if (pantsStyle === 'شورت') return '#7a6348';
  return '#22354a'; // جينز
}

function resolveShoesHex(shoesStyle: PolyShoesOption, fallback?: string): string {
  if (fallback) return fallback;
  if (shoesStyle === 'سفنجة') return '#6e2c16'; // Sudanese Markoub leather
  if (shoesStyle === 'كوتشي') return '#d4d4d8';
  return '#1c1917';
}

/**
 * Creates a smooth, continuous, 20-bone SkinnedMesh procedural humanoid
 * with CatmullRomCurve3 limbs, LatheGeometry torso, CanvasTexture facial expressions,
 * and modular Sudanese clothing.
 */
export function buildSmoothProceduralHumanoid(
  opts: HumanoidBuildOptions = {}
): ProceduralHumanoidRig {
  const root = new THREE.Group();
  root.name = 'ProceduralHumanoidRoot';

  const modelWrapper = new THREE.Group();
  modelWrapper.name = 'ModelWrapper';
  root.add(modelWrapper);

  let currentGender: 'male' | 'female' = opts.gender || 'male';
  let currentSkinHex = opts.skinTone || '#7d4a2d';
  let currentHairStyle: PolyHairOption = opts.hairStyle || 'طاقية';
  let currentHairHex = opts.hairColor || '#171412';
  let currentMustache: PolyMustacheOption = opts.mustacheStyle || 'بدون';
  let currentClothingStyle: PolyClothingOption =
    opts.clothingStyle === 'work_apron'
      ? 'ملابس عمال'
      : opts.clothingStyle || 'جلابية';
  let currentClothingHex = opts.clothingColor || '#f3efe6';
  let currentPantsStyle: PolyPantsOption =
    opts.pantsStyle || (currentClothingStyle === 'جلابية' ? 'جلابية' : 'قماش');
  let currentShoesStyle: PolyShoesOption = opts.shoesStyle || 'سفنجة';
  let currentFaceFeatures: FaceFeatureSliders = {
    ...DEFAULT_FACE_FEATURES,
    ...(opts.faceFeatures ?? {}),
  };
  let currentExpr: FaceExpressionState = 'closed';
  const maxAnisotropy = opts.maxAnisotropy ?? 4;

  // ==================== MATERIALS (MeshStandardMaterial baseline roughness 0.6, metalness 0) ====================
  const skinMat = new THREE.MeshStandardMaterial({
    color: currentSkinHex,
    roughness: 0.6,
    metalness: 0.0,
    name: 'SkinMat',
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: getProceduralFaceTexture(
      {
        skinTone: currentSkinHex,
        hairColor: currentHairHex,
        gender: currentGender,
        mustacheStyle: currentMustache,
        expression: currentExpr,
      },
      maxAnisotropy
    ),
    roughness: 0.6,
    metalness: 0.0,
    name: 'HeadFaceMat',
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: currentHairHex,
    roughness: 0.84,
    metalness: 0.0,
    name: 'HairMat',
  });

  const topMat = new THREE.MeshStandardMaterial({
    color: currentClothingHex,
    roughness: 0.75,
    metalness: 0.0,
    side: THREE.DoubleSide,
    name: 'TopMat',
  });

  const bottomMat = new THREE.MeshStandardMaterial({
    color: resolvePantsHex(currentPantsStyle, currentClothingHex, opts.pantsColor),
    roughness: 0.78,
    metalness: 0.0,
    name: 'BottomMat',
  });

  const shoesMat = new THREE.MeshStandardMaterial({
    color: resolveShoesHex(currentShoesStyle, opts.shoesColor),
    roughness: 0.52,
    metalness: 0.05,
    name: 'ShoesMat',
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: '#d6a456',
    roughness: 0.55,
    metalness: 0.05,
    name: 'AccentMat',
  });

  const headwearMat = new THREE.MeshStandardMaterial({
    color: currentHairStyle === 'طاقية' ? '#f5efe2' : '#1e293b',
    roughness: 0.78,
    metalness: 0.0,
    name: 'HeadwearMat',
  });

  const headwearBandMat = new THREE.MeshStandardMaterial({
    color: '#c88a36',
    roughness: 0.52,
    metalness: 0.1,
    name: 'HeadwearBandMat',
  });

  const apronMat = new THREE.MeshStandardMaterial({
    color: '#0f4c3a',
    roughness: 0.72,
    metalness: 0.0,
    visible: opts.clothingStyle === 'work_apron',
    name: 'ApronMat',
  });

  // ==================== 20-BONE SKELETON ====================
  const { bones, skeleton } = createHumanoidSkeleton();
  modelWrapper.add(bones.hips);
  modelWrapper.updateMatrixWorld(true);

  let skeletonHelper: THREE.SkeletonHelper | null = null;

  // Dynamic geometry container inside modelWrapper
  const skinnedGroup = new THREE.Group();
  skinnedGroup.name = 'SkinnedBodyGroup';
  modelWrapper.add(skinnedGroup);

  let headMesh: THREE.SkinnedMesh | null = null;
  let bodyMesh: THREE.SkinnedMesh | null = null;
  let topMesh: THREE.SkinnedMesh | null = null;
  let bottomMesh: THREE.SkinnedMesh | null = null;
  let shoesMesh: THREE.SkinnedMesh | null = null;
  let accentMesh: THREE.SkinnedMesh | null = null;
  let hairMesh: THREE.SkinnedMesh | null = null;
  let headwearMesh: THREE.SkinnedMesh | null = null;
  let headwearBandMesh: THREE.SkinnedMesh | null = null;
  let noseAndEarsMesh: THREE.SkinnedMesh | null = null;
  let facialHairMesh: THREE.SkinnedMesh | null = null;
  let workApronMesh: THREE.SkinnedMesh | null = null;

  const disposeMesh = (m: THREE.SkinnedMesh | null) => {
    if (!m) return;
    skinnedGroup.remove(m);
    if (!m.geometry.userData.__sharedCached) {
      m.geometry.dispose();
    }
  };

  const rebuildCharacterMeshes = () => {
    disposeMesh(headMesh);
    disposeMesh(bodyMesh);
    disposeMesh(topMesh);
    disposeMesh(bottomMesh);
    disposeMesh(shoesMesh);
    disposeMesh(accentMesh);
    disposeMesh(hairMesh);
    disposeMesh(headwearMesh);
    disposeMesh(headwearBandMesh);
    disposeMesh(noseAndEarsMesh);
    disposeMesh(facialHairMesh);
    disposeMesh(workApronMesh);

    const bindMat = new THREE.Matrix4();

    // 1. Clothing Package
    const clothing = buildFullClothingPackage({
      gender: currentGender,
      clothingStyle: currentClothingStyle,
      clothingColor: currentClothingHex,
      pantsStyle: currentPantsStyle,
      shoesStyle: currentShoesStyle,
    });

    topMat.color.set(currentClothingHex);
    topMat.roughness = clothing.topRoughness;

    bottomMat.color.set(resolvePantsHex(currentPantsStyle, currentClothingHex));
    bottomMat.roughness = clothing.bottomRoughness;

    shoesMat.color.set(resolveShoesHex(currentShoesStyle));

    accentMat.color.set(clothing.accentColor);
    accentMat.roughness = clothing.accentRoughness;
    accentMat.metalness = clothing.accentMetalness;

    // 2. Continuous Anatomical Skin Body
    const skinGeo = buildAnatomicalSkinParts({
      gender: currentGender,
      includeBareLowerLegs: !clothing.coversLegs || currentPantsStyle === 'شورت',
      includeBareFeet: !clothing.coversFeet,
      includeBareUpperArms: !clothing.coversUpperArms,
    });
    bodyMesh = new THREE.SkinnedMesh(skinGeo, skinMat);
    bodyMesh.name = 'AnatomicalBodySkin';
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.frustumCulled = true;
    bodyMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
    bodyMesh.bind(skeleton, bindMat);
    skinnedGroup.add(bodyMesh);

    // 3. Sculpted Head with Morph Targets & CanvasTexture Face
    const headGeo = getCachedSkinnedHeadGeo(currentFaceFeatures);
    headMesh = new THREE.SkinnedMesh(headGeo, headMat);
    headMesh.name = 'SculptedHead';
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headMesh.frustumCulled = true;
    headMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
    headMesh.updateMorphTargets();
    headMesh.bind(skeleton, bindMat);
    skinnedGroup.add(headMesh);

    const accents = buildHeadSculptedAccents(skinMat, hairMat, skeleton, currentMustache);
    noseAndEarsMesh = accents.noseAndEarsMesh;
    facialHairMesh = accents.facialHairMesh;
    skinnedGroup.add(noseAndEarsMesh);
    if (facialHairMesh) skinnedGroup.add(facialHairMesh);

    // 4. Garment Meshes
    if (clothing.topGeometry) {
      topMesh = new THREE.SkinnedMesh(clothing.topGeometry, topMat);
      topMesh.name = 'ClothingTop';
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      topMesh.frustumCulled = true;
      topMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      topMesh.bind(skeleton, bindMat);
      skinnedGroup.add(topMesh);
    }

    if (clothing.bottomGeometry) {
      bottomMesh = new THREE.SkinnedMesh(clothing.bottomGeometry, bottomMat);
      bottomMesh.name = 'ClothingBottom';
      bottomMesh.castShadow = true;
      bottomMesh.receiveShadow = true;
      bottomMesh.frustumCulled = true;
      bottomMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      bottomMesh.bind(skeleton, bindMat);
      skinnedGroup.add(bottomMesh);
    }

    if (clothing.shoesGeometry) {
      shoesMesh = new THREE.SkinnedMesh(clothing.shoesGeometry, shoesMat);
      shoesMesh.name = 'Footwear';
      shoesMesh.castShadow = true;
      shoesMesh.receiveShadow = true;
      shoesMesh.frustumCulled = true;
      shoesMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      shoesMesh.bind(skeleton, bindMat);
      skinnedGroup.add(shoesMesh);
    }

    if (clothing.accentGeometry) {
      accentMesh = new THREE.SkinnedMesh(clothing.accentGeometry, accentMat);
      accentMesh.name = 'ClothingAccents';
      accentMesh.castShadow = true;
      accentMesh.frustumCulled = true;
      accentMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      accentMesh.bind(skeleton, bindMat);
      skinnedGroup.add(accentMesh);
    } else {
      accentMesh = null;
    }

    // 5. Hair & Headwear (skip conflicting short hair/cap/tagia when wearing Sudanese Thobe headscarf)
    const effectiveHair: PolyHairOption =
      clothing.includesHeadWrap &&
      (currentHairStyle === 'قصير' || currentHairStyle === 'طاقية' || currentHairStyle === 'كاب')
        ? 'أصلع'
        : currentHairStyle;
    const hw = buildHairAndHeadwearGeometry(effectiveHair, currentClothingStyle);

    if (hw.hairGeo) {
      hairMesh = new THREE.SkinnedMesh(hw.hairGeo, hairMat);
      hairMesh.name = 'HairMesh';
      hairMesh.castShadow = true;
      hairMesh.frustumCulled = true;
      hairMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      hairMesh.bind(skeleton, bindMat);
      skinnedGroup.add(hairMesh);
    } else {
      hairMesh = null;
    }

    if (hw.headwearGeo) {
      headwearMat.color.set(
        currentClothingStyle === 'لبس شرطة'
          ? '#172554'
          : currentHairStyle === 'طاقية'
          ? '#f5efe2'
          : currentClothingHex
      );
      headwearMesh = new THREE.SkinnedMesh(hw.headwearGeo, headwearMat);
      headwearMesh.name = 'HeadwearMesh';
      headwearMesh.castShadow = true;
      headwearMesh.frustumCulled = true;
      headwearMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      headwearMesh.bind(skeleton, bindMat);
      skinnedGroup.add(headwearMesh);
    } else {
      headwearMesh = null;
    }

    if (hw.headwearBandGeo) {
      headwearBandMesh = new THREE.SkinnedMesh(hw.headwearBandGeo, headwearBandMat);
      headwearBandMesh.name = 'HeadwearBandMesh';
      headwearBandMesh.frustumCulled = true;
      headwearBandMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      headwearBandMesh.bind(skeleton, bindMat);
      skinnedGroup.add(headwearBandMesh);
    } else {
      headwearBandMesh = null;
    }

    // 6. Optional work apron overlay (lazy-created only when visible)
    if (apronMat.visible) {
      workApronMesh = new THREE.SkinnedMesh(getCachedWorkApronGeo(), apronMat);
      workApronMesh.name = 'WorkApronOverlay';
      workApronMesh.frustumCulled = true;
      workApronMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      workApronMesh.bind(skeleton, bindMat);
      skinnedGroup.add(workApronMesh);
    } else {
      workApronMesh = null;
    }
  };

  rebuildCharacterMeshes();

  // ==================== BONE SOCKETS & PROPS ====================
  const headAnchor = new THREE.Group();
  headAnchor.name = 'HeadAnchor';
  headAnchor.position.set(0, 0.08, 0);
  bones.head.add(headAnchor);

  const eyeAnchor = new THREE.Group();
  eyeAnchor.name = 'EyeAnchor';
  eyeAnchor.position.set(0, 0.078, 0.135);
  bones.head.add(eyeAnchor);

  const backAnchor = new THREE.Group();
  backAnchor.name = 'BackAnchor';
  backAnchor.position.set(0, 0.02, -0.15);
  bones.chest.add(backAnchor);

  const rightHandAnchor = new THREE.Group();
  rightHandAnchor.name = 'RightHandAnchor';
  rightHandAnchor.position.set(0, -0.04, 0);
  bones.rightHand.add(rightHandAnchor);

  const propAssets = getSharedPropAssets();

  // Removable gear props attached cleanly to bone anchors
  const gearGlassesGroup = new THREE.Group();
  gearGlassesGroup.name = '__Gear_glasses__';
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(propAssets.glassLensGeo, propAssets.glassLensMat);
    lens.position.set(side * 0.032, 0.015, 0.112);
    gearGlassesGroup.add(lens);
  }
  const bridge = new THREE.Mesh(propAssets.glassBridgeGeo, propAssets.glassFrameMat);
  bridge.position.set(0, 0.018, 0.112);
  gearGlassesGroup.add(bridge);
  gearGlassesGroup.visible = Boolean(opts.equippedGear?.glasses);
  headAnchor.add(gearGlassesGroup);

  const gearBackpackGroup = new THREE.Group();
  gearBackpackGroup.name = '__Gear_backpack__';
  const mainBag = new THREE.Mesh(propAssets.bagGeo, propAssets.bagMat);
  mainBag.castShadow = true;
  gearBackpackGroup.add(mainBag);
  const bagPocket = new THREE.Mesh(propAssets.bagPocketGeo, propAssets.bagTrimMat);
  bagPocket.position.set(0, -0.05, -0.08);
  gearBackpackGroup.add(bagPocket);
  gearBackpackGroup.visible = Boolean(opts.equippedGear?.backpack);
  backAnchor.add(gearBackpackGroup);

  // Carried delivery crate anchor
  const carriedCrateMesh = new THREE.Group();
  carriedCrateMesh.name = 'CarriedCrate';
  const crateBox = new THREE.Mesh(propAssets.crateGeo, propAssets.crateMat);
  crateBox.castShadow = true;
  carriedCrateMesh.add(crateBox);
  carriedCrateMesh.position.set(0, -0.02, 0.32);
  carriedCrateMesh.visible = false;
  bones.chest.add(carriedCrateMesh);

  // Soft contact shadow plane beneath character feet
  const contactShadow = createContactShadowMesh(0.48, 0.68);
  contactShadow.position.y = 0.01;
  root.add(contactShadow);

  // ==================== ANIMATION MIXER & CLIPS ====================
  const mixer = new THREE.AnimationMixer(modelWrapper);
  const clipRecord = getProceduralHumanoidClips();
  const clips = Object.values(clipRecord);
  const clipActions = {} as Record<HumanoidClipName, THREE.AnimationAction>;
  const oneShotClips = new Set<HumanoidClipName>([
    'wake_up',
    'stand',
    'pray',
    'wudu_wash',
    'drink_tea',
    'interact',
  ]);
  for (const [name, clip] of Object.entries(clipRecord) as [HumanoidClipName, THREE.AnimationClip][]) {
    const action = mixer.clipAction(clip);
    if (oneShotClips.has(name)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    clipActions[name] = action;
  }
  clipActions.idle.play();

  // Apply initial scale
  const initH = THREE.MathUtils.clamp(opts.heightScale ?? 1.0, 0.85, 1.18);
  const initB = THREE.MathUtils.clamp(opts.bulkScale ?? 1.0, 0.85, 1.25);
  root.scale.set(initB, initH, initB);

  const nodes: DetectedCharacterNodes = {
    hasSyntheticRig: false, // Driven natively by AnimationMixer + THREE.AnimationClips!
    bones: {
      hips: bones.hips,
      spine: bones.spine,
      chest: bones.chest,
      neck: bones.neck,
      head: bones.head,
      leftShoulder: bones.leftShoulder,
      leftElbow: bones.leftElbow,
      leftHand: bones.leftHand,
      rightShoulder: bones.rightShoulder,
      rightElbow: bones.rightElbow,
      rightHand: bones.rightHand,
      leftHip: bones.leftHip,
      leftKnee: bones.leftKnee,
      leftFoot: bones.leftFoot,
      rightHip: bones.rightHip,
      rightKnee: bones.rightKnee,
      rightFoot: bones.rightFoot,
      faceJaw: bones.faceJaw,
      faceLidL: bones.faceLidL,
      faceLidR: bones.faceLidR,
    },
    headAnchor,
    backAnchor,
    rightHandAnchor,
    headAnchorParent: bones.head,
    headLocalOffset: new THREE.Vector3(0, 0.08, 0),
    headRadius: CANONICAL_LANDMARKS.headRadius,
    chestAnchorParent: bones.chest,
    pelvisAnchorParent: bones.hips,
    totalHeight: UNIFIED_WORLD_SCALE.PLAYER_HEIGHT,
  };

  const refreshFaceTexture = () => {
    headMat.map = getProceduralFaceTexture(
      {
        skinTone: currentSkinHex,
        hairColor: currentHairHex,
        gender: currentGender,
        mustacheStyle: currentMustache,
        expression: currentExpr,
      },
      maxAnisotropy
    );
    headMat.needsUpdate = true;
  };

  const setFaceExpression = (expr: FaceExpressionState) => {
    if (currentExpr === expr) return;
    currentExpr = expr;
    refreshFaceTexture();
  };

  const setHeadMorphs = (mouthOpen: number, blink: number) => {
    if (!headMesh || !headMesh.morphTargetInfluences) return;
    headMesh.morphTargetInfluences[0] = THREE.MathUtils.clamp(mouthOpen, 0, 1);
    headMesh.morphTargetInfluences[1] = THREE.MathUtils.clamp(blink, 0, 1);
  };

  let firstPersonHeadHidden = false;
  let glassesEquipped = Boolean(opts.equippedGear?.glasses);

  const setFirstPersonHeadHidden = (hidden: boolean) => {
    firstPersonHeadHidden = hidden;
    if (headMesh) headMesh.visible = !hidden;
    if (noseAndEarsMesh) noseAndEarsMesh.visible = !hidden;
    if (facialHairMesh) facialHairMesh.visible = !hidden;
    if (hairMesh) hairMesh.visible = !hidden;
    if (headwearMesh) headwearMesh.visible = !hidden;
    if (headwearBandMesh) headwearBandMesh.visible = !hidden;
    gearGlassesGroup.visible = !hidden && glassesEquipped;
  };

  const setSkeletonHelperVisible = (visible: boolean) => {
    if (visible && !skeletonHelper) {
      skeletonHelper = new THREE.SkeletonHelper(modelWrapper);
      root.add(skeletonHelper);
    }
    if (skeletonHelper) {
      skeletonHelper.visible = visible;
    }
  };

  const setWireframe = (wireframe: boolean) => {
    [skinMat, headMat, hairMat, topMat, bottomMat, shoesMat, accentMat, headwearMat].forEach((m) => {
      m.wireframe = wireframe;
    });
  };

  const getGeometryStats = () => {
    let meshes = 0;
    let triangles = 0;
    skinnedGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.visible) {
        meshes++;
        const pos = mesh.geometry.attributes.position;
        if (mesh.geometry.index) {
          triangles += mesh.geometry.index.count / 3;
        } else if (pos) {
          triangles += pos.count / 3;
        }
      }
    });
    return { meshes, triangles: Math.round(triangles), bones: skeleton.bones.length };
  };

  const applyEquippedGear = (gear: EquippedGearState) => {
    glassesEquipped = Boolean(gear.glasses);
    gearGlassesGroup.visible = !firstPersonHeadHidden && glassesEquipped;
    gearBackpackGroup.visible = Boolean(gear.backpack);
  };

  const applyCustomization = (custom: PolyEditorCustomization) => {
    const nextGender: 'male' | 'female' =
      custom.clothingStyle === 'توب سوداني' ||
      /woman|girl|female|nurse|lady|سيدة|امراة/i.test(`${custom.title} ${custom.assetId}`)
        ? 'female'
        : 'male';

    const nextSkin = custom.skinColor || '#7d4a2d';
    const nextHair = custom.hairStyle || 'طاقية';
    const nextHairCol = custom.hairColor || '#171412';
    const nextMustache = custom.mustacheStyle || 'بدون';
    const nextCloth = custom.clothingStyle || 'جلابية';
    const nextClothCol = custom.clothingColor || '#f3efe6';
    const nextPants = custom.pantsStyle || 'جلابية';
    const nextShoes = custom.shoesStyle || 'سفنجة';
    const nextFF: FaceFeatureSliders = {
      ...DEFAULT_FACE_FEATURES,
      ...(custom.faceFeatures ?? {}),
    };

    const needsMeshRebuild =
      nextGender !== currentGender ||
      nextHair !== currentHairStyle ||
      nextMustache !== currentMustache ||
      nextCloth !== currentClothingStyle ||
      nextPants !== currentPantsStyle ||
      nextShoes !== currentShoesStyle ||
      Math.abs(nextFF.jawWidth - currentFaceFeatures.jawWidth) > 0.01;

    const needsFaceTexRefresh =
      nextSkin !== currentSkinHex ||
      nextHairCol !== currentHairHex ||
      nextMustache !== currentMustache ||
      nextGender !== currentGender;

    currentGender = nextGender;
    currentSkinHex = nextSkin;
    currentHairStyle = nextHair;
    currentHairHex = nextHairCol;
    currentMustache = nextMustache;
    currentClothingStyle = nextCloth;
    currentClothingHex = nextClothCol;
    currentPantsStyle = nextPants;
    currentShoesStyle = nextShoes;
    currentFaceFeatures = nextFF;

    skinMat.color.set(currentSkinHex);
    hairMat.color.set(currentHairHex);
    topMat.color.set(currentClothingHex);
    bottomMat.color.set(resolvePantsHex(currentPantsStyle, currentClothingHex));
    shoesMat.color.set(resolveShoesHex(currentShoesStyle));

    if (headwearMat && currentClothingStyle !== 'لبس شرطة' && currentHairStyle !== 'طاقية') {
      headwearMat.color.set(currentClothingHex);
    }

    if (needsFaceTexRefresh) {
      refreshFaceTexture();
    }

    if (needsMeshRebuild) {
      rebuildCharacterMeshes();
      setFirstPersonHeadHidden(firstPersonHeadHidden);
    }

    // Apply height, bulk, and head scale smoothly
    const hy = THREE.MathUtils.clamp(custom.heightScale || 1, 0.9, 1.15);
    const bz = THREE.MathUtils.clamp(custom.bulkScale || 1, 0.85, 1.25);
    root.scale.set(bz, hy, bz);

    const headScale = THREE.MathUtils.clamp(nextFF.headScale || 1, 0.88, 1.15);
    bones.head.scale.setScalar(headScale);

    if (custom.equippedGear) {
      applyEquippedGear(custom.equippedGear);
    }
  };

  const setWorkApronVisible = (visible: boolean) => {
    apronMat.visible = visible;
    if (visible && !workApronMesh) {
      workApronMesh = new THREE.SkinnedMesh(getCachedWorkApronGeo(), apronMat);
      workApronMesh.name = 'WorkApronOverlay';
      workApronMesh.frustumCulled = true;
      workApronMesh.boundingSphere = SHARED_HUMANOID_BOUNDING_SPHERE;
      workApronMesh.bind(skeleton, new THREE.Matrix4());
      skinnedGroup.add(workApronMesh);
    }
  };

  const dispose = () => {
    mixer.stopAllAction();
    disposeMesh(headMesh);
    disposeMesh(bodyMesh);
    disposeMesh(topMesh);
    disposeMesh(bottomMesh);
    disposeMesh(shoesMesh);
    disposeMesh(accentMesh);
    disposeMesh(hairMesh);
    disposeMesh(headwearMesh);
    disposeMesh(headwearBandMesh);
    disposeMesh(noseAndEarsMesh);
    disposeMesh(facialHairMesh);
    disposeMesh(workApronMesh);

    if (skeletonHelper) {
      skeletonHelper.dispose();
    }
    skinMat.dispose();
    headMat.dispose();
    hairMat.dispose();
    topMat.dispose();
    bottomMat.dispose();
    shoesMat.dispose();
    accentMat.dispose();
    headwearMat.dispose();
    headwearBandMat.dispose();
    apronMat.dispose();
    (contactShadow.material as THREE.Material).dispose();
    contactShadow.geometry.dispose();
  };

  return {
    root,
    modelWrapper,
    nodes,
    headGroup: bones.head,
    eyeAnchor,
    carriedCrateMesh,
    contactShadow,
    skeleton,
    mixer,
    clips,
    clipActions,
    headMesh: headMesh!,
    eyeHeightLocal: 1.63,
    materials: {
      skin: skinMat,
      head: headMat,
      hair: hairMat,
      top: topMat,
      bottom: bottomMat,
      shoes: shoesMat,
      accent: accentMat,
      apron: apronMat,
    },
    setFirstPersonHeadHidden,
    setFaceExpression,
    setHeadMorphs,
    setSkeletonHelperVisible,
    setWireframe,
    getGeometryStats,
    applyCustomization,
    applyEquippedGear,
    setWorkApronVisible,
    dispose,
  };
}
