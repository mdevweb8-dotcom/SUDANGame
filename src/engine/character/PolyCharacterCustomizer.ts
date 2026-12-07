import * as THREE from 'three';
import {
  DEFAULT_EQUIPPED_GEAR,
  DEFAULT_FACE_FEATURES,
  EquippedGearState,
  PolyEditorCustomization,
} from '../../types/poly';
import {
  DetectedCharacterNodes,
  ensureHumanoidSkeletonAndAnchors,
} from './HumanoidRigHelper';

export type { DetectedCharacterNodes };

const HEAD_ATTACH_GROUP_NAME = '__PolyHeadAttachments__';
const BACK_ATTACH_GROUP_NAME = '__PolyBackAttachments__';
const HAND_ATTACH_GROUP_NAME = '__PolyHandAttachments__';
const CLOTHING_ACCENT_NAME = '__PolyClothingAccents__';

export function inspectCharacterNodes(modelRoot: THREE.Object3D): DetectedCharacterNodes {
  return ensureHumanoidSkeletonAndAnchors(modelRoot);
}

/**
 * Classifies a mesh/material slot semantically or by vertical height band
 * so ANY GLB (Polyfork semantic materials or external pasted GLB) tints in-place cleanly.
 */
function classifyMaterialTarget(
  matNameRaw: string,
  meshNameRaw: string,
  meshNormY: number
): 'skin' | 'hair' | 'top' | 'pants' | 'shoes' | 'other' {
  const combined = `${matNameRaw} ${meshNameRaw}`.toLowerCase();

  if (/(skin|face|flesh|neck|ear|hand|palm|head_skin|body_skin)/.test(combined)) return 'skin';
  if (/(hair|brow|eyebrow|beard|mustache|moustache|ponytail|braid|afro)/.test(combined)) return 'hair';
  if (/(shoe|boot|sneaker|sandal|sole|heel|footwear|slipper)/.test(combined)) return 'shoes';
  if (/(pant|trouser|denim|jean|short|skirt|sirwal|leg|bottom|hip)/.test(combined)) return 'pants';
  if (/(shirt|tee|tshirt|coat|jacket|vest|suit|hoodie|sweater|top|torso|chest|robe|jalabiya|dress|sleeve|collar|cloth|uniform)/.test(combined)) return 'top';
  if (/(eye|pupil|iris|sclera|teeth|glass|metal|buckle|button|belt|badge)/.test(combined)) return 'other';

  if (meshNormY < 0.12) return 'shoes';
  if (meshNormY < 0.48) return 'pants';
  if (meshNormY < 0.78) return 'top';
  return 'skin';
}

function tintMaterial(mat: THREE.Material, hex: string, roughnessOverride?: number): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (std.color) {
    if (!std.userData.__origColor) {
      std.userData.__origColor = std.color.getHexString();
    }
    std.color.set(hex);
    if (typeof roughnessOverride === 'number' && typeof std.roughness === 'number') {
      std.roughness = roughnessOverride;
    }
    std.needsUpdate = true;
  }
}

function clearNamedGroup(parent: THREE.Object3D, groupName: string): void {
  const existing = parent.getObjectByName(groupName);
  if (existing) {
    existing.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
    parent.remove(existing);
  }
}

/**
 * PolyCharacterCustomizer:
 * - Updates the character's OWN materials in-place (skin, hair, top, pants, shoes)
 * - Drives facial bone proportions (eyeScale, browTilt, jawWidth, headScale)
 * - Binds Head accessories (hair, cap, tagia, mustache, sunglasses) to HeadAnchor (parented to Head bone)
 * - Binds Backpack (الشنطة) to BackAnchor (parented to Chest/Spine bone)
 * - Binds Watch & Carried Tool to RightHandAnchor (parented to RightHand/Elbow bone)
 * - Supports live remove/re-equip of removable gear via applyEquippedGear()
 */
export class PolyCharacterCustomizer {
  public static apply(
    root: THREE.Group,
    modelWrapper: THREE.Object3D,
    nodes: DetectedCharacterNodes,
    custom: PolyEditorCustomization
  ): void {
    // 1. Height & Bulk scaling
    const hy = THREE.MathUtils.clamp(custom.heightScale, 0.9, 1.15);
    const bz = THREE.MathUtils.clamp(custom.bulkScale, 0.85, 1.25);
    root.scale.set(bz, hy, bz);

    // 1b. Facial feature sliders on head & facial bones
    const ff = {
      ...DEFAULT_FACE_FEATURES,
      ...(custom.faceFeatures ?? {}),
    };
    if (nodes.bones.head) {
      const headS = THREE.MathUtils.clamp(ff.headScale, 0.88, 1.15);
      nodes.bones.head.scale.setScalar(headS);
      nodes.bones.head.userData.__restScale = nodes.bones.head.scale.clone();
    }
    for (const eyeBone of [nodes.bones.faceEyeL, nodes.bones.faceEyeR]) {
      if (eyeBone) {
        const es = THREE.MathUtils.clamp(ff.eyeScale, 0.75, 1.35);
        eyeBone.scale.setScalar(es);
      }
    }
    if (nodes.bones.faceBrowL) {
      const restQuat = nodes.bones.faceBrowL.userData.__restQuat as THREE.Quaternion | undefined;
      if (restQuat) nodes.bones.faceBrowL.quaternion.copy(restQuat);
      nodes.bones.faceBrowL.rotation.z += ff.browTilt;
    }
    if (nodes.bones.faceBrowR) {
      const restQuat = nodes.bones.faceBrowR.userData.__restQuat as THREE.Quaternion | undefined;
      if (restQuat) nodes.bones.faceBrowR.quaternion.copy(restQuat);
      nodes.bones.faceBrowR.rotation.z -= ff.browTilt;
    }
    if (nodes.bones.faceJaw) {
      const jw = THREE.MathUtils.clamp(ff.jawWidth, 0.8, 1.25);
      nodes.bones.faceJaw.scale.set(jw, 1, 1);
    }

    // 2. In-place material tinting on existing character body meshes
    modelWrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelWrapper);
    const minY = box.min.y;
    const heightSpan = Math.max(0.5, box.max.y - box.min.y);

    let pantsHex = '#283c52'; // جينز
    let pantsRoughness = 0.82;
    if (custom.pantsStyle === 'قماش') {
      pantsHex = '#3b3732';
      pantsRoughness = 0.72;
    } else if (custom.pantsStyle === 'شورت') {
      pantsHex = '#8d7355';
      pantsRoughness = 0.85;
    } else if (custom.pantsStyle === 'جلابية') {
      pantsHex = custom.clothingColor;
      pantsRoughness = 0.78;
    }

    let shoesHex = '#1c1b1a'; // جزمة
    let shoesRoughness = 0.45;
    if (custom.shoesStyle === 'سفنجة') {
      shoesHex = '#7c2d12';
      shoesRoughness = 0.88;
    } else if (custom.shoesStyle === 'كوتشي') {
      shoesHex = '#e5e7eb';
      shoesRoughness = 0.65;
    }

    const topRoughness =
      custom.clothingStyle === 'بدلة'
        ? 0.52
        : custom.clothingStyle === 'جلابية'
        ? 0.82
        : 0.76;

    const meshBox = new THREE.Box3();
    const meshCenter = new THREE.Vector3();

    modelWrapper.traverse((obj) => {
      if (obj.name.startsWith('__')) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;

      meshBox.setFromObject(mesh);
      meshBox.getCenter(meshCenter);
      const normY = THREE.MathUtils.clamp((meshCenter.y - minY) / heightSpan, 0, 1);

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        const target = classifyMaterialTarget(mat.name || '', mesh.name || '', normY);
        if (target === 'skin') {
          tintMaterial(mat, custom.skinColor, 0.68);
        } else if (target === 'hair') {
          tintMaterial(mat, custom.hairColor, 0.88);
        } else if (target === 'top') {
          tintMaterial(mat, custom.clothingColor, topRoughness);
        } else if (target === 'pants') {
          tintMaterial(mat, pantsHex, pantsRoughness);
        } else if (target === 'shoes') {
          tintMaterial(mat, shoesHex, shoesRoughness);
        }
      });
    });

    const gear: EquippedGearState = {
      ...DEFAULT_EQUIPPED_GEAR,
      ...(custom.equippedGear ?? {}),
    };

    // 3. HeadAnchor attachments: Hair + Cap/Tagia + Glasses + Mustache/Beard
    clearNamedGroup(nodes.headAnchor, HEAD_ATTACH_GROUP_NAME);
    const headGroup = new THREE.Group();
    headGroup.name = HEAD_ATTACH_GROUP_NAME;

    const r = nodes.headRadius;
    const hairMat = new THREE.MeshStandardMaterial({
      color: custom.hairColor,
      roughness: 0.88,
      metalness: 0.04,
    });

    if (custom.hairStyle === 'قصير') {
      const shortHair = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.04, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        hairMat
      );
      shortHair.position.set(0, r * 0.14, -r * 0.06);
      shortHair.castShadow = true;
      headGroup.add(shortHair);
    } else if (custom.hairStyle === 'طويل') {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.07, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        hairMat
      );
      crown.position.set(0, r * 0.14, -r * 0.06);
      headGroup.add(crown);

      const backDrape = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.86, r * 0.98, r * 1.85, 12, 1, false, Math.PI * 0.6, Math.PI * 0.8),
        hairMat
      );
      backDrape.position.set(0, -r * 0.48, -r * 0.22);
      backDrape.castShadow = true;
      headGroup.add(backDrape);
    } else if (custom.hairStyle === 'كيرلي') {
      const afro = new THREE.Mesh(new THREE.SphereGeometry(r * 1.24, 16, 12), hairMat);
      afro.position.set(0, r * 0.3, -r * 0.12);
      afro.castShadow = true;
      headGroup.add(afro);
    }

    const headwearMeshGroup = new THREE.Group();
    headwearMeshGroup.name = '__Gear_cap__';
    if (custom.hairStyle === 'كاب' || custom.hairStyle === 'طاقية' || gear.cap) {
      const showTagia = custom.hairStyle === 'طاقية';
      if (showTagia) {
        const tagiaMat = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.78 });
        const bandMat = new THREE.MeshStandardMaterial({ color: '#c88a36', roughness: 0.55 });
        const tagia = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.0, r * 1.05, r * 0.72, 18),
          tagiaMat
        );
        tagia.position.set(0, r * 0.68, -r * 0.02);
        tagia.castShadow = true;
        headwearMeshGroup.add(tagia);

        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 1.06, r * 1.07, r * 0.14, 18),
          bandMat
        );
        rim.position.set(0, r * 0.38, -r * 0.02);
        headwearMeshGroup.add(rim);
      } else {
        const capMat = new THREE.MeshStandardMaterial({
          color: custom.clothingColor,
          roughness: 0.62,
        });
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(r * 1.08, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          capMat
        );
        dome.position.set(0, r * 0.24, -r * 0.03);
        dome.castShadow = true;
        headwearMeshGroup.add(dome);

        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.98, r * 1.06, r * 0.09, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
          capMat
        );
        visor.position.set(0, r * 0.24, r * 0.52);
        visor.rotation.x = 0.12;
        visor.castShadow = true;
        headwearMeshGroup.add(visor);
      }
    }
    headwearMeshGroup.visible = Boolean(gear.cap || custom.hairStyle === 'كاب' || custom.hairStyle === 'طاقية');
    headGroup.add(headwearMeshGroup);

    const glassesGroup = new THREE.Group();
    glassesGroup.name = '__Gear_glasses__';
    const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.3, metalness: 0.6 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.4 });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, r * 0.22, r * 0.08), lensMat);
      lens.position.set(side * r * 0.32, r * 0.06, r * 0.96);
      glassesGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(r * 0.26, r * 0.06, r * 0.06), frameMat);
    bridge.position.set(0, r * 0.08, r * 0.96);
    glassesGroup.add(bridge);
    glassesGroup.visible = Boolean(gear.glasses);
    headGroup.add(glassesGroup);

    if (custom.mustacheStyle === 'شنب خفيف') {
      const stache = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.075, r * 0.055, r * 0.58, 8),
        hairMat
      );
      stache.rotation.z = Math.PI / 2;
      stache.position.set(0, -r * 0.32, r * 0.96);
      headGroup.add(stache);
    } else if (custom.mustacheStyle === 'شنب تقيل') {
      const thick = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.13, r * 0.09, r * 0.72, 10),
        hairMat
      );
      thick.rotation.z = Math.PI / 2;
      thick.position.set(0, -r * 0.32, r * 0.98);
      headGroup.add(thick);
    } else if (custom.mustacheStyle === 'لحية') {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.96, 14, 10, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.44),
        hairMat
      );
      beard.scale.set(0.96, 1.05, 1.0);
      beard.position.set(0, -r * 0.16, r * 0.1);
      headGroup.add(beard);
    }

    nodes.headAnchor.add(headGroup);

    // 4. BackAnchor attachment: 3D Backpack (الشنطة) mounted directly on Spine/Chest bone
    clearNamedGroup(nodes.backAnchor, BACK_ATTACH_GROUP_NAME);
    const backGroup = new THREE.Group();
    backGroup.name = BACK_ATTACH_GROUP_NAME;

    const backpackMeshGroup = new THREE.Group();
    backpackMeshGroup.name = '__Gear_backpack__';
    const bagMat = new THREE.MeshStandardMaterial({ color: '#3b4232', roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#c88a36', roughness: 0.45 });
    const mainBag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.15), bagMat);
    mainBag.castShadow = true;
    backpackMeshGroup.add(mainBag);

    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.06), trimMat);
    pocket.position.set(0, -0.06, -0.09);
    pocket.castShadow = true;
    backpackMeshGroup.add(pocket);

    for (const sx of [-0.09, 0.09]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.08), trimMat);
      strap.position.set(sx, 0.02, 0.09);
      backpackMeshGroup.add(strap);
    }
    backpackMeshGroup.visible = Boolean(gear.backpack);
    backGroup.add(backpackMeshGroup);
    nodes.backAnchor.add(backGroup);

    // 5. RightHandAnchor attachments
    clearNamedGroup(nodes.rightHandAnchor, HAND_ATTACH_GROUP_NAME);
    const handGroup = new THREE.Group();
    handGroup.name = HAND_ATTACH_GROUP_NAME;

    const watchGroup = new THREE.Group();
    watchGroup.name = '__Gear_watch__';
    const watchBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12),
      new THREE.MeshStandardMaterial({ color: '#c88a36', roughness: 0.35, metalness: 0.7 })
    );
    watchBand.position.set(0, 0.05, 0);
    watchGroup.add(watchBand);
    watchGroup.visible = Boolean(gear.watch);
    handGroup.add(watchGroup);

    const toolGroup = new THREE.Group();
    toolGroup.name = '__Gear_tool__';
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.65, 10),
      new THREE.MeshStandardMaterial({ color: '#78502b', roughness: 0.72 })
    );
    handle.rotation.x = Math.PI * 0.42;
    handle.position.set(0, -0.02, 0.25);
    handle.castShadow = true;
    toolGroup.add(handle);
    toolGroup.visible = Boolean(gear.tool);
    handGroup.add(toolGroup);

    nodes.rightHandAnchor.add(handGroup);

    // 6. Subtle bone-bound chest accents
    clearNamedGroup(nodes.chestAnchorParent, CLOTHING_ACCENT_NAME);
    if (custom.clothingStyle === 'بدلة') {
      const accentGroup = new THREE.Group();
      accentGroup.name = CLOTHING_ACCENT_NAME;
      const tie = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.026, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: '#8f1d1d', roughness: 0.45 })
      );
      tie.position.set(0, -0.02, 0.14);
      accentGroup.add(tie);
      nodes.chestAnchorParent.add(accentGroup);
    }
  }

  public static applyEquippedGear(
    nodes: DetectedCharacterNodes,
    gear: EquippedGearState
  ): void {
    const toggle = (parent: THREE.Object3D, name: string, vis: boolean) => {
      const obj = parent.getObjectByName(name);
      if (obj) obj.visible = vis;
    };
    toggle(nodes.headAnchor, '__Gear_cap__', Boolean(gear.cap));
    toggle(nodes.headAnchor, '__Gear_glasses__', Boolean(gear.glasses));
    toggle(nodes.backAnchor, '__Gear_backpack__', Boolean(gear.backpack));
    toggle(nodes.rightHandAnchor, '__Gear_watch__', Boolean(gear.watch));
    toggle(nodes.rightHandAnchor, '__Gear_tool__', Boolean(gear.tool));
  }
}
