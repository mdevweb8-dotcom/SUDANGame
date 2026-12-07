import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type SkinRegionHint =
  | 'torso_neck'
  | 'arm_L'
  | 'arm_R'
  | 'hand_L'
  | 'hand_R'
  | 'leg_L'
  | 'leg_R'
  | 'foot_L'
  | 'foot_R'
  | 'head'
  | 'skirt';

export interface HumanoidRigBones {
  hips: THREE.Bone; // 0
  spine: THREE.Bone; // 1
  chest: THREE.Bone; // 2
  neck: THREE.Bone; // 3
  head: THREE.Bone; // 4
  leftShoulder: THREE.Bone; // 5
  leftElbow: THREE.Bone; // 6
  leftHand: THREE.Bone; // 7
  rightShoulder: THREE.Bone; // 8
  rightElbow: THREE.Bone; // 9
  rightHand: THREE.Bone; // 10
  leftHip: THREE.Bone; // 11
  leftKnee: THREE.Bone; // 12
  leftFoot: THREE.Bone; // 13
  rightHip: THREE.Bone; // 14
  rightKnee: THREE.Bone; // 15
  rightFoot: THREE.Bone; // 16
  faceJaw: THREE.Bone; // 17
  faceLidL: THREE.Bone; // 18
  faceLidR: THREE.Bone; // 19
}

export interface AnatomicalLandmarks {
  totalHeight: number;
  hipsY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckBaseY: number;
  headCenterY: number;
  headRadius: number;
  shoulderX: number;
  hipX: number;
  kneeY: number;
  ankleY: number;
  leftArmPoints: THREE.Vector3[];
  rightArmPoints: THREE.Vector3[];
  leftLegPoints: THREE.Vector3[];
  rightLegPoints: THREE.Vector3[];
}

export const CANONICAL_LANDMARKS: AnatomicalLandmarks = {
  totalHeight: 1.80,
  hipsY: 0.92,
  waistY: 1.08,
  chestY: 1.30,
  shoulderY: 1.42,
  neckBaseY: 1.48,
  headCenterY: 1.66,
  headRadius: 0.112,
  shoulderX: 0.185,
  hipX: 0.095,
  kneeY: 0.48,
  ankleY: 0.09,
  // 6-point anatomical CatmullRomCurve3 control paths in true A-Pose
  leftArmPoints: [
    new THREE.Vector3(0.135, 1.41, -0.01), // 0: embedded inside deltoid/chest
    new THREE.Vector3(0.205, 1.38, -0.01), // 1: shoulder cap
    new THREE.Vector3(0.265, 1.25, -0.015), // 2: mid upper arm (bicep)
    new THREE.Vector3(0.315, 1.12, -0.025), // 3: elbow (slight natural bend)
    new THREE.Vector3(0.355, 0.99, 0.005), // 4: forearm muscle swell
    new THREE.Vector3(0.388, 0.87, 0.025), // 5: wrist
  ],
  rightArmPoints: [
    new THREE.Vector3(-0.135, 1.41, -0.01),
    new THREE.Vector3(-0.205, 1.38, -0.01),
    new THREE.Vector3(-0.265, 1.25, -0.015),
    new THREE.Vector3(-0.315, 1.12, -0.025),
    new THREE.Vector3(-0.355, 0.99, 0.005),
    new THREE.Vector3(-0.388, 0.87, 0.025),
  ],
  leftLegPoints: [
    new THREE.Vector3(0.092, 0.92, 0.0), // 0: hip socket inside pelvis
    new THREE.Vector3(0.098, 0.77, 0.012), // 1: upper thigh
    new THREE.Vector3(0.096, 0.60, 0.018), // 2: lower thigh
    new THREE.Vector3(0.095, 0.48, 0.014), // 3: knee
    new THREE.Vector3(0.095, 0.32, -0.016), // 4: calf curve
    new THREE.Vector3(0.095, 0.08, -0.005), // 5: ankle
  ],
  rightLegPoints: [
    new THREE.Vector3(-0.092, 0.92, 0.0),
    new THREE.Vector3(-0.098, 0.77, 0.012),
    new THREE.Vector3(-0.096, 0.60, 0.018),
    new THREE.Vector3(-0.095, 0.48, 0.014),
    new THREE.Vector3(-0.095, 0.32, -0.016),
    new THREE.Vector3(-0.095, 0.08, -0.005),
  ],
};

/**
 * Builds the 20-bone anatomical THREE.Skeleton in A-Pose bind configuration.
 * Left = +X, Right = -X, Forward = +Z, Up = +Y.
 */
export function createHumanoidSkeleton(): {
  bones: HumanoidRigBones;
  boneList: THREE.Bone[];
  skeleton: THREE.Skeleton;
} {
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.92, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.16, 0); // world y=1.08
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, 0.20, 0); // world y=1.28
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, 0.21, 0); // world y=1.49
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.10, 0); // world y=1.59
  neck.add(head);

  // Left Arm (+X)
  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'LeftShoulder';
  leftShoulder.position.set(0.185, 0.13, -0.01); // world (0.185, 1.41, -0.01)
  chest.add(leftShoulder);

  const leftElbow = new THREE.Bone();
  leftElbow.name = 'LeftElbow';
  leftElbow.position.set(0.13, -0.29, -0.015); // world (0.315, 1.12, -0.025)
  leftShoulder.add(leftElbow);

  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0.073, -0.25, 0.05); // world (0.388, 0.87, 0.025)
  leftElbow.add(leftHand);

  // Right Arm (-X)
  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'RightShoulder';
  rightShoulder.position.set(-0.185, 0.13, -0.01);
  chest.add(rightShoulder);

  const rightElbow = new THREE.Bone();
  rightElbow.name = 'RightElbow';
  rightElbow.position.set(-0.13, -0.29, -0.015);
  rightShoulder.add(rightElbow);

  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(-0.073, -0.25, 0.05);
  rightElbow.add(rightHand);

  // Left Leg (+X)
  const leftHip = new THREE.Bone();
  leftHip.name = 'LeftHip';
  leftHip.position.set(0.095, -0.02, 0); // world (0.095, 0.90, 0)
  hips.add(leftHip);

  const leftKnee = new THREE.Bone();
  leftKnee.name = 'LeftKnee';
  leftKnee.position.set(0, -0.42, 0.014); // world (0.095, 0.48, 0.014)
  leftHip.add(leftKnee);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  leftFoot.position.set(0, -0.40, -0.019); // world (0.095, 0.08, -0.005)
  leftKnee.add(leftFoot);

  // Right Leg (-X)
  const rightHip = new THREE.Bone();
  rightHip.name = 'RightHip';
  rightHip.position.set(-0.095, -0.02, 0);
  hips.add(rightHip);

  const rightKnee = new THREE.Bone();
  rightKnee.name = 'RightKnee';
  rightKnee.position.set(0, -0.42, 0.014);
  rightHip.add(rightKnee);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  rightFoot.position.set(0, -0.40, -0.019);
  rightKnee.add(rightFoot);

  // Facial sub-bones
  const faceJaw = new THREE.Bone();
  faceJaw.name = 'Face_Jaw';
  faceJaw.position.set(0, 0.01, 0.055);
  head.add(faceJaw);

  const faceLidL = new THREE.Bone();
  faceLidL.name = 'Face_LidL';
  faceLidL.position.set(0.04, 0.09, 0.10);
  head.add(faceLidL);

  const faceLidR = new THREE.Bone();
  faceLidR.name = 'Face_LidR';
  faceLidR.position.set(-0.04, 0.09, 0.10);
  head.add(faceLidR);

  const boneList: THREE.Bone[] = [
    hips, // 0
    spine, // 1
    chest, // 2
    neck, // 3
    head, // 4
    leftShoulder, // 5
    leftElbow, // 6
    leftHand, // 7
    rightShoulder, // 8
    rightElbow, // 9
    rightHand, // 10
    leftHip, // 11
    leftKnee, // 12
    leftFoot, // 13
    rightHip, // 14
    rightKnee, // 15
    rightFoot, // 16
    faceJaw, // 17
    faceLidL, // 18
    faceLidR, // 19
  ];

  hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  return {
    bones: {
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
    },
    boneList,
    skeleton,
  };
}

/**
 * Creates a smooth variable-radius anatomical TubeGeometry along a CatmullRomCurve3.
 * Uses THREE.TubeGeometry directly for ring topology, then radially scales each ring
 * around the curve centerline to form deltoids, biceps, elbows, forearms, thighs, knees, and calves.
 */
export function createAnatomicalTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number) => { rx: number; rz: number }
): THREE.BufferGeometry {
  const tube = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = tube.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegments + 1;
  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const sideAxis = new THREE.Vector3();
  const frontAxis = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    curve.getTangentAt(t, tangent).normalize();

    // Stable anatomical side/front basis
    frontAxis.set(0, 0, 1);
    if (Math.abs(tangent.dot(frontAxis)) > 0.92) {
      frontAxis.set(1, 0, 0);
    }
    sideAxis.crossVectors(frontAxis, tangent).normalize();
    frontAxis.crossVectors(tangent, sideAxis).normalize();

    const { rx, rz } = radiusFn(t);

    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      offset.fromBufferAttribute(pos, idx).sub(center);
      const sx = offset.dot(sideAxis);
      const sz = offset.dot(frontAxis);
      offset
        .copy(center)
        .addScaledVector(sideAxis, sx * rx)
        .addScaledVector(frontAxis, sz * rz);
      pos.setXYZ(idx, offset.x, offset.y, offset.z);
    }
  }

  pos.needsUpdate = true;
  tube.computeVertexNormals();
  return tube;
}

/**
 * Builds an organic anatomical Torso + Pelvis + Neck using THREE.LatheGeometry
 * sculpted with non-circular human cross-sections (elliptical ribs/waist, S-curve spine,
 * pectoral fullness, trapezius slope, smooth neck transition).
 */
export function buildAnatomicalTorsoAndNeckGeometry(
  gender: 'male' | 'female' = 'male',
  tuckUnderGarment = false
): THREE.BufferGeometry {
  const isFemale = gender === 'female';

  // Profile from lower pelvis crotch (y=0.84) to upper neck inside skull (y=1.62)
  const profile: [number, number][] = [
    [0.015, 0.84],
    [0.120, 0.86],
    [0.148, 0.91], // Pelvis / hips
    [0.140, 0.98],
    [isFemale ? 0.114 : 0.128, 1.07], // Waist
    [isFemale ? 0.132 : 0.146, 1.18], // Lower ribcage
    [isFemale ? 0.148 : 0.162, 1.31], // Chest
    [isFemale ? 0.144 : 0.164, 1.40], // Upper chest / shoulder girdle
    [0.115, 1.455], // Trapezius slope
    [0.064, 1.495], // Neck base
    [0.056, 1.565], // Mid neck
    [0.054, 1.64], // Upper neck seated cleanly inside skull
  ];

  const lathePoints = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(lathePoints, 20);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const radialLen = Math.hypot(x, z);
    if (radialLen > 1e-5) {
      // X-to-Z anatomical flatness (human torso is wider in X than Z, neck is nearly circular)
      const neckBlend = THREE.MathUtils.smoothstep(y, 1.44, 1.51);
      const xScale = THREE.MathUtils.lerp(isFemale ? 1.12 : 1.18, 0.96, neckBlend);
      const zScale = THREE.MathUtils.lerp(0.74, 1.0, neckBlend);

      x *= xScale;
      z *= zScale;

      // Subtle widening at the shoulder girdle (y = 1.36..1.44)
      const shoulderMask = Math.exp(-Math.pow((y - 1.39) / 0.065, 2));
      x *= 1 + shoulderMask * (isFemale ? 0.08 : 0.14);

      if (tuckUnderGarment && y < 1.47) {
        // Tuck torso shell slightly inside clothing while keeping neck base untouched
        const keepFull = THREE.MathUtils.smoothstep(y, 1.41, 1.47);
        const factor = THREE.MathUtils.lerp(0.89, 1.0, keepFull);
        x *= factor;
        z *= factor;
      }

      // Subtle hip flare for female silhouette
      if (isFemale) {
        const hipMask = Math.exp(-Math.pow((y - 0.93) / 0.07, 2));
        x *= 1 + hipMask * 0.08;
      }

      // Natural spinal S-curve along Z (lumbar curve inward, upper back outward, neck forward)
      const lumbarCurve = Math.exp(-Math.pow((y - 1.08) / 0.11, 2)) * 0.014;
      const chestCurve = Math.exp(-Math.pow((y - 1.31) / 0.12, 2)) * -0.008;
      const neckForward = THREE.MathUtils.smoothstep(y, 1.46, 1.58) * 0.012;
      z += lumbarCurve + chestCurve + neckForward;

      // Subtle pectoral / bust contour on front (+Z)
      if (z > 0.02) {
        const chestFront = Math.exp(-Math.pow((y - 1.30) / 0.075, 2));
        z += chestFront * (isFemale ? 0.026 : 0.016);
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an anatomical hand (palm + angled thumb + grouped sculpted fingers)
 * using CapsuleGeometry merged cleanly via BufferGeometryUtils.
 */
export function buildAnatomicalHandGeometry(side: 1 | -1): THREE.BufferGeometry {
  const wrist = side === 1 ? CANONICAL_LANDMARKS.leftArmPoints[5] : CANONICAL_LANDMARKS.rightArmPoints[5];
  const forearm = side === 1 ? CANONICAL_LANDMARKS.leftArmPoints[4] : CANONICAL_LANDMARKS.rightArmPoints[4];
  const dir = wrist.clone().sub(forearm).normalize();

  const parts: THREE.BufferGeometry[] = [];

  // Palm
  const palm = new THREE.CapsuleGeometry(0.026, 0.044, 4, 8);
  palm.scale(1.1, 1.0, 0.62);
  parts.push(palm);

  // Fingers block (4 gently curved tapered finger capsules seated into palm)
  const fingerOffsets = [-0.021, -0.007, 0.007, 0.021];
  const fingerLengths = [0.042, 0.048, 0.045, 0.036];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.CapsuleGeometry(0.0072, fingerLengths[i], 3, 6);
    f.translate(fingerOffsets[i] * side, -0.056 - (fingerLengths[i] - 0.04) * 0.3, 0.005);
    f.rotateX(0.14);
    parts.push(f);
  }

  // Thumb angled inward (+Z & toward body)
  const thumb = new THREE.CapsuleGeometry(0.0085, 0.032, 3, 6);
  thumb.rotateZ(-side * 0.55);
  thumb.rotateX(0.28);
  thumb.translate(-side * 0.028, -0.018, 0.016);
  parts.push(thumb);

  const merged = mergeCompatibleGeometries(parts);

  // Align hand -Y axis with forearm->wrist direction
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  merged.applyQuaternion(q);
  merged.translate(wrist.x + dir.x * 0.032, wrist.y + dir.y * 0.032, wrist.z + dir.z * 0.032);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds an anatomical bare foot or sandal-ready foot grounded at y = 0.00.
 */
export function buildAnatomicalFootGeometry(side: 1 | -1): THREE.BufferGeometry {
  const ankle = side === 1 ? CANONICAL_LANDMARKS.leftLegPoints[5] : CANONICAL_LANDMARKS.rightLegPoints[5];
  const parts: THREE.BufferGeometry[] = [];

  // Heel & midfoot
  const heel = new THREE.CapsuleGeometry(0.041, 0.085, 4, 8);
  heel.rotateX(Math.PI / 2);
  heel.scale(0.95, 0.68, 1.0);
  heel.translate(ankle.x, 0.034, 0.045);
  parts.push(heel);

  // Ankle bridge connecting smoothly up into calf/ankle at y=0.08
  const bridge = new THREE.CylinderGeometry(0.041, 0.046, 0.07, 8);
  bridge.translate(ankle.x, 0.065, ankle.z + 0.005);
  parts.push(bridge);

  const merged = mergeCompatibleGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Safely merges an array of BufferGeometries using BufferGeometryUtils.mergeGeometries,
 * normalizing index state and attributes (position, normal, uv) so merge never returns null.
 */
export function mergeCompatibleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const clean = g.index ? g.toNonIndexed() : g.clone();
    if (!clean.attributes.normal) clean.computeVertexNormals();
    if (!clean.attributes.uv) {
      const count = clean.attributes.position.count;
      clean.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Keep only position, normal, uv (and skinIndex/skinWeight if present across all)
    for (const key of Object.keys(clean.attributes)) {
      if (
        key !== 'position' &&
        key !== 'normal' &&
        key !== 'uv' &&
        key !== 'skinIndex' &&
        key !== 'skinWeight'
      ) {
        clean.deleteAttribute(key);
      }
    }
    return clean;
  });

  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(0.05, 0.05, 0.05);
  }
  merged.computeVertexNormals();
  return merged;
}

/**
 * Computes clean, anatomical 2-bone smooth skin weights on a BufferGeometry
 * using its semantic region tag so elbows, knees, shoulders, waist, and skirts
 * bend naturally without tearing or cross-limb artifacts.
 */
export function applyAnatomicalSkinWeights(
  geo: THREE.BufferGeometry,
  region: SkinRegionHint
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const v = new THREE.Vector3();
  const L = CANONICAL_LANDMARKS;

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    let b0 = 0;
    let b1 = 0;
    let w0 = 1;
    let w1 = 0;

    if (region === 'head') {
      if (v.y < 1.56) {
        const t = THREE.MathUtils.smoothstep(v.y, 1.50, 1.56);
        b0 = 4; // Head
        b1 = 3; // Neck
        w0 = t;
        w1 = 1 - t;
      } else {
        b0 = 4;
        w0 = 1;
      }
    } else if (region === 'torso_neck') {
      if (v.y >= 1.50) {
        const t = THREE.MathUtils.smoothstep(v.y, 1.52, 1.62);
        b0 = 4; // Head
        b1 = 3; // Neck
        w0 = t;
        w1 = 1 - t;
      } else if (v.y >= 1.44) {
        const t = THREE.MathUtils.smoothstep(v.y, 1.44, 1.50);
        b0 = 3; // Neck
        b1 = 2; // Chest
        w0 = t;
        w1 = 1 - t;
      } else if (v.y >= 1.24) {
        // Shoulder deltoid blend on outer upper chest
        if (Math.abs(v.x) > 0.145 && v.y > 1.33) {
          const shT = THREE.MathUtils.smoothstep(Math.abs(v.x), 0.145, 0.21) * 0.45;
          b0 = v.x >= 0 ? 5 : 8;
          b1 = 2;
          w0 = shT;
          w1 = 1 - shT;
        } else {
          const t = THREE.MathUtils.smoothstep(v.y, 1.20, 1.32);
          b0 = 2; // Chest
          b1 = 1; // Spine
          w0 = t;
          w1 = 1 - t;
        }
      } else if (v.y >= 1.02) {
        const t = THREE.MathUtils.smoothstep(v.y, 1.02, 1.18);
        b0 = 1; // Spine
        b1 = 0; // Hips
        w0 = t;
        w1 = 1 - t;
      } else {
        b0 = 0; // Hips
        w0 = 1;
      }
    } else if (region === 'arm_L' || region === 'arm_R') {
      const isLeft = region === 'arm_L';
      const shIdx = isLeft ? 5 : 8;
      const elIdx = isLeft ? 6 : 9;
      const haIdx = isLeft ? 7 : 10;
      const pts = isLeft ? L.leftArmPoints : L.rightArmPoints;
      const shPos = pts[1];
      const elPos = pts[3];
      const wrPos = pts[5];

      // Distance along shoulder->elbow->wrist
      const ax = Math.abs(v.x);
      if (ax < 0.175) {
        const t = THREE.MathUtils.smoothstep(ax, 0.135, 0.175);
        b0 = shIdx;
        b1 = 2; // Chest
        w0 = t;
        w1 = 1 - t;
      } else {
        const dElbow = v.y - elPos.y;
        if (dElbow >= 0.045) {
          b0 = shIdx;
          w0 = 1;
        } else if (dElbow >= -0.045) {
          const t = THREE.MathUtils.smoothstep(dElbow, -0.045, 0.045);
          b0 = shIdx;
          b1 = elIdx;
          w0 = t;
          w1 = 1 - t;
        } else if (v.y >= wrPos.y + 0.045) {
          b0 = elIdx;
          w0 = 1;
        } else {
          const t = THREE.MathUtils.smoothstep(v.y, wrPos.y - 0.02, wrPos.y + 0.045);
          b0 = elIdx;
          b1 = haIdx;
          w0 = t;
          w1 = 1 - t;
        }
      }
      void shPos;
    } else if (region === 'hand_L' || region === 'hand_R') {
      const isLeft = region === 'hand_L';
      b0 = isLeft ? 7 : 10;
      b1 = isLeft ? 6 : 9;
      const wristY = 0.87;
      const t = THREE.MathUtils.smoothstep(v.y, wristY, wristY - 0.03);
      w0 = 0.65 + 0.35 * t;
      w1 = 1 - w0;
    } else if (region === 'leg_L' || region === 'leg_R') {
      const isLeft = region === 'leg_L';
      const hipIdx = isLeft ? 11 : 14;
      const kneeIdx = isLeft ? 12 : 15;
      const footIdx = isLeft ? 13 : 16;

      if (v.y > 0.88) {
        const t = THREE.MathUtils.smoothstep(v.y, 0.88, 0.94);
        b0 = 0; // Hips
        b1 = hipIdx;
        w0 = t;
        w1 = 1 - t;
      } else if (v.y > L.kneeY + 0.055) {
        b0 = hipIdx;
        w0 = 1;
      } else if (v.y >= L.kneeY - 0.055) {
        const t = THREE.MathUtils.smoothstep(v.y, L.kneeY - 0.055, L.kneeY + 0.055);
        b0 = hipIdx;
        b1 = kneeIdx;
        w0 = t;
        w1 = 1 - t;
      } else if (v.y > L.ankleY + 0.045) {
        b0 = kneeIdx;
        w0 = 1;
      } else {
        const t = THREE.MathUtils.smoothstep(v.y, L.ankleY - 0.02, L.ankleY + 0.045);
        b0 = kneeIdx;
        b1 = footIdx;
        w0 = t;
        w1 = 1 - t;
      }
    } else if (region === 'foot_L' || region === 'foot_R') {
      b0 = region === 'foot_L' ? 13 : 16;
      w0 = 1;
    } else if (region === 'skirt') {
      // Smooth C1 blend across X and Y so lower robes track both hips & knees without center-seam tearing
      const leftBlend = THREE.MathUtils.smoothstep(v.x, -0.055, 0.055);
      const legFollow = THREE.MathUtils.smoothstep(v.y, 0.90, 0.28) * 0.92;
      const kneeShare =
        THREE.MathUtils.smoothstep(v.y, L.kneeY + 0.06, 0.28) *
        Math.abs(leftBlend * 2 - 1) *
        0.52;

      const leftWeight = legFollow * leftBlend;
      const rightWeight = legFollow * (1 - leftBlend);
      const hipsWeight = 1 - legFollow;

      const o = i * 4;
      if (v.x >= 0) {
        const lKneeW = leftWeight * kneeShare;
        const lHipW = leftWeight - lKneeW;
        skinIndices[o] = 0; // Hips
        skinIndices[o + 1] = 11; // LeftHip
        skinIndices[o + 2] = 14; // RightHip
        skinIndices[o + 3] = 12; // LeftKnee
        skinWeights[o] = hipsWeight;
        skinWeights[o + 1] = lHipW;
        skinWeights[o + 2] = rightWeight;
        skinWeights[o + 3] = lKneeW;
      } else {
        const rKneeW = rightWeight * kneeShare;
        const rHipW = rightWeight - rKneeW;
        skinIndices[o] = 0; // Hips
        skinIndices[o + 1] = 14; // RightHip
        skinIndices[o + 2] = 11; // LeftHip
        skinIndices[o + 3] = 15; // RightKnee
        skinWeights[o] = hipsWeight;
        skinWeights[o + 1] = rHipW;
        skinWeights[o + 2] = leftWeight;
        skinWeights[o + 3] = rKneeW;
      }
      continue;
    }

    const o = i * 4;
    skinIndices[o] = b0;
    skinIndices[o + 1] = b1;
    skinWeights[o] = w0;
    skinWeights[o + 1] = w1;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geo;
}

export function applySkirtSkinWeights(
  geo: THREE.BufferGeometry,
  bottomY = 0.28,
  topY = 0.90,
  maxFollow = 0.92
): THREE.BufferGeometry {
  applyAnatomicalSkinWeights(geo, 'torso_neck');
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const idxAttr = geo.attributes.skinIndex as THREE.Uint16BufferAttribute;
  const wAttr = geo.attributes.skinWeight as THREE.Float32BufferAttribute;
  const L = CANONICAL_LANDMARKS;

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= topY) continue;
    const x = pos.getX(i);

    const leftBlend = THREE.MathUtils.smoothstep(x, -0.055, 0.055);
    const legFollow = THREE.MathUtils.smoothstep(y, topY, bottomY) * maxFollow;
    const kneeShare =
      THREE.MathUtils.smoothstep(y, L.kneeY + 0.06, bottomY) *
      Math.abs(leftBlend * 2 - 1) *
      0.52;

    const leftWeight = legFollow * leftBlend;
    const rightWeight = legFollow * (1 - leftBlend);
    const hipsWeight = 1 - legFollow;

    if (x >= 0) {
      const lKneeW = leftWeight * kneeShare;
      const lHipW = leftWeight - lKneeW;
      idxAttr.setXYZW(i, 0, 11, 14, 12);
      wAttr.setXYZW(i, hipsWeight, lHipW, rightWeight, lKneeW);
    } else {
      const rKneeW = rightWeight * kneeShare;
      const rHipW = rightWeight - rKneeW;
      idxAttr.setXYZW(i, 0, 14, 11, 15);
      wAttr.setXYZW(i, hipsWeight, rHipW, leftWeight, rKneeW);
    }
  }
  idxAttr.needsUpdate = true;
  wAttr.needsUpdate = true;
  return geo;
}

/**
 * Generates the smooth bare-skin anatomical meshes (Torso+Neck, Arms, Hands, Legs, Feet)
 * with optional visibility flags for covered regions (e.g. skip bare leg skin inside long trousers
 * to eliminate z-fighting/clipping while keeping continuous skinned geometry).
 */
const skinPartsCache = new Map<string, THREE.BufferGeometry>();

export function buildAnatomicalSkinParts(opts: {
  gender: 'male' | 'female';
  includeBareLowerLegs: boolean;
  includeBareFeet: boolean;
  includeBareUpperArms: boolean;
}): THREE.BufferGeometry {
  const cacheKey = `${opts.gender}|${opts.includeBareLowerLegs ? 1 : 0}|${opts.includeBareFeet ? 1 : 0}|${opts.includeBareUpperArms ? 1 : 0}`;
  const cached = skinPartsCache.get(cacheKey);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Torso + Neck (LatheGeometry)
  const torso = buildAnatomicalTorsoAndNeckGeometry(opts.gender, !opts.includeBareUpperArms);
  applyAnatomicalSkinWeights(torso, 'torso_neck');
  parts.push(torso);

  // 2. Arms (CatmullRomCurve3 + variable-radius TubeGeometry)
  for (const side of [1, -1] as const) {
    const pts = side === 1 ? CANONICAL_LANDMARKS.leftArmPoints : CANONICAL_LANDMARKS.rightArmPoints;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    const armGeo = createAnatomicalTubeGeometry(curve, 16, 10, (t) => {
      // t=0 shoulder socket -> t=0.2 deltoid -> t=0.5 elbow -> t=0.72 forearm swell -> t=1.0 wrist
      let r = 0.048;
      if (t < 0.22) {
        r = THREE.MathUtils.lerp(0.062, 0.052, t / 0.22);
      } else if (t < 0.5) {
        const u = (t - 0.22) / 0.28;
        r = THREE.MathUtils.lerp(0.052, 0.041, u);
      } else if (t < 0.72) {
        const u = (t - 0.5) / 0.22;
        r = THREE.MathUtils.lerp(0.041, 0.044, Math.sin(u * Math.PI * 0.5));
      } else {
        const u = (t - 0.72) / 0.28;
        r = THREE.MathUtils.lerp(0.044, 0.029, u);
      }
      if (!opts.includeBareUpperArms && t < 0.42) {
        // Tuck covered upper-arm skin neatly inside garment sleeves so shoulders never clip through cloth
        const sleeveTuck = THREE.MathUtils.lerp(0.62, 0.92, THREE.MathUtils.smoothstep(t, 0.0, 0.42));
        r *= sleeveTuck;
      }
      return { rx: r * 1.04, rz: r * 0.94 };
    });
    applyAnatomicalSkinWeights(armGeo, side === 1 ? 'arm_L' : 'arm_R');
    parts.push(armGeo);

    // Hand
    const handGeo = buildAnatomicalHandGeometry(side);
    applyAnatomicalSkinWeights(handGeo, side === 1 ? 'hand_L' : 'hand_R');
    parts.push(handGeo);
  }

  // 3. Legs (CatmullRomCurve3 + variable-radius TubeGeometry)
  if (opts.includeBareLowerLegs) {
    for (const side of [1, -1] as const) {
      const pts = side === 1 ? CANONICAL_LANDMARKS.leftLegPoints : CANONICAL_LANDMARKS.rightLegPoints;
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
      const legGeo = createAnatomicalTubeGeometry(curve, 16, 10, (t) => {
        let r = 0.065;
        if (t < 0.48) {
          // Upper thigh -> knee
          const u = t / 0.48;
          r = THREE.MathUtils.lerp(0.084, 0.056, u);
        } else if (t < 0.74) {
          // Knee -> calf muscle swell
          const u = (t - 0.48) / 0.26;
          r = THREE.MathUtils.lerp(0.056, 0.061, Math.sin(u * Math.PI * 0.55));
        } else {
          // Calf -> ankle
          const u = (t - 0.74) / 0.26;
          r = THREE.MathUtils.lerp(0.061, 0.040, u);
        }
        return { rx: r * 0.96, rz: r * 1.05 };
      });
      applyAnatomicalSkinWeights(legGeo, side === 1 ? 'leg_L' : 'leg_R');
      parts.push(legGeo);
    }
  }

  // 4. Bare Feet if wearing sandals/barefoot
  if (opts.includeBareFeet) {
    for (const side of [1, -1] as const) {
      const footGeo = buildAnatomicalFootGeometry(side);
      applyAnatomicalSkinWeights(footGeo, side === 1 ? 'foot_L' : 'foot_R');
      parts.push(footGeo);
    }
  }

  const merged = mergeCompatibleGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingBox();
  merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.85);
  merged.userData.__sharedCached = true;
  skinPartsCache.set(cacheKey, merged);
  return merged;
}
