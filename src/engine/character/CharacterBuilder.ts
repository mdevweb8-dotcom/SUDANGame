import * as THREE from 'three';
import { CharacterConfig } from '../../types/character';
import {
  createDefaultPolyCustomization,
  DEFAULT_EQUIPPED_GEAR,
  EquippedGearState,
  PolyEditorCustomization,
  UNIFIED_WORLD_SCALE,
} from '../../types/poly';
import { AssetManager } from '../core/AssetManager';
import { DetectedCharacterNodes } from './PolyCharacterCustomizer';
import { buildSmoothProceduralHumanoid } from './SmoothProceduralHumanoid';
import { FaceExpressionState } from './ProceduralFaceTexture';
import { HumanoidClipName } from './ProceduralAnimationClips';

export type IndexedAnimationClipKind = HumanoidClipName;

export interface CharacterRig {
  root: THREE.Group;
  modelWrapper: THREE.Group;
  nodes: DetectedCharacterNodes;
  headGroup: THREE.Object3D;
  eyeAnchor?: THREE.Object3D;
  carriedCrateMesh: THREE.Group;
  contactShadow: THREE.Mesh;
  skeleton?: THREE.Skeleton;
  skeletonHelper?: THREE.SkeletonHelper;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  clipActions: Partial<Record<HumanoidClipName, THREE.AnimationAction>>;
  eyeHeightLocal: number;
  glbUrl: string;
  setFirstPersonHeadHidden: (hidden: boolean) => void;
  setFaceExpression?: (expr: FaceExpressionState) => void;
  setHeadMorphs?: (mouthOpen: number, blink: number) => void;
  setSkeletonHelperVisible?: (visible: boolean) => void;
  setWireframe?: (wireframe: boolean) => void;
  getGeometryStats?: () => { meshes: number; triangles: number; bones: number };
  applyCustomization: (custom: PolyEditorCustomization) => void;
  applyEquippedGear: (gear: EquippedGearState) => void;
  setWorkApronVisible?: (visible: boolean) => void;
  dispose?: () => void;
}

export function derivePolyCustomizationFromConfig(
  config: CharacterConfig
): PolyEditorCustomization {
  if (config.poly) {
    return {
      ...config.poly,
      glbUrl: 'procedural://sudan_humanoid',
      equippedGear: config.poly.equippedGear
        ? { ...DEFAULT_EQUIPPED_GEAR, ...config.poly.equippedGear }
        : { ...DEFAULT_EQUIPPED_GEAR },
    };
  }

  const base = createDefaultPolyCustomization();
  const hScale = THREE.MathUtils.clamp(
    (config.appearance?.heightMeters ?? UNIFIED_WORLD_SCALE.PLAYER_HEIGHT) /
      UNIFIED_WORLD_SCALE.PLAYER_HEIGHT,
    0.9,
    1.15
  );

  return {
    ...base,
    skinColor: config.appearance?.skinTone || '#7d4a2d',
    hairColor: config.appearance?.hairColor || '#171412',
    clothingColor: config.outfit?.topColor || '#f3efe6',
    heightScale: Number(hScale.toFixed(2)),
    bulkScale: 1.0,
    equippedGear: { ...DEFAULT_EQUIPPED_GEAR },
    glbUrl: 'procedural://sudan_humanoid',
  };
}

export class CharacterBuilder {
  constructor(_assets: AssetManager) {}

  /**
   * Builds a 100% local, offline, continuous 3D SkinnedMesh Sudanese character
   * with CatmullRomCurve3 limbs, LatheGeometry torso, CanvasTexture facial expressions,
   * and AnimationMixer clips.
   */
  public buildSync(
    config: CharacterConfig,
    overridePoly?: PolyEditorCustomization
  ): CharacterRig {
    const custom = overridePoly ?? derivePolyCustomizationFromConfig(config);
    const gender: 'male' | 'female' =
      custom.clothingStyle === 'توب سوداني' || config.appearance?.gender === 'female'
        ? 'female'
        : 'male';

    const proc = buildSmoothProceduralHumanoid({
      gender,
      skinTone: custom.skinColor || config.appearance?.skinTone || '#7d4a2d',
      hairStyle: custom.hairStyle || 'طاقية',
      hairColor: custom.hairColor || config.appearance?.hairColor || '#171412',
      mustacheStyle: custom.mustacheStyle || 'بدون',
      clothingStyle: custom.clothingStyle || 'جلابية',
      clothingColor: custom.clothingColor || config.outfit?.topColor || '#f3efe6',
      pantsStyle: custom.pantsStyle || 'جلابية',
      shoesStyle: custom.shoesStyle || 'سفنجة',
      heightScale: custom.heightScale,
      bulkScale: custom.bulkScale,
      faceFeatures: custom.faceFeatures,
      equippedGear: custom.equippedGear,
    });

    return {
      root: proc.root,
      modelWrapper: proc.modelWrapper,
      nodes: proc.nodes,
      headGroup: proc.headGroup,
      eyeAnchor: proc.eyeAnchor,
      carriedCrateMesh: proc.carriedCrateMesh,
      contactShadow: proc.contactShadow,
      skeleton: proc.skeleton,
      skeletonHelper: proc.skeletonHelper,
      mixer: proc.mixer,
      clips: proc.clips,
      clipActions: proc.clipActions,
      eyeHeightLocal: proc.eyeHeightLocal * THREE.MathUtils.clamp(custom.heightScale, 0.9, 1.15),
      glbUrl: 'procedural://sudan_humanoid',
      setFirstPersonHeadHidden: proc.setFirstPersonHeadHidden,
      setFaceExpression: proc.setFaceExpression,
      setHeadMorphs: proc.setHeadMorphs,
      setSkeletonHelperVisible: proc.setSkeletonHelperVisible,
      setWireframe: proc.setWireframe,
      getGeometryStats: proc.getGeometryStats,
      applyCustomization: proc.applyCustomization,
      applyEquippedGear: proc.applyEquippedGear,
      setWorkApronVisible: proc.setWorkApronVisible,
      dispose: proc.dispose,
    };
  }

  public async buildAsync(
    config: CharacterConfig,
    overridePoly?: PolyEditorCustomization
  ): Promise<CharacterRig> {
    return this.buildSync(config, overridePoly);
  }
}
