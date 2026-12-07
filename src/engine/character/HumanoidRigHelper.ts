import * as THREE from 'three';

let sharedShadowTex: THREE.CanvasTexture | null = null;

/**
 * Shared soft radial gradient contact-shadow disc texture.
 * Ensures player, NPCs, and vehicles feel solidly grounded even when
 * hardware directional shadows are unavailable.
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(15, 12, 8, 0.52)');
    grad.addColorStop(0.55, 'rgba(15, 12, 8, 0.24)');
    grad.addColorStop(1, 'rgba(15, 12, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedShadowTex = tex;
  return tex;
}

export function createContactShadowMesh(radiusX: number, radiusZ = radiusX): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '__ContactShadow__';
  mesh.position.y = 0.015;
  mesh.renderOrder = -1;
  return mesh;
}

export interface HumanoidBones {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  chest?: THREE.Object3D;
  neck?: THREE.Object3D;
  head?: THREE.Object3D;
  leftShoulder?: THREE.Object3D;
  leftElbow?: THREE.Object3D;
  leftHand?: THREE.Object3D;
  rightShoulder?: THREE.Object3D;
  rightElbow?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  leftHip?: THREE.Object3D;
  leftKnee?: THREE.Object3D;
  leftFoot?: THREE.Object3D;
  rightHip?: THREE.Object3D;
  rightKnee?: THREE.Object3D;
  rightFoot?: THREE.Object3D;
  // Facial articulation bones (Polyfork & Mixamo/standard rigs)
  faceJaw?: THREE.Object3D;
  faceLidL?: THREE.Object3D;
  faceLidR?: THREE.Object3D;
  faceEyeL?: THREE.Object3D;
  faceEyeR?: THREE.Object3D;
  faceBrowL?: THREE.Object3D;
  faceBrowR?: THREE.Object3D;
  faceMouthL?: THREE.Object3D;
  faceMouthR?: THREE.Object3D;
}

export interface DetectedCharacterNodes {
  headAnchor: THREE.Group;
  backAnchor: THREE.Group;
  rightHandAnchor: THREE.Group;
  headAnchorParent: THREE.Object3D;
  headLocalOffset: THREE.Vector3;
  headRadius: number;
  chestAnchorParent: THREE.Object3D;
  pelvisAnchorParent: THREE.Object3D;
  totalHeight: number;
  hasSyntheticRig: boolean;
  bones: HumanoidBones;
}

function findBoneByKeywords(root: THREE.Object3D, patterns: RegExp[]): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (found) return;
    if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
      const name = obj.name.toLowerCase();
      if (patterns.some((p) => p.test(name))) {
        found = obj;
      }
    }
  });
  return found;
}

function cacheRestTransform(bone?: THREE.Object3D): void {
  if (!bone) return;
  if (!bone.userData.__restPos) {
    bone.userData.__restPos = bone.position.clone();
  }
  if (!bone.userData.__restQuat) {
    bone.userData.__restQuat = bone.quaternion.clone();
  }
  if (!bone.userData.__restScale) {
    bone.userData.__restScale = bone.scale.clone();
  }
}

/**
 * Inspects an already-normalized character wrapper (0..totalHeight, centered X/Z).
 * If the GLB has no humanoid skeleton (static mesh), builds a full 16-bone procedural
 * THREE.Bone hierarchy + facial bones + converts static meshes to SkinnedMesh bound by vertex
 * Y/X weights so arms, hands, legs, knees, feet, torso, and head articulate smoothly, and attaches
 * exact HeadAnchor, BackAnchor, and RightHandAnchor sockets directly onto bones.
 */
export function ensureHumanoidSkeletonAndAnchors(modelRoot: THREE.Object3D): DetectedCharacterNodes {
  modelRoot.updateMatrixWorld(true);
  const fullBox = new THREE.Box3().setFromObject(modelRoot);
  const fullSize = new THREE.Vector3();
  fullBox.getSize(fullSize);
  const totalHeight = Math.max(0.8, fullSize.y);
  const fullDepth = Math.max(0.18, fullSize.z);
  const fullWidth = Math.max(0.28, fullSize.x);

  let hips = findBoneByKeywords(modelRoot, [/^hips?$/i, /pelvis/i, /root_?hips/i]);
  let spine = findBoneByKeywords(modelRoot, [/^spine$/i, /spine_?0?1/i]);
  let chest = findBoneByKeywords(modelRoot, [/spine_?0?2/i, /chest/i, /upper_?chest/i]);
  let neck = findBoneByKeywords(modelRoot, [/^neck/i]);
  let head = findBoneByKeywords(modelRoot, [/^head$/i, /mixamorig:?head/i, /head_?top/i]);

  let leftShoulder = findBoneByKeywords(modelRoot, [/left_?arm$/i, /l_?upper_?arm/i, /upperarm_?l/i, /leftupperarm/i, /left_?shoulder/i]);
  let leftElbow = findBoneByKeywords(modelRoot, [/left_?fore_?arm/i, /l_?forearm/i, /lowerarm_?l/i, /leftlowerarm/i, /left_?elbow/i]);
  let leftHand = findBoneByKeywords(modelRoot, [/left_?hand/i, /l_?hand/i, /hand_?l/i, /leftwrist/i]);
  let rightShoulder = findBoneByKeywords(modelRoot, [/right_?arm$/i, /r_?upper_?arm/i, /upperarm_?r/i, /rightupperarm/i, /right_?shoulder/i]);
  let rightElbow = findBoneByKeywords(modelRoot, [/right_?fore_?arm/i, /r_?forearm/i, /lowerarm_?r/i, /rightlowerarm/i, /right_?elbow/i]);
  let rightHand = findBoneByKeywords(modelRoot, [/right_?hand/i, /r_?hand/i, /hand_?r/i, /rightwrist/i]);

  let leftHip = findBoneByKeywords(modelRoot, [/left_?up_?leg/i, /l_?thigh/i, /thigh_?l/i, /leftthigh/i, /left_?hip/i]);
  let leftKnee = findBoneByKeywords(modelRoot, [/left_?leg$/i, /l_?calf/i, /shin_?l/i, /leftshin/i, /left_?knee/i]);
  let leftFoot = findBoneByKeywords(modelRoot, [/left_?foot/i, /l_?foot/i, /foot_?l/i, /leftankle/i]);
  let rightHip = findBoneByKeywords(modelRoot, [/right_?up_?leg/i, /r_?thigh/i, /thigh_?r/i, /rightthigh/i, /right_?hip/i]);
  let rightKnee = findBoneByKeywords(modelRoot, [/right_?leg$/i, /r_?calf/i, /shin_?r/i, /rightshin/i, /right_?knee/i]);
  let rightFoot = findBoneByKeywords(modelRoot, [/right_?foot/i, /r_?foot/i, /foot_?r/i, /rightankle/i]);

  let faceJaw = findBoneByKeywords(modelRoot, [/face_?jaw/i, /^jaw$/i]);
  let faceLidL = findBoneByKeywords(modelRoot, [/face_?lidl/i, /eyelid_?l/i]);
  let faceLidR = findBoneByKeywords(modelRoot, [/face_?lidr/i, /eyelid_?r/i]);
  let faceEyeL = findBoneByKeywords(modelRoot, [/face_?eyel/i, /^eye_?l$/i]);
  let faceEyeR = findBoneByKeywords(modelRoot, [/face_?eyer/i, /^eye_?r$/i]);
  let faceBrowL = findBoneByKeywords(modelRoot, [/face_?browl/i, /eyebrow_?l/i]);
  let faceBrowR = findBoneByKeywords(modelRoot, [/face_?browr/i, /eyebrow_?r/i]);
  let faceMouthL = findBoneByKeywords(modelRoot, [/face_?mouthl/i]);
  let faceMouthR = findBoneByKeywords(modelRoot, [/face_?mouthr/i]);

  let hasSyntheticRig = false;

  // Check whether the GLB has real articulated limb & head bones
  const hasNativeSkeleton = Boolean(head && hips && (leftHip || rightHip) && (leftShoulder || rightShoulder));

  if (!hasNativeSkeleton) {
    hasSyntheticRig = true;
    const synthRig = buildSyntheticHumanoidRig(modelRoot, totalHeight, fullWidth);
    hips = synthRig.hips;
    spine = synthRig.spine;
    chest = synthRig.chest;
    neck = synthRig.neck;
    head = synthRig.head;
    leftShoulder = synthRig.leftShoulder;
    leftElbow = synthRig.leftElbow;
    leftHand = synthRig.leftHand;
    rightShoulder = synthRig.rightShoulder;
    rightElbow = synthRig.rightElbow;
    rightHand = synthRig.rightHand;
    leftHip = synthRig.leftHip;
    leftKnee = synthRig.leftKnee;
    leftFoot = synthRig.leftFoot;
    rightHip = synthRig.rightHip;
    rightKnee = synthRig.rightKnee;
    rightFoot = synthRig.rightFoot;
    faceJaw = synthRig.faceJaw;
    faceLidL = synthRig.faceLidL;
    faceLidR = synthRig.faceLidR;
    faceEyeL = synthRig.faceEyeL;
    faceEyeR = synthRig.faceEyeR;
    faceBrowL = synthRig.faceBrowL;
    faceBrowR = synthRig.faceBrowR;
    faceMouthL = synthRig.faceMouthL;
    faceMouthR = synthRig.faceMouthR;
  }

  const bones: HumanoidBones = {
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftElbow,
    leftHand,
    rightShoulder,
    rightElbow,
    rightHand,
    leftHip,
    leftKnee,
    leftFoot,
    rightHip,
    rightKnee,
    rightFoot,
    faceJaw,
    faceLidL,
    faceLidR,
    faceEyeL,
    faceEyeR,
    faceBrowL,
    faceBrowR,
    faceMouthL,
    faceMouthR,
  };

  Object.values(bones).forEach((b) => cacheRestTransform(b));

  modelRoot.updateMatrixWorld(true);
  const headRadius = totalHeight * 0.072;
  const headAnchorParent: THREE.Object3D = head ?? chest ?? modelRoot;
  const chestAnchorParent: THREE.Object3D = chest ?? spine ?? hips ?? modelRoot;
  const pelvisAnchorParent: THREE.Object3D = hips ?? modelRoot;

  // Compute exact skull center in Head bone's local space
  const headCenterWorld = new THREE.Vector3(
    (fullBox.min.x + fullBox.max.x) * 0.5,
    fullBox.max.y - headRadius * 1.12,
    (fullBox.min.z + fullBox.max.z) * 0.5
  );
  const headLocalOffset = headCenterWorld.clone();
  headAnchorParent.worldToLocal(headLocalOffset);

  // Create or reuse exact bone-parented HeadAnchor
  let headAnchor = headAnchorParent.getObjectByName('HeadAnchor') as THREE.Group | undefined;
  if (!headAnchor) {
    headAnchor = new THREE.Group();
    headAnchor.name = 'HeadAnchor';
    headAnchorParent.add(headAnchor);
  }
  headAnchor.position.copy(headLocalOffset);

  // Create or reuse exact bone-parented BackAnchor (mid-back on Chest/Spine)
  const backWorld = new THREE.Vector3(
    (fullBox.min.x + fullBox.max.x) * 0.5,
    totalHeight * 0.67,
    (fullBox.min.z + fullBox.max.z) * 0.5 - Math.min(0.16, fullDepth * 0.34)
  );
  const backLocal = backWorld.clone();
  chestAnchorParent.worldToLocal(backLocal);

  let backAnchor = chestAnchorParent.getObjectByName('BackAnchor') as THREE.Group | undefined;
  if (!backAnchor) {
    backAnchor = new THREE.Group();
    backAnchor.name = 'BackAnchor';
    chestAnchorParent.add(backAnchor);
  }
  backAnchor.position.copy(backLocal);

  // Create or reuse RightHandAnchor for tools/watch
  const handParent: THREE.Object3D = rightHand ?? rightElbow ?? rightShoulder ?? chestAnchorParent;
  const handWorld = new THREE.Vector3(
    -Math.min(0.28, fullWidth * 0.38),
    totalHeight * 0.49,
    0.04
  );
  const handLocal = handWorld.clone();
  handParent.worldToLocal(handLocal);

  let rightHandAnchor = handParent.getObjectByName('RightHandAnchor') as THREE.Group | undefined;
  if (!rightHandAnchor) {
    rightHandAnchor = new THREE.Group();
    rightHandAnchor.name = 'RightHandAnchor';
    handParent.add(rightHandAnchor);
  }
  rightHandAnchor.position.copy(handLocal);

  return {
    headAnchor,
    backAnchor,
    rightHandAnchor,
    headAnchorParent: headAnchor,
    headLocalOffset: new THREE.Vector3(0, 0, 0),
    headRadius,
    chestAnchorParent,
    pelvisAnchorParent,
    totalHeight,
    hasSyntheticRig,
    bones,
  };
}

/**
 * Converts static non-skinned GLB humanoid meshes into true SkinnedMesh instances
 * driven by a 16-bone synthetic humanoid skeleton (including hands & feet) + facial bones.
 */
function buildSyntheticHumanoidRig(
  modelRoot: THREE.Object3D,
  H: number,
  W: number
): HumanoidBones {
  const halfShoulder = Math.min(0.22, Math.max(0.14, W * 0.25));
  const halfHip = Math.min(0.11, Math.max(0.08, W * 0.13));

  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, H * 0.52, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, H * 0.11, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, H * 0.15, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, H * 0.08, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, H * 0.05, 0);
  neck.add(head);

  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'LeftShoulder';
  leftShoulder.position.set(halfShoulder, H * 0.04, 0);
  chest.add(leftShoulder);

  const leftElbow = new THREE.Bone();
  leftElbow.name = 'LeftElbow';
  leftElbow.position.set(0, -H * 0.14, 0);
  leftShoulder.add(leftElbow);

  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0, -H * 0.12, 0);
  leftElbow.add(leftHand);

  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'RightShoulder';
  rightShoulder.position.set(-halfShoulder, H * 0.04, 0);
  chest.add(rightShoulder);

  const rightElbow = new THREE.Bone();
  rightElbow.name = 'RightElbow';
  rightElbow.position.set(0, -H * 0.14, 0);
  rightShoulder.add(rightElbow);

  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(0, -H * 0.12, 0);
  rightElbow.add(rightHand);

  const leftHip = new THREE.Bone();
  leftHip.name = 'LeftHip';
  leftHip.position.set(halfHip, -H * 0.03, 0);
  hips.add(leftHip);

  const leftKnee = new THREE.Bone();
  leftKnee.name = 'LeftKnee';
  leftKnee.position.set(0, -H * 0.22, 0);
  leftHip.add(leftKnee);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  leftFoot.position.set(0, -H * 0.21, 0);
  leftKnee.add(leftFoot);

  const rightHip = new THREE.Bone();
  rightHip.name = 'RightHip';
  rightHip.position.set(-halfHip, -H * 0.03, 0);
  hips.add(rightHip);

  const rightKnee = new THREE.Bone();
  rightKnee.name = 'RightKnee';
  rightKnee.position.set(0, -H * 0.22, 0);
  rightHip.add(rightKnee);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  rightFoot.position.set(0, -H * 0.21, 0);
  rightKnee.add(rightFoot);

  // Facial articulation sub-bones parented to Head
  const faceJaw = new THREE.Bone();
  faceJaw.name = 'Face_Jaw';
  faceJaw.position.set(0, H * 0.025, H * 0.03);
  head.add(faceJaw);

  const faceLidL = new THREE.Bone();
  faceLidL.name = 'Face_LidL';
  faceLidL.position.set(H * 0.022, H * 0.072, H * 0.052);
  head.add(faceLidL);

  const faceLidR = new THREE.Bone();
  faceLidR.name = 'Face_LidR';
  faceLidR.position.set(-H * 0.022, H * 0.072, H * 0.052);
  head.add(faceLidR);

  const faceEyeL = new THREE.Bone();
  faceEyeL.name = 'Face_EyeL';
  faceEyeL.position.set(H * 0.022, H * 0.068, H * 0.05);
  head.add(faceEyeL);

  const faceEyeR = new THREE.Bone();
  faceEyeR.name = 'Face_EyeR';
  faceEyeR.position.set(-H * 0.022, H * 0.068, H * 0.05);
  head.add(faceEyeR);

  const faceBrowL = new THREE.Bone();
  faceBrowL.name = 'Face_BrowL';
  faceBrowL.position.set(H * 0.022, H * 0.088, H * 0.052);
  head.add(faceBrowL);

  const faceBrowR = new THREE.Bone();
  faceBrowR.name = 'Face_BrowR';
  faceBrowR.position.set(-H * 0.022, H * 0.088, H * 0.052);
  head.add(faceBrowR);

  const faceMouthL = new THREE.Bone();
  faceMouthL.name = 'Face_MouthL';
  faceMouthL.position.set(H * 0.014, H * 0.035, H * 0.055);
  faceJaw.add(faceMouthL);

  const faceMouthR = new THREE.Bone();
  faceMouthR.name = 'Face_MouthR';
  faceMouthR.position.set(-H * 0.014, H * 0.035, H * 0.055);
  faceJaw.add(faceMouthR);

  const boneList: THREE.Bone[] = [
    hips, // 0
    spine, // 1
    chest, // 2
    head, // 3
    leftShoulder, // 4
    leftElbow, // 5
    leftHand, // 6
    rightShoulder, // 7
    rightElbow, // 8
    rightHand, // 9
    leftHip, // 10
    leftKnee, // 11
    leftFoot, // 12
    rightHip, // 13
    rightKnee, // 14
    rightFoot, // 15
    faceJaw, // 16
    faceLidL, // 17
    faceLidR, // 18
    faceBrowL, // 19
    faceBrowR, // 20
  ];

  modelRoot.add(hips);
  modelRoot.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  const staticMeshes: THREE.Mesh[] = [];
  modelRoot.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (
      m.isMesh &&
      !(m as THREE.SkinnedMesh).isSkinnedMesh &&
      !m.name.startsWith('__')
    ) {
      staticMeshes.push(m);
    }
  });

  const modelRootInv = new THREE.Matrix4().copy(modelRoot.matrixWorld).invert();
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const armThresholdX = halfShoulder * 0.68;

  for (const mesh of staticMeshes) {
    const geo = mesh.geometry.clone();
    tempMat.multiplyMatrices(modelRootInv, mesh.matrixWorld);
    geo.applyMatrix4(tempMat);

    const posAttr = geo.attributes.position;
    if (!posAttr) continue;

    const count = posAttr.count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      tempPos.fromBufferAttribute(posAttr, i);
      const ny = THREE.MathUtils.clamp(tempPos.y / H, 0, 1);
      const vx = tempPos.x;

      let b0 = 0;
      let b1 = 0;
      let w0 = 1;
      let w1 = 0;

      if (ny >= 0.835) {
        if (tempPos.z > 0.015 && ny >= 0.875 && ny < 0.908) {
          b0 = 16; // Face_Jaw
          b1 = 3;
          w0 = 0.45;
          w1 = 0.55;
        } else if (tempPos.z > 0.015 && ny >= 0.91 && ny < 0.935) {
          b0 = vx >= 0 ? 17 : 18; // Face_LidL / R
          b1 = 3;
          w0 = 0.4;
          w1 = 0.6;
        } else if (tempPos.z > 0.015 && ny >= 0.935 && ny < 0.965) {
          b0 = vx >= 0 ? 19 : 20; // Face_BrowL / R
          b1 = 3;
          w0 = 0.45;
          w1 = 0.55;
        } else {
          b0 = 3;
          b1 = 2;
          const blend = THREE.MathUtils.smoothstep(ny, 0.835, 0.87);
          w0 = blend;
          w1 = 1 - blend;
        }
      } else if (ny >= 0.50 && vx > armThresholdX) {
        if (ny < 0.56) {
          const handT = THREE.MathUtils.smoothstep(ny, 0.50, 0.56);
          b0 = 5; // LeftElbow
          b1 = 6; // LeftHand
          w0 = handT;
          w1 = 1 - handT;
        } else {
          const elbowT = THREE.MathUtils.smoothstep(ny, 0.65, 0.72);
          b0 = 4; // LeftShoulder
          b1 = 5; // LeftElbow
          w0 = elbowT;
          w1 = 1 - elbowT;
        }
      } else if (ny >= 0.50 && vx < -armThresholdX) {
        if (ny < 0.56) {
          const handT = THREE.MathUtils.smoothstep(ny, 0.50, 0.56);
          b0 = 8; // RightElbow
          b1 = 9; // RightHand
          w0 = handT;
          w1 = 1 - handT;
        } else {
          const elbowT = THREE.MathUtils.smoothstep(ny, 0.65, 0.72);
          b0 = 7; // RightShoulder
          b1 = 8; // RightElbow
          w0 = elbowT;
          w1 = 1 - elbowT;
        }
      } else if (ny >= 0.63) {
        const chestT = THREE.MathUtils.smoothstep(ny, 0.63, 0.73);
        b0 = 2;
        b1 = 1;
        w0 = chestT;
        w1 = 1 - chestT;
      } else if (ny >= 0.52) {
        const spineT = THREE.MathUtils.smoothstep(ny, 0.52, 0.62);
        b0 = 1;
        b1 = 0;
        w0 = spineT;
        w1 = 1 - spineT;
      } else if (ny >= 0.45) {
        const hipBone = vx >= 0 ? 10 : 13;
        const t = THREE.MathUtils.smoothstep(ny, 0.45, 0.52);
        b0 = 0;
        b1 = hipBone;
        w0 = t;
        w1 = 1 - t;
      } else if (vx >= 0) {
        if (ny < 0.08) {
          const footT = THREE.MathUtils.smoothstep(ny, 0.04, 0.08);
          b0 = 11; // LeftKnee
          b1 = 12; // LeftFoot
          w0 = footT;
          w1 = 1 - footT;
        } else {
          const kneeT = THREE.MathUtils.smoothstep(ny, 0.24, 0.30);
          b0 = 10; // LeftHip
          b1 = 11; // LeftKnee
          w0 = kneeT;
          w1 = 1 - kneeT;
        }
      } else {
        if (ny < 0.08) {
          const footT = THREE.MathUtils.smoothstep(ny, 0.04, 0.08);
          b0 = 14; // RightKnee
          b1 = 15; // RightFoot
          w0 = footT;
          w1 = 1 - footT;
        } else {
          const kneeT = THREE.MathUtils.smoothstep(ny, 0.24, 0.30);
          b0 = 13; // RightHip
          b1 = 14; // RightKnee
          w0 = kneeT;
          w1 = 1 - kneeT;
        }
      }

      const o = i * 4;
      skinIndices[o] = b0;
      skinIndices[o + 1] = b1;
      skinWeights[o] = w0;
      skinWeights[o + 1] = w1;
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const skinned = new THREE.SkinnedMesh(geo, mesh.material);
    skinned.name = mesh.name || 'RiggedBodyPart';
    skinned.castShadow = mesh.castShadow;
    skinned.receiveShadow = mesh.receiveShadow;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.remove(mesh);
    }
    mesh.geometry.dispose();

    modelRoot.add(skinned);
    skinned.updateMatrixWorld(true);
    skinned.bind(skeleton, skinned.matrixWorld);
  }

  return {
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftElbow,
    leftHand,
    rightShoulder,
    rightElbow,
    rightHand,
    leftHip,
    leftKnee,
    leftFoot,
    rightHip,
    rightKnee,
    rightFoot,
    faceJaw,
    faceLidL,
    faceLidR,
    faceEyeL,
    faceEyeR,
    faceBrowL,
    faceBrowR,
    faceMouthL,
    faceMouthR,
  };
}
