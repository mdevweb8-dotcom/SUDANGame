import * as THREE from 'three';

export type HumanoidClipName =
  | 'apose'
  | 'idle'
  | 'walk'
  | 'run'
  | 'turn'
  | 'sit'
  | 'sit_vehicle'
  | 'sit_passenger'
  | 'sit_moto'
  | 'stand'
  | 'talk'
  | 'jump'
  | 'crouch'
  | 'carry'
  | 'carry_walk'
  | 'carry_right_idle'
  | 'carry_right_walk'
  | 'interact'
  | 'knee_bend'
  | 'arm_raise'
  | 'body_twist'
  | 'head_look'
  | 'sleep_lie'
  | 'wake_up'
  | 'pray'
  | 'wudu_wash'
  | 'drink_tea'
  | 'broom_sweep';

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

function qTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  for (const [rx, ry, rz] of eulers) {
    _euler.set(rx, ry, rz, 'XYZ');
    _quat.setFromEuler(_euler);
    values.push(_quat.x, _quat.y, _quat.z, _quat.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function pTrack(
  boneName: string,
  times: number[],
  positions: [number, number, number][]
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

/** Smooth periodic cubic Hermite interpolation across circular control knots `[u, val]` */
function samplePeriodicCurve(u: number, knots: [number, number][]): number {
  const wrapped = ((u % 1) + 1) % 1;
  for (let i = 0; i < knots.length - 1; i++) {
    const [u0, v0] = knots[i];
    const [u1, v1] = knots[i + 1];
    if (wrapped >= u0 && wrapped <= u1) {
      const span = Math.max(1e-5, u1 - u0);
      const t = (wrapped - u0) / span;
      // Smoothstep C1 blend avoids robotic linear corners
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return knots[0][1];
}

// Idle rest arm adduction angle (lowers A-Pose ~20° arms to natural relaxed sides clear of hips/jalabiya)
const IDLE_ARM_Z_L = -0.28;
const IDLE_ARM_Z_R = 0.28;

let cachedClips: Record<HumanoidClipName, THREE.AnimationClip> | null = null;

/**
 * Biomechanical 8-phase gait curve sampled over u in [0, 1].
 * Phase u = 0.00 -> Left Heel Strike, Right Push-Off / Pre-Swing
 * Phase u = 0.125 -> Left Foot Flat (Loading Response)
 * Phase u = 0.25 -> Left Mid-Stance (Right Mid-Swing high knee clearance)
 * Phase u = 0.375 -> Left Terminal Stance (Heel Off)
 * Phase u = 0.50 -> Left Push-Off / Toe-Off, Right Heel Strike
 */
function buildWalkClip(): THREE.AnimationClip {
  const duration = 0.90;
  const STEPS = 16;
  const times: number[] = [];
  const hipsPos: [number, number, number][] = [];
  const hipsRot: [number, number, number][] = [];
  const spineRot: [number, number, number][] = [];
  const chestRot: [number, number, number][] = [];
  const neckRot: [number, number, number][] = [];
  const headRot: [number, number, number][] = [];
  const lShoulder: [number, number, number][] = [];
  const lElbow: [number, number, number][] = [];
  const rShoulder: [number, number, number][] = [];
  const rElbow: [number, number, number][] = [];
  const lHip: [number, number, number][] = [];
  const lKnee: [number, number, number][] = [];
  const lFoot: [number, number, number][] = [];
  const rHip: [number, number, number][] = [];
  const rKnee: [number, number, number][] = [];
  const rFoot: [number, number, number][] = [];

  // Leg sagittal curves for one complete stride cycle (u = 0 is Heel Strike)
  // Remember: Hip rx < 0 swings thigh forward (+Z); rx > 0 extends thigh backward (-Z).
  const hipKnots: [number, number][] = [
    [0.0, -0.45],   // Heel strike (front)
    [0.125, -0.22], // Foot flat
    [0.25, 0.02],   // Mid-stance passing vertical
    [0.375, 0.24],  // Terminal stance
    [0.48, 0.36],   // Toe-off max extension
    [0.625, 0.10],  // Initial swing forward pull
    [0.75, -0.18],  // Mid-swing
    [0.88, -0.43],  // Terminal swing reach
    [1.0, -0.45],   // Loop back to Heel Strike
  ];

  // Knee rx > 0 bends lower leg anatomically backward
  const kneeKnots: [number, number][] = [
    [0.0, 0.06],    // Heel strike: nearly straight
    [0.09, 0.19],   // Loading response cushion
    [0.25, 0.06],   // Mid-stance support
    [0.40, 0.12],   // Terminal stance before push
    [0.50, 0.44],   // Toe-off bend begins
    [0.66, 0.92],   // Mid-swing peak clearance (lifts foot well above ground)
    [0.82, 0.56],   // Extending forward
    [0.94, 0.10],   // Preparing for heel strike
    [1.0, 0.06],
  ];

  // Foot pitch rx: < 0 dorsiflexes toes UP, > 0 plantarflexes toes DOWN
  // During stance (0.08..0.38), foot stays flat against floor: foot_rx ~= -(hip_rx + knee_rx)
  const footKnots: [number, number][] = [
    [0.0, 0.16],    // Heel strike: toes lifted relative to horizon (-0.45 + 0.06 + 0.16 = -0.23 world pitch)
    [0.125, 0.03],  // Foot flat (-0.22 + 0.19 + 0.03 = 0.00 flat!)
    [0.25, -0.08],  // Mid-stance flat (0.02 + 0.06 - 0.08 = 0.00 flat!)
    [0.38, -0.18],  // Terminal stance heel lift, forefoot planted
    [0.50, 0.08],   // Push-off plantarflexion
    [0.66, -0.24],  // Swing dorsiflexion (keeps toes clear of road!)
    [0.84, -0.10],  // Swing preparation
    [1.0, 0.16],
  ];

  // Pelvis vertical trajectory: lowest at double support (0, 0.5), highest at mid-stance (0.25, 0.75)
  const pelvisYKnots: [number, number][] = [
    [0.0, 0.872],
    [0.125, 0.906],
    [0.25, 0.922],
    [0.375, 0.898],
    [0.5, 0.872],
    [0.625, 0.906],
    [0.75, 0.922],
    [0.875, 0.898],
    [1.0, 0.872],
  ];

  const lHand: [number, number, number][] = [];
  const rHand: [number, number, number][] = [];

  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS;
    const t = u * duration;
    const phaseL = u;
    const phaseR = (u + 0.5) % 1;
    times.push(t);

    const hipYaw = 0.06 * Math.cos(u * Math.PI * 2);
    const hipRoll = 0.032 * Math.sin(u * Math.PI * 2);
    const hipLatX = 0.015 * Math.sin(u * Math.PI * 2);
    const hipY = samplePeriodicCurve(u, pelvisYKnots);

    hipsPos.push([hipLatX, hipY, 0]);
    hipsRot.push([0.025, hipYaw, hipRoll]);

    // Counter-rotating torso & chest
    spineRot.push([0.045, -hipYaw * 0.72, -hipRoll * 0.65]);
    chestRot.push([0.03, -hipYaw * 0.78, -hipRoll * 0.45]);
    neckRot.push([-0.015, hipYaw * 0.35, 0]);
    headRot.push([-0.025, hipYaw * 0.42, 0]);

    // Legs (opposite 180 deg)
    const lh = samplePeriodicCurve(phaseL, hipKnots);
    const lk = samplePeriodicCurve(phaseL, kneeKnots);
    const lf = samplePeriodicCurve(phaseL, footKnots);
    lHip.push([lh, 0, 0]);
    lKnee.push([lk, 0, 0]);
    lFoot.push([lf, 0, 0]);

    const rh = samplePeriodicCurve(phaseR, hipKnots);
    const rk = samplePeriodicCurve(phaseR, kneeKnots);
    const rf = samplePeriodicCurve(phaseR, footKnots);
    rHip.push([rh, 0, 0]);
    rKnee.push([rk, 0, 0]);
    rFoot.push([rf, 0, 0]);

    // Natural counter-swinging arms with inward shoulder arc on forward swing & expressive elbow bend
    const armPhase = Math.cos(u * Math.PI * 2);
    const lFwd = Math.max(0, -armPhase);
    const rFwd = Math.max(0, armPhase);
    const lArmX = 0.44 * armPhase;
    const rArmX = -0.44 * armPhase;
    const lArmY = -0.08 * armPhase; // slight inward sweep as left arm swings forward
    const rArmY = -0.08 * armPhase;
    const lArmZ = IDLE_ARM_Z_L + 0.03 * lFwd;
    const rArmZ = IDLE_ARM_Z_R - 0.03 * rFwd;
    const lElbX = -0.18 - lFwd * 0.44 - Math.sin(u * Math.PI * 4) * 0.03;
    const rElbX = -0.18 - rFwd * 0.44 + Math.sin(u * Math.PI * 4) * 0.03;

    lShoulder.push([lArmX, lArmY, lArmZ]);
    lElbow.push([lElbX, 0, 0]);
    lHand.push([-0.04 * lFwd, 0, -0.06]);
    rShoulder.push([rArmX, rArmY, rArmZ]);
    rElbow.push([rElbX, 0, 0]);
    rHand.push([-0.04 * rFwd, 0, 0.06]);
  }

  return new THREE.AnimationClip('walk', duration, [
    pTrack('Hips', times, hipsPos),
    qTrack('Hips', times, hipsRot),
    qTrack('Spine', times, spineRot),
    qTrack('Chest', times, chestRot),
    qTrack('Neck', times, neckRot),
    qTrack('Head', times, headRot),
    qTrack('LeftShoulder', times, lShoulder),
    qTrack('LeftElbow', times, lElbow),
    qTrack('LeftHand', times, lHand),
    qTrack('RightShoulder', times, rShoulder),
    qTrack('RightElbow', times, rElbow),
    qTrack('RightHand', times, rHand),
    qTrack('LeftHip', times, lHip),
    qTrack('LeftKnee', times, lKnee),
    qTrack('LeftFoot', times, lFoot),
    qTrack('RightHip', times, rHip),
    qTrack('RightKnee', times, rKnee),
    qTrack('RightFoot', times, rFoot),
  ]);
}

/**
 * Energetic athletic running cycle with true flight phase, forward lean,
 * high knee drive, opposite pumping elbows, and real foot push-off/clearance tracks.
 */
function buildRunClip(): THREE.AnimationClip {
  const duration = 0.62;
  const STEPS = 16;
  const times: number[] = [];
  const hipsPos: [number, number, number][] = [];
  const hipsRot: [number, number, number][] = [];
  const spineRot: [number, number, number][] = [];
  const chestRot: [number, number, number][] = [];
  const neckRot: [number, number, number][] = [];
  const headRot: [number, number, number][] = [];
  const lShoulder: [number, number, number][] = [];
  const lElbow: [number, number, number][] = [];
  const rShoulder: [number, number, number][] = [];
  const rElbow: [number, number, number][] = [];
  const lHip: [number, number, number][] = [];
  const lKnee: [number, number, number][] = [];
  const lFoot: [number, number, number][] = [];
  const rHip: [number, number, number][] = [];
  const rKnee: [number, number, number][] = [];
  const rFoot: [number, number, number][] = [];

  const hipKnots: [number, number][] = [
    [0.0, -0.78],   // Front foot strike / drive catch
    [0.14, -0.28],  // Mid-stance absorption
    [0.32, 0.44],   // Explosive push-off
    [0.44, 0.64],   // Trailing extension in flight
    [0.625, 0.08],  // Swing recovery
    [0.78, -0.68],  // High forward knee drive
    [0.90, -0.84],  // Max reach
    [1.0, -0.78],
  ];

  const kneeKnots: [number, number][] = [
    [0.0, 0.24],    // Landing shock absorption
    [0.14, 0.42],   // Mid-stance compression
    [0.32, 0.18],   // Push-off extension
    [0.48, 0.68],   // Heel tuck starts
    [0.68, 1.24],   // High heel-to-glute swing tuck
    [0.86, 0.72],   // Unfolding leg forward
    [1.0, 0.24],
  ];

  const footKnots: [number, number][] = [
    [0.0, 0.10],
    [0.14, -0.14],  // Mid-stance flat/ankle load
    [0.34, 0.30],   // Strong toe-off push
    [0.66, -0.26],  // Swing dorsiflexion
    [0.88, -0.06],
    [1.0, 0.10],
  ];

  const pelvisYKnots: [number, number][] = [
    [0.0, 0.875],
    [0.14, 0.848],  // Lowest compression at mid-stance
    [0.36, 0.935],  // Highest aerial float apex
    [0.5, 0.875],
    [0.64, 0.848],
    [0.86, 0.935],
    [1.0, 0.875],
  ];

  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS;
    const t = u * duration;
    const phaseL = u;
    const phaseR = (u + 0.5) % 1;
    times.push(t);

    const hipYaw = 0.095 * Math.cos(u * Math.PI * 2);
    const hipRoll = 0.045 * Math.sin(u * Math.PI * 2);
    hipsPos.push([0.012 * Math.sin(u * Math.PI * 2), samplePeriodicCurve(u, pelvisYKnots), 0]);
    hipsRot.push([0.08, hipYaw, hipRoll]);

    spineRot.push([0.14, -hipYaw * 0.85, -hipRoll * 0.7]);
    chestRot.push([0.10, -hipYaw * 0.9, -hipRoll * 0.5]);
    neckRot.push([-0.035, hipYaw * 0.35, 0]);
    headRot.push([-0.055, hipYaw * 0.45, 0]);

    lHip.push([samplePeriodicCurve(phaseL, hipKnots), 0, 0]);
    lKnee.push([samplePeriodicCurve(phaseL, kneeKnots), 0, 0]);
    lFoot.push([samplePeriodicCurve(phaseL, footKnots), 0, 0]);

    rHip.push([samplePeriodicCurve(phaseR, hipKnots), 0, 0]);
    rKnee.push([samplePeriodicCurve(phaseR, kneeKnots), 0, 0]);
    rFoot.push([samplePeriodicCurve(phaseR, footKnots), 0, 0]);

    const armPhase = Math.cos(u * Math.PI * 2);
    const lFwd = Math.max(0, -armPhase);
    const rFwd = Math.max(0, armPhase);
    const lArmX = 0.78 * armPhase - 0.08;
    const rArmX = -0.78 * armPhase - 0.08;
    const lArmY = -0.14 * armPhase;
    const rArmY = -0.14 * armPhase;
    const lElbX = -0.96 - lFwd * 0.42;
    const rElbX = -0.96 - rFwd * 0.42;

    lShoulder.push([lArmX, lArmY, IDLE_ARM_Z_L + 0.04]);
    lElbow.push([lElbX, 0, 0]);
    rShoulder.push([rArmX, rArmY, IDLE_ARM_Z_R - 0.04]);
    rElbow.push([rElbX, 0, 0]);
  }

  return new THREE.AnimationClip('run', duration, [
    pTrack('Hips', times, hipsPos),
    qTrack('Hips', times, hipsRot),
    qTrack('Spine', times, spineRot),
    qTrack('Chest', times, chestRot),
    qTrack('Neck', times, neckRot),
    qTrack('Head', times, headRot),
    qTrack('LeftShoulder', times, lShoulder),
    qTrack('LeftElbow', times, lElbow),
    qTrack('RightShoulder', times, rShoulder),
    qTrack('RightElbow', times, rElbow),
    qTrack('LeftHip', times, lHip),
    qTrack('LeftKnee', times, lKnee),
    qTrack('LeftFoot', times, lFoot),
    qTrack('RightHip', times, rHip),
    qTrack('RightKnee', times, rKnee),
    qTrack('RightFoot', times, rFoot),
  ]);
}

function buildCarryWalkClip(mode: 'two_hand' | 'right_hand'): THREE.AnimationClip {
  const duration = 0.94;
  const STEPS = 16;
  const times: number[] = [];
  const hipsPos: [number, number, number][] = [];
  const hipsRot: [number, number, number][] = [];
  const spineRot: [number, number, number][] = [];
  const chestRot: [number, number, number][] = [];
  const neckRot: [number, number, number][] = [];
  const headRot: [number, number, number][] = [];
  const lShoulder: [number, number, number][] = [];
  const lElbow: [number, number, number][] = [];
  const lHand: [number, number, number][] = [];
  const rShoulder: [number, number, number][] = [];
  const rElbow: [number, number, number][] = [];
  const rHand: [number, number, number][] = [];
  const lHip: [number, number, number][] = [];
  const lKnee: [number, number, number][] = [];
  const lFoot: [number, number, number][] = [];
  const rHip: [number, number, number][] = [];
  const rKnee: [number, number, number][] = [];
  const rFoot: [number, number, number][] = [];

  const hipKnots: [number, number][] = [
    [0.0, -0.40],
    [0.125, -0.20],
    [0.25, 0.02],
    [0.375, 0.22],
    [0.48, 0.32],
    [0.625, 0.09],
    [0.75, -0.16],
    [0.88, -0.38],
    [1.0, -0.40],
  ];
  const kneeKnots: [number, number][] = [
    [0.0, 0.07],
    [0.09, 0.19],
    [0.25, 0.07],
    [0.40, 0.12],
    [0.50, 0.42],
    [0.66, 0.84],
    [0.82, 0.52],
    [0.94, 0.10],
    [1.0, 0.07],
  ];
  const footKnots: [number, number][] = [
    [0.0, 0.14],
    [0.125, 0.03],
    [0.25, -0.08],
    [0.38, -0.16],
    [0.50, 0.08],
    [0.66, -0.22],
    [0.84, -0.09],
    [1.0, 0.14],
  ];
  const pelvisYKnots: [number, number][] = [
    [0.0, 0.875],
    [0.125, 0.904],
    [0.25, 0.918],
    [0.375, 0.896],
    [0.5, 0.875],
    [0.625, 0.904],
    [0.75, 0.918],
    [0.875, 0.896],
    [1.0, 0.875],
  ];

  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS;
    const t = u * duration;
    const phaseL = u;
    const phaseR = (u + 0.5) % 1;
    times.push(t);

    const hipYaw = 0.042 * Math.cos(u * Math.PI * 2);
    const hipRoll = 0.024 * Math.sin(u * Math.PI * 2);
    const strideBob = Math.sin(u * Math.PI * 4) * 0.025;

    hipsPos.push([0.012 * Math.sin(u * Math.PI * 2), samplePeriodicCurve(u, pelvisYKnots), 0]);
    hipsRot.push([0.02, hipYaw, hipRoll]);

    if (mode === 'two_hand') {
      spineRot.push([-0.03, -hipYaw * 0.55, -hipRoll * 0.55]);
      chestRot.push([0.015, -hipYaw * 0.5, -hipRoll * 0.4]);
    } else {
      spineRot.push([0.035, -hipYaw * 0.65, -hipRoll * 0.55]);
      chestRot.push([0.025, -hipYaw * 0.68, -hipRoll * 0.4]);
    }
    neckRot.push([-0.01, hipYaw * 0.3, 0]);
    headRot.push([0.01, hipYaw * 0.35, 0]);

    lHip.push([samplePeriodicCurve(phaseL, hipKnots), 0, 0]);
    lKnee.push([samplePeriodicCurve(phaseL, kneeKnots), 0, 0]);
    lFoot.push([samplePeriodicCurve(phaseL, footKnots), 0, 0]);

    rHip.push([samplePeriodicCurve(phaseR, hipKnots), 0, 0]);
    rKnee.push([samplePeriodicCurve(phaseR, kneeKnots), 0, 0]);
    rFoot.push([samplePeriodicCurve(phaseR, footKnots), 0, 0]);

    if (mode === 'two_hand') {
      // Both arms firmly cradle the chest crate with subtle natural step cushioning
      lShoulder.push([-0.68 + strideBob, 0.14, -0.26]);
      lElbow.push([-1.02 - strideBob * 0.7, 0, 0]);
      lHand.push([0, 0.15, -0.08]);
      rShoulder.push([-0.68 + strideBob, -0.14, 0.26]);
      rElbow.push([-1.02 - strideBob * 0.7, 0, 0]);
      rHand.push([0, -0.15, 0.08]);
    } else {
      // Left arm swings naturally while Right arm stabilizes held kitchen/shop item
      const armPhase = Math.cos(u * Math.PI * 2);
      const lFwd = Math.max(0, -armPhase);
      lShoulder.push([0.36 * armPhase, -0.06 * armPhase, IDLE_ARM_Z_L + 0.02 * lFwd]);
      lElbow.push([-0.18 - lFwd * 0.38, 0, 0]);
      lHand.push([-0.03 * lFwd, 0, -0.05]);

      rShoulder.push([-0.50 + strideBob * 0.9, -0.08, IDLE_ARM_Z_R]);
      rElbow.push([-1.02 - strideBob * 0.6, 0, 0]);
      rHand.push([0, 0, 0.02]);
    }
  }

  return new THREE.AnimationClip(mode === 'two_hand' ? 'carry_walk' : 'carry_right_walk', duration, [
    pTrack('Hips', times, hipsPos),
    qTrack('Hips', times, hipsRot),
    qTrack('Spine', times, spineRot),
    qTrack('Chest', times, chestRot),
    qTrack('Neck', times, neckRot),
    qTrack('Head', times, headRot),
    qTrack('LeftShoulder', times, lShoulder),
    qTrack('LeftElbow', times, lElbow),
    qTrack('LeftHand', times, lHand),
    qTrack('RightShoulder', times, rShoulder),
    qTrack('RightElbow', times, rElbow),
    qTrack('RightHand', times, rHand),
    qTrack('LeftHip', times, lHip),
    qTrack('LeftKnee', times, lKnee),
    qTrack('LeftFoot', times, lFoot),
    qTrack('RightHip', times, rHip),
    qTrack('RightKnee', times, rKnee),
    qTrack('RightFoot', times, rFoot),
  ]);
}

/**
 * Creates and caches real THREE.AnimationClip keyframes for all humanoid locomotion,
 * posture, vehicle seating, gesture, and quality-inspection test states.
 *
 * Right-hand rule on canonical rig (+Y Up, +Z Front, +X Left):
 * - X rotation < 0 swings limb forward (+Z); > 0 swings limb backward (-Z)
 * - LeftShoulder Z < 0 lowers arm toward body; RightShoulder Z > 0 lowers arm toward body
 * - Knee X > 0 bends lower leg anatomically backward; Elbow X < 0 bends forearm forward
 */
export function getProceduralHumanoidClips(): Record<HumanoidClipName, THREE.AnimationClip> {
  if (cachedClips) return cachedClips;

  // 1. True A-Pose (Identity bind pose)
  const apose = new THREE.AnimationClip('apose', 1.0, [
    pTrack('Hips', [0, 1], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Chest', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftElbow', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightShoulder', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightElbow', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftHip', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftFoot', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightFoot', [0, 1], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 2. Idle: calm, grounded breathing on chest/spine + gently curved relaxed elbows
  const idle = new THREE.AnimationClip('idle', 3.2, [
    pTrack('Hips', [0, 1.6, 3.2], [[0, 0.92, 0], [0, 0.924, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 1.6, 3.2], [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.6, 3.2], [[0.012, 0, 0], [-0.01, 0, 0], [0.012, 0, 0]]),
    qTrack('Chest', [0, 1.6, 3.2], [[0.015, 0, 0], [-0.015, 0, 0], [0.015, 0, 0]]),
    qTrack('Neck', [0, 1.6, 3.2], [[0, 0, 0], [0.008, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 1.6, 3.2], [[0, 0, 0], [-0.01, 0.02, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 1.6, 3.2], [
      [-0.02, 0.03, IDLE_ARM_Z_L],
      [0.01, 0.01, IDLE_ARM_Z_L - 0.018],
      [-0.02, 0.03, IDLE_ARM_Z_L],
    ]),
    qTrack('LeftElbow', [0, 1.6, 3.2], [[-0.20, 0, 0], [-0.24, 0, 0], [-0.20, 0, 0]]),
    qTrack('LeftHand', [0, 3.2], [[0, 0, -0.05], [0, 0, -0.05]]),
    qTrack('RightShoulder', [0, 1.6, 3.2], [
      [-0.02, -0.03, IDLE_ARM_Z_R],
      [0.01, -0.01, IDLE_ARM_Z_R + 0.018],
      [-0.02, -0.03, IDLE_ARM_Z_R],
    ]),
    qTrack('RightElbow', [0, 1.6, 3.2], [[-0.20, 0, 0], [-0.24, 0, 0], [-0.20, 0, 0]]),
    qTrack('RightHand', [0, 3.2], [[0, 0, 0.05], [0, 0, 0.05]]),
    qTrack('LeftHip', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 3.2], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftFoot', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 3.2], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('RightFoot', [0, 3.2], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 3 & 4. Full biomechanical alternating walk, run, and carry-walk cycles
  const walk = buildWalkClip();
  const run = buildRunClip();
  const carry_walk = buildCarryWalkClip('two_hand');
  const carry_right_walk = buildCarryWalkClip('right_hand');

  // 5. Turning: subtle weight-shift pivot + natural arm counter-balance
  const turn = new THREE.AnimationClip('turn', 0.72, [
    pTrack('Hips', [0, 0.36, 0.72], [[0, 0.916, 0], [0, 0.922, 0], [0, 0.916, 0]]),
    qTrack('Hips', [0, 0.36, 0.72], [[0, 0, 0], [0, 0.04, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.36, 0.72], [[0.02, 0.08, 0], [0.02, -0.08, 0], [0.02, 0.08, 0]]),
    qTrack('Chest', [0, 0.36, 0.72], [[0.01, 0.06, 0], [0.01, -0.06, 0], [0.01, 0.06, 0]]),
    qTrack('Head', [0, 0.36, 0.72], [[0, 0.12, 0], [0, -0.12, 0], [0, 0.12, 0]]),
    qTrack('LeftShoulder', [0, 0.36, 0.72], [[0.08, 0.03, IDLE_ARM_Z_L], [-0.08, 0.03, IDLE_ARM_Z_L], [0.08, 0.03, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 0.72], [[-0.24, 0, 0], [-0.24, 0, 0]]),
    qTrack('RightShoulder', [0, 0.36, 0.72], [[-0.08, -0.03, IDLE_ARM_Z_R], [0.08, -0.03, IDLE_ARM_Z_R], [-0.08, -0.03, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 0.72], [[-0.24, 0, 0], [-0.24, 0, 0]]),
    qTrack('LeftHip', [0, 0.18, 0.36, 0.54, 0.72], [[-0.08, 0, 0], [0.04, 0, 0], [0.08, 0, 0], [-0.04, 0, 0], [-0.08, 0, 0]]),
    qTrack('LeftKnee', [0, 0.18, 0.36, 0.54, 0.72], [[0.14, 0, 0], [0.08, 0, 0], [0.06, 0, 0], [0.22, 0, 0], [0.14, 0, 0]]),
    qTrack('LeftFoot', [0, 0.72], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 0.18, 0.36, 0.54, 0.72], [[0.08, 0, 0], [-0.04, 0, 0], [-0.08, 0, 0], [0.04, 0, 0], [0.08, 0, 0]]),
    qTrack('RightKnee', [0, 0.18, 0.36, 0.54, 0.72], [[0.06, 0, 0], [0.22, 0, 0], [0.14, 0, 0], [0.08, 0, 0], [0.06, 0, 0]]),
    qTrack('RightFoot', [0, 0.72], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 6a. Bench / Furniture Sitting
  const sit = new THREE.AnimationClip('sit', 2.0, [
    pTrack('Hips', [0, 2], [[0, 0.54, -0.06], [0, 0.54, -0.06]]),
    qTrack('Hips', [0, 2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1, 2], [[-0.04, 0, 0], [-0.02, 0, 0], [-0.04, 0, 0]]),
    qTrack('Chest', [0, 1, 2], [[0.02, 0, 0], [0.04, 0, 0], [0.02, 0, 0]]),
    qTrack('Head', [0, 2], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftShoulder', [0, 2], [[-0.25, 0, IDLE_ARM_Z_L], [-0.25, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 2], [[-0.65, 0, 0], [-0.65, 0, 0]]),
    qTrack('RightShoulder', [0, 2], [[-0.25, 0, IDLE_ARM_Z_R], [-0.25, 0, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 2], [[-0.65, 0, 0], [-0.65, 0, 0]]),
    qTrack('LeftHip', [0, 2], [[-1.38, 0.08, 0], [-1.38, 0.08, 0]]),
    qTrack('LeftKnee', [0, 2], [[1.32, 0, 0], [1.32, 0, 0]]),
    qTrack('LeftFoot', [0, 2], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('RightHip', [0, 2], [[-1.38, -0.08, 0], [-1.38, -0.08, 0]]),
    qTrack('RightKnee', [0, 2], [[1.32, 0, 0], [1.32, 0, 0]]),
    qTrack('RightFoot', [0, 2], [[0.06, 0, 0], [0.06, 0, 0]]),
  ]);

  // 6b. Enclosed Vehicle Driver Sitting: compact posture inside cabin + hands holding steering wheel, feet on pedals
  const sit_vehicle = new THREE.AnimationClip('sit_vehicle', 2.0, [
    pTrack('Hips', [0, 2], [[0, 0.40, -0.04], [0, 0.40, -0.04]]),
    qTrack('Hips', [0, 2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1, 2], [[-0.08, 0, 0], [-0.065, 0, 0], [-0.08, 0, 0]]),
    qTrack('Chest', [0, 1, 2], [[-0.05, 0, 0], [-0.04, 0, 0], [-0.05, 0, 0]]),
    qTrack('Neck', [0, 2], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('Head', [0, 2], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('LeftShoulder', [0, 2], [[-0.86, -0.14, IDLE_ARM_Z_L + 0.06], [-0.86, -0.14, IDLE_ARM_Z_L + 0.06]]),
    qTrack('LeftElbow', [0, 2], [[-0.56, 0, 0], [-0.56, 0, 0]]),
    qTrack('RightShoulder', [0, 2], [[-0.86, 0.14, IDLE_ARM_Z_R - 0.06], [-0.86, 0.14, IDLE_ARM_Z_R - 0.06]]),
    qTrack('RightElbow', [0, 2], [[-0.56, 0, 0], [-0.56, 0, 0]]),
    qTrack('LeftHip', [0, 2], [[-1.46, 0.06, 0], [-1.46, 0.06, 0]]),
    qTrack('LeftKnee', [0, 2], [[1.08, 0, 0], [1.08, 0, 0]]),
    qTrack('LeftFoot', [0, 2], [[0.28, 0, 0], [0.28, 0, 0]]),
    qTrack('RightHip', [0, 2], [[-1.46, -0.06, 0], [-1.46, -0.06, 0]]),
    qTrack('RightKnee', [0, 2], [[1.08, 0, 0], [1.08, 0, 0]]),
    qTrack('RightFoot', [0, 2], [[0.28, 0, 0], [0.28, 0, 0]]),
  ]);

  // 6c. Enclosed Vehicle Passenger Sitting: relaxed posture inside seat cushion, hands resting on lap
  const sit_passenger = new THREE.AnimationClip('sit_passenger', 2.4, [
    pTrack('Hips', [0, 2.4], [[0, 0.40, -0.04], [0, 0.40, -0.04]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.2, 2.4], [[-0.09, 0, 0], [-0.075, 0, 0], [-0.09, 0, 0]]),
    qTrack('Chest', [0, 1.2, 2.4], [[-0.04, 0, 0], [-0.025, 0, 0], [-0.04, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('Head', [0, 1.2, 2.4], [[0.06, 0.04, 0], [0.05, -0.04, 0], [0.06, 0.04, 0]]),
    qTrack('LeftShoulder', [0, 2.4], [[-0.36, -0.1, IDLE_ARM_Z_L], [-0.36, -0.1, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 2.4], [[-0.84, 0, 0], [-0.84, 0, 0]]),
    qTrack('RightShoulder', [0, 2.4], [[-0.36, 0.1, IDLE_ARM_Z_R], [-0.36, 0.1, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 2.4], [[-0.84, 0, 0], [-0.84, 0, 0]]),
    qTrack('LeftHip', [0, 2.4], [[-1.46, 0.06, 0], [-1.46, 0.06, 0]]),
    qTrack('LeftKnee', [0, 2.4], [[1.10, 0, 0], [1.10, 0, 0]]),
    qTrack('LeftFoot', [0, 2.4], [[0.26, 0, 0], [0.26, 0, 0]]),
    qTrack('RightHip', [0, 2.4], [[-1.46, -0.06, 0], [-1.46, -0.06, 0]]),
    qTrack('RightKnee', [0, 2.4], [[1.10, 0, 0], [1.10, 0, 0]]),
    qTrack('RightFoot', [0, 2.4], [[0.26, 0, 0], [0.26, 0, 0]]),
  ]);

  // 6d. Motorcycle / Bicycle Straddle Riding
  const sit_moto = new THREE.AnimationClip('sit_moto', 1.8, [
    pTrack('Hips', [0, 1.8], [[0, 0.45, -0.02], [0, 0.45, -0.02]]),
    qTrack('Hips', [0, 1.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.8], [[0.18, 0, 0], [0.18, 0, 0]]),
    qTrack('Chest', [0, 1.8], [[0.10, 0, 0], [0.10, 0, 0]]),
    qTrack('Neck', [0, 1.8], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    qTrack('Head', [0, 1.8], [[-0.14, 0, 0], [-0.14, 0, 0]]),
    qTrack('LeftShoulder', [0, 1.8], [[-0.96, -0.18, IDLE_ARM_Z_L + 0.08], [-0.96, -0.18, IDLE_ARM_Z_L + 0.08]]),
    qTrack('LeftElbow', [0, 1.8], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    qTrack('RightShoulder', [0, 1.8], [[-0.96, 0.18, IDLE_ARM_Z_R - 0.08], [-0.96, 0.18, IDLE_ARM_Z_R - 0.08]]),
    qTrack('RightElbow', [0, 1.8], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    qTrack('LeftHip', [0, 1.8], [[-1.08, 0.24, 0.14], [-1.08, 0.24, 0.14]]),
    qTrack('LeftKnee', [0, 1.8], [[1.32, 0, 0], [1.32, 0, 0]]),
    qTrack('LeftFoot', [0, 1.8], [[0.18, 0, 0], [0.18, 0, 0]]),
    qTrack('RightHip', [0, 1.8], [[-1.08, -0.24, -0.14], [-1.08, -0.24, -0.14]]),
    qTrack('RightKnee', [0, 1.8], [[1.32, 0, 0], [1.32, 0, 0]]),
    qTrack('RightFoot', [0, 1.8], [[0.18, 0, 0], [0.18, 0, 0]]),
  ]);

  // 7. Standing (transition rise)
  const stand = new THREE.AnimationClip('stand', 0.5, [
    pTrack('Hips', [0, 0.5], [[0, 0.78, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 0.5], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.5], [[0.14, 0, 0], [0, 0, 0]]),
    qTrack('Chest', [0, 0.5], [[0.04, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 0.5], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 0.5], [[0.05, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.5], [[0, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('RightShoulder', [0, 0.5], [[0, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
    qTrack('LeftHip', [0, 0.5], [[-0.4, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 0.5], [[0.5, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 0.5], [[-0.4, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 0.5], [[0.5, 0, 0], [0, 0, 0]]),
  ]);

  // 8. Talking / Gestures: calm stance with conversational right-arm gesture + head nod
  const tT = [0, 0.55, 1.1, 1.65, 2.2];
  const talk = new THREE.AnimationClip('talk', 2.2, [
    pTrack('Hips', [0, 2.2], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.1, 2.2], [[0.02, 0.03, 0], [0.04, -0.03, 0], [0.02, 0.03, 0]]),
    qTrack('Chest', [0, 2.2], [[0.01, 0, 0], [0.01, 0, 0]]),
    qTrack('Neck', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', tT, [
      [0.02, 0.06, 0],
      [-0.04, -0.04, 0],
      [0.05, 0.04, 0],
      [-0.03, -0.06, 0],
      [0.02, 0.06, 0],
    ]),
    qTrack('LeftShoulder', [0, 2.2], [[0.03, 0, IDLE_ARM_Z_L], [0.03, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 2.2], [[-0.18, 0, 0], [-0.18, 0, 0]]),
    qTrack('RightShoulder', tT, [
      [-0.38, 0, IDLE_ARM_Z_R],
      [-0.62, 0.08, IDLE_ARM_Z_R + 0.08],
      [-0.42, 0, IDLE_ARM_Z_R],
      [-0.58, -0.05, IDLE_ARM_Z_R + 0.05],
      [-0.38, 0, IDLE_ARM_Z_R],
    ]),
    qTrack('RightElbow', tT, [
      [-0.78, 0, 0],
      [-1.08, 0, 0],
      [-0.72, 0, 0],
      [-0.95, 0, 0],
      [-0.78, 0, 0],
    ]),
  ]);

  // 9. Jumping
  const jump = new THREE.AnimationClip('jump', 1.0, [
    pTrack('Hips', [0, 1], [[0, 0.94, 0], [0, 0.94, 0]]),
    qTrack('Hips', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1], [[-0.04, 0, 0], [-0.04, 0, 0]]),
    qTrack('Chest', [0, 1], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('Neck', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 1], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftShoulder', [0, 1], [[-0.55, 0, -0.15], [-0.55, 0, -0.15]]),
    qTrack('LeftElbow', [0, 1], [[-0.65, 0, 0], [-0.65, 0, 0]]),
    qTrack('RightShoulder', [0, 1], [[-0.55, 0, 0.15], [-0.55, 0, 0.15]]),
    qTrack('RightElbow', [0, 1], [[-0.65, 0, 0], [-0.65, 0, 0]]),
    qTrack('LeftHip', [0, 1], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    qTrack('LeftKnee', [0, 1], [[0.72, 0, 0], [0.72, 0, 0]]),
    qTrack('LeftFoot', [0, 1], [[0.15, 0, 0], [0.15, 0, 0]]),
    qTrack('RightHip', [0, 1], [[0.18, 0, 0], [0.18, 0, 0]]),
    qTrack('RightKnee', [0, 1], [[0.28, 0, 0], [0.28, 0, 0]]),
    qTrack('RightFoot', [0, 1], [[0.10, 0, 0], [0.10, 0, 0]]),
  ]);

  // 10. Crouching (with subtle leg alternation while crouch-walking handled smoothly via clip)
  const crouch = new THREE.AnimationClip('crouch', 1.0, [
    pTrack('Hips', [0, 1], [[0, 0.65, 0], [0, 0.65, 0]]),
    qTrack('Hips', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1], [[0.22, 0, 0], [0.22, 0, 0]]),
    qTrack('Chest', [0, 1], [[0.04, 0, 0], [0.04, 0, 0]]),
    qTrack('Neck', [0, 1], [[-0.08, 0, 0], [-0.08, 0, 0]]),
    qTrack('Head', [0, 1], [[-0.10, 0, 0], [-0.10, 0, 0]]),
    qTrack('LeftShoulder', [0, 1], [[-0.18, 0, IDLE_ARM_Z_L], [-0.18, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 1], [[-0.48, 0, 0], [-0.48, 0, 0]]),
    qTrack('RightShoulder', [0, 1], [[-0.18, 0, IDLE_ARM_Z_R], [-0.18, 0, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 1], [[-0.48, 0, 0], [-0.48, 0, 0]]),
    qTrack('LeftHip', [0, 1], [[-0.78, 0, 0], [-0.78, 0, 0]]),
    qTrack('LeftKnee', [0, 1], [[1.12, 0, 0], [1.12, 0, 0]]),
    qTrack('LeftFoot', [0, 1], [[-0.34, 0, 0], [-0.34, 0, 0]]),
    qTrack('RightHip', [0, 1], [[-0.78, 0, 0], [-0.78, 0, 0]]),
    qTrack('RightKnee', [0, 1], [[1.12, 0, 0], [1.12, 0, 0]]),
    qTrack('RightFoot', [0, 1], [[-0.34, 0, 0], [-0.34, 0, 0]]),
  ]);

  // 11a. Carrying Objects (Two-Hand Chest Crate Idle)
  const carry = new THREE.AnimationClip('carry', 2.4, [
    pTrack('Hips', [0, 1.2, 2.4], [[0, 0.91, 0], [0, 0.914, 0], [0, 0.91, 0]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.2, 2.4], [[-0.04, 0, 0], [-0.025, 0, 0], [-0.04, 0, 0]]),
    qTrack('Chest', [0, 2.4], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 2.4], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftShoulder', [0, 2.4], [[-0.68, 0.14, -0.26], [-0.68, 0.14, -0.26]]),
    qTrack('LeftElbow', [0, 2.4], [[-1.02, 0, 0], [-1.02, 0, 0]]),
    qTrack('LeftHand', [0, 2.4], [[0, 0.15, -0.08], [0, 0.15, -0.08]]),
    qTrack('RightShoulder', [0, 2.4], [[-0.68, -0.14, 0.26], [-0.68, -0.14, 0.26]]),
    qTrack('RightElbow', [0, 2.4], [[-1.02, 0, 0], [-1.02, 0, 0]]),
    qTrack('RightHand', [0, 2.4], [[0, -0.15, 0.08], [0, -0.15, 0.08]]),
    qTrack('LeftHip', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 2.4], [[0.04, 0, 0], [0.04, 0, 0]]),
    qTrack('LeftFoot', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 2.4], [[0.04, 0, 0], [0.04, 0, 0]]),
    qTrack('RightFoot', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 11b. Carrying Single Right-Hand Item Idle (milk, bread, tea cup, broom, shop item, trash bag)
  const carry_right_idle = new THREE.AnimationClip('carry_right_idle', 2.8, [
    pTrack('Hips', [0, 1.4, 2.8], [[0, 0.92, 0], [0, 0.924, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 1.4, 2.8], [[0.01, 0, 0], [-0.01, 0, 0], [0.01, 0, 0]]),
    qTrack('Chest', [0, 1.4, 2.8], [[0.015, 0, 0], [-0.01, 0, 0], [0.015, 0, 0]]),
    qTrack('Neck', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 2.8], [[0.01, 0, 0], [0.01, 0, 0]]),
    qTrack('LeftShoulder', [0, 1.4, 2.8], [
      [-0.02, 0.03, IDLE_ARM_Z_L],
      [0.01, 0.01, IDLE_ARM_Z_L - 0.015],
      [-0.02, 0.03, IDLE_ARM_Z_L],
    ]),
    qTrack('LeftElbow', [0, 2.8], [[-0.20, 0, 0], [-0.20, 0, 0]]),
    qTrack('LeftHand', [0, 2.8], [[0, 0, -0.05], [0, 0, -0.05]]),
    qTrack('RightShoulder', [0, 1.4, 2.8], [
      [-0.52, -0.08, IDLE_ARM_Z_R],
      [-0.49, -0.08, IDLE_ARM_Z_R],
      [-0.52, -0.08, IDLE_ARM_Z_R],
    ]),
    qTrack('RightElbow', [0, 1.4, 2.8], [[-1.05, 0, 0], [-1.02, 0, 0], [-1.05, 0, 0]]),
    qTrack('RightHand', [0, 2.8], [[0, 0, 0.02], [0, 0, 0.02]]),
    qTrack('LeftHip', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 2.8], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftFoot', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 2.8], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('RightFoot', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // 12. Interaction (reach out)
  const interact = new THREE.AnimationClip('interact', 1.0, [
    pTrack('Hips', [0, 1], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 1], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.5, 1], [[0.04, 0, 0], [0.14, 0.08, 0], [0.04, 0, 0]]),
    qTrack('Chest', [0, 1], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('Neck', [0, 1], [[0.02, 0, 0], [0.02, 0, 0]]),
    qTrack('Head', [0, 0.5, 1], [[0.02, 0, 0], [0.08, 0, 0], [0.02, 0, 0]]),
    qTrack('LeftShoulder', [0, 1], [[0, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 1], [[-0.14, 0, 0], [-0.14, 0, 0]]),
    qTrack('RightShoulder', [0, 0.5, 1], [[-0.2, 0, IDLE_ARM_Z_R], [-0.82, 0, IDLE_ARM_Z_R], [-0.2, 0, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 0.5, 1], [[-0.2, 0, 0], [-0.45, 0, 0], [-0.2, 0, 0]]),
  ]);

  // ==================== QUALITY INSPECTION TEST CLIPS (SECTION 12) ====================
  const knee_bend = new THREE.AnimationClip('knee_bend', 2.4, [
    pTrack('Hips', [0, 0.3, 1.8, 2.4], [[0, 0.92, 0], [0, 0.56, 0], [0, 0.56, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.3, 1.8, 2.4], [[0, 0, 0], [0.22, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.3, 1.8, 2.4], [[0, 0, IDLE_ARM_Z_L], [-0.55, 0, IDLE_ARM_Z_L], [-0.55, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('RightShoulder', [0, 0.3, 1.8, 2.4], [[0, 0, IDLE_ARM_Z_R], [-0.55, 0, IDLE_ARM_Z_R], [-0.55, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
    qTrack('LeftHip', [0, 0.3, 1.8, 2.4], [[0, 0, 0], [-0.95, 0, 0], [-0.95, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 0.3, 1.8, 2.4], [[0, 0, 0], [1.45, 0, 0], [1.45, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 0.3, 1.8, 2.4], [[0, 0, 0], [-0.95, 0, 0], [-0.95, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 0.3, 1.8, 2.4], [[0, 0, 0], [1.45, 0, 0], [1.45, 0, 0], [0, 0, 0]]),
  ]);

  const arm_raise = new THREE.AnimationClip('arm_raise', 2.4, [
    pTrack('Hips', [0, 2.4], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.35, 1.8, 2.4], [[0, 0, IDLE_ARM_Z_L], [-1.35, 0, 0.35], [-1.35, 0, 0.35], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 0.35, 1.8, 2.4], [[-0.1, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-0.1, 0, 0]]),
    qTrack('RightShoulder', [0, 0.35, 1.8, 2.4], [[0, 0, IDLE_ARM_Z_R], [-1.35, 0, -0.35], [-1.35, 0, -0.35], [0, 0, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 0.35, 1.8, 2.4], [[-0.1, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-0.1, 0, 0]]),
  ]);

  const body_twist = new THREE.AnimationClip('body_twist', 2.4, [
    pTrack('Hips', [0, 2.4], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.6, 1.2, 1.8, 2.4], [[0, 0, 0], [0, 0.25, 0], [0, 0, 0], [0, -0.25, 0], [0, 0, 0]]),
    qTrack('Chest', [0, 0.6, 1.2, 1.8, 2.4], [[0, 0, 0], [0, 0.28, 0], [0, 0, 0], [0, -0.28, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 2.4], [[0, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('RightShoulder', [0, 2.4], [[0, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
  ]);

  const head_look = new THREE.AnimationClip('head_look', 2.8, [
    pTrack('Hips', [0, 2.8], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.8], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 0.7, 1.4, 2.1, 2.8], [[0, 0, 0], [0.1, 0.25, 0], [0, 0, 0], [-0.1, -0.25, 0], [0, 0, 0]]),
    qTrack('Head', [0, 0.7, 1.4, 2.1, 2.8], [[0, 0, 0], [0.12, 0.35, 0], [0, 0, 0], [-0.15, -0.35, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 2.8], [[0, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('RightShoulder', [0, 2.8], [[0, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
  ]);

  // ==================== PART 1: HOME LIFE CLIPS ====================
  const sleep_lie = new THREE.AnimationClip('sleep_lie', 1.6, [
    pTrack('Hips', [0, 0.8, 1.6], [[0, 0.56, -0.05], [0, 0.565, -0.05], [0, 0.56, -0.05]]),
    qTrack('Hips', [0, 1.6], [[-Math.PI * 0.5, 0, 0], [-Math.PI * 0.5, 0, 0]]),
    qTrack('Spine', [0, 0.8, 1.6], [[-0.03, 0, 0], [-0.015, 0, 0], [-0.03, 0, 0]]),
    qTrack('Chest', [0, 1.6], [[-0.02, 0, 0], [-0.02, 0, 0]]),
    qTrack('Neck', [0, 1.6], [[0.03, 0, 0], [0.03, 0, 0]]),
    qTrack('Head', [0, 1.6], [[0.06, 0.05, 0], [0.06, 0.05, 0]]),
    qTrack('LeftShoulder', [0, 1.6], [[0.04, 0, IDLE_ARM_Z_L * 0.65], [0.04, 0, IDLE_ARM_Z_L * 0.65]]),
    qTrack('LeftElbow', [0, 1.6], [[-0.18, 0, 0], [-0.18, 0, 0]]),
    qTrack('RightShoulder', [0, 1.6], [[0.04, 0, IDLE_ARM_Z_R * 0.65], [0.04, 0, IDLE_ARM_Z_R * 0.65]]),
    qTrack('RightElbow', [0, 1.6], [[-0.18, 0, 0], [-0.18, 0, 0]]),
    qTrack('LeftHip', [0, 1.6], [[-0.02, 0, 0], [-0.02, 0, 0]]),
    qTrack('LeftKnee', [0, 1.6], [[0.04, 0, 0], [0.04, 0, 0]]),
    qTrack('RightHip', [0, 1.6], [[-0.02, 0, 0], [-0.02, 0, 0]]),
    qTrack('RightKnee', [0, 1.6], [[0.04, 0, 0], [0.04, 0, 0]]),
  ]);

  const wake_up = new THREE.AnimationClip('wake_up', 2.1, [
    pTrack('Hips', [0, 0.9, 1.55, 2.1], [[0, 0.54, -0.05], [0, 0.60, 0.05], [0, 0.72, 0.16], [0, 0.92, 0]]),
    qTrack('Hips', [0, 0.9, 1.55, 2.1], [[-Math.PI * 0.48, 0, 0], [-0.25, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.9, 1.55, 2.1], [[0.04, 0, 0], [0.22, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
    qTrack('Chest', [0, 0.9, 2.1], [[0.02, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 0.9, 2.1], [[0.04, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 0.9, 2.1], [[0.14, 0, 0], [0.04, 0.08, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.9, 1.55, 2.1], [[0.08, 0, IDLE_ARM_Z_L], [-0.55, 0, IDLE_ARM_Z_L], [-0.35, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('RightShoulder', [0, 0.9, 1.55, 2.1], [[0.08, 0, IDLE_ARM_Z_R], [-0.55, 0, IDLE_ARM_Z_R], [-0.35, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
    qTrack('LeftHip', [0, 0.9, 1.55, 2.1], [[0.04, 0, 0], [-1.05, 0, 0], [-0.65, 0, 0], [0, 0, 0]]),
    qTrack('LeftKnee', [0, 0.9, 1.55, 2.1], [[0.08, 0, 0], [1.22, 0, 0], [0.75, 0, 0], [0, 0, 0]]),
    qTrack('RightHip', [0, 0.9, 1.55, 2.1], [[0.04, 0, 0], [-1.05, 0, 0], [-0.65, 0, 0], [0, 0, 0]]),
    qTrack('RightKnee', [0, 0.9, 1.55, 2.1], [[0.08, 0, 0], [1.22, 0, 0], [0.75, 0, 0], [0, 0, 0]]),
  ]);

  const pray = new THREE.AnimationClip('pray', 4.5, [
    // Qiyam -> Ruku -> Qiyam -> Sujood -> Sitting -> Stand
    pTrack('Hips', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0, 0.92, 0], [0, 0.88, 0], [0, 0.92, 0], [0, 0.36, 0.25], [0, 0.36, 0.25], [0, 0.42, 0], [0, 0.72, 0], [0, 0.92, 0],
    ]),
    qTrack('Hips', [0, 4.5], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0.02, 0, 0], [0.92, 0, 0], [0.02, 0, 0], [1.25, 0, 0], [1.25, 0, 0], [0.08, 0, 0], [0.12, 0, 0], [0, 0, 0],
    ]),
    qTrack('Chest', [0, 4.5], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 4.5], [[0.04, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.5], [
      [0.12, 0, 0], [0.18, 0, 0], [0.12, 0, 0], [0.15, 0, 0], [0.15, 0, 0], [0.12, 0.16, 0], [0, 0, 0],
    ]),
    qTrack('LeftShoulder', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.5], [
      [-0.42, 0, -0.18], [-0.72, 0, IDLE_ARM_Z_L], [-0.42, 0, -0.18], [-0.95, 0, IDLE_ARM_Z_L], [-0.95, 0, IDLE_ARM_Z_L], [-0.32, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L],
    ]),
    qTrack('LeftElbow', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.5], [
      [-1.18, 0, 0], [-0.18, 0, 0], [-1.18, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.55, 0, 0], [-0.1, 0, 0],
    ]),
    qTrack('RightShoulder', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.5], [
      [-0.45, 0, 0.18], [-0.72, 0, IDLE_ARM_Z_R], [-0.45, 0, 0.18], [-0.95, 0, IDLE_ARM_Z_R], [-0.95, 0, IDLE_ARM_Z_R], [-0.32, 0, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R],
    ]),
    qTrack('RightElbow', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.5], [
      [-1.22, 0, 0], [-0.18, 0, 0], [-1.22, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.55, 0, 0], [-0.1, 0, 0],
    ]),
    qTrack('LeftHip', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0, 0, 0], [-0.12, 0, 0], [0, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-0.55, 0, 0], [0, 0, 0],
    ]),
    qTrack('LeftKnee', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0.03, 0, 0], [0.1, 0, 0], [0.03, 0, 0], [1.95, 0, 0], [1.95, 0, 0], [2.1, 0, 0], [0.85, 0, 0], [0.02, 0, 0],
    ]),
    qTrack('RightHip', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0, 0, 0], [-0.12, 0, 0], [0, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-1.35, 0, 0], [-0.55, 0, 0], [0, 0, 0],
    ]),
    qTrack('RightKnee', [0, 0.9, 1.6, 2.2, 2.9, 3.6, 4.1, 4.5], [
      [0.03, 0, 0], [0.1, 0, 0], [0.03, 0, 0], [1.95, 0, 0], [1.95, 0, 0], [2.1, 0, 0], [0.85, 0, 0], [0.02, 0, 0],
    ]),
  ]);

  const wudu_wash = new THREE.AnimationClip('wudu_wash', 2.4, [
    pTrack('Hips', [0, 1.2, 2.4], [[0, 0.92, 0], [0, 0.87, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.6, 1.2, 1.8, 2.4], [[0.14, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.22, 0, 0], [0.04, 0, 0]]),
    qTrack('Chest', [0, 2.4], [[0.03, 0, 0], [0.03, 0, 0]]),
    qTrack('Neck', [0, 2.4], [[0.05, 0, 0], [0.05, 0, 0]]),
    qTrack('Head', [0, 1.2, 2.4], [[0.12, 0, 0], [0.18, 0, 0], [0.05, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.6, 1.2, 1.8, 2.4], [[-0.55, 0, IDLE_ARM_Z_L], [-0.95, 0.15, IDLE_ARM_Z_L], [-0.65, 0, IDLE_ARM_Z_L], [-0.95, 0.15, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 0.6, 1.2, 1.8, 2.4], [[-0.75, 0, 0], [-1.25, 0, 0], [-0.85, 0, 0], [-1.25, 0, 0], [-0.15, 0, 0]]),
    qTrack('RightShoulder', [0, 0.6, 1.2, 1.8, 2.4], [[-0.55, 0, IDLE_ARM_Z_R], [-0.95, -0.15, IDLE_ARM_Z_R], [-0.65, 0, IDLE_ARM_Z_R], [-0.95, -0.15, IDLE_ARM_Z_R], [0, 0, IDLE_ARM_Z_R]]),
    qTrack('RightElbow', [0, 0.6, 1.2, 1.8, 2.4], [[-0.75, 0, 0], [-1.25, 0, 0], [-0.85, 0, 0], [-1.25, 0, 0], [-0.15, 0, 0]]),
  ]);

  const drink_tea = new THREE.AnimationClip('drink_tea', 2.2, [
    pTrack('Hips', [0, 2.2], [[0, 0.92, 0], [0, 0.92, 0]]),
    qTrack('Hips', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Chest', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Neck', [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Head', [0, 0.6, 1.4, 2.2], [[0, 0, 0], [-0.10, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    qTrack('LeftShoulder', [0, 2.2], [[0, 0, IDLE_ARM_Z_L], [0, 0, IDLE_ARM_Z_L]]),
    qTrack('LeftElbow', [0, 2.2], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    qTrack('RightShoulder', [0, 0.6, 1.4, 2.2], [
      [-0.35, 0, IDLE_ARM_Z_R],
      [-0.85, -0.22, IDLE_ARM_Z_R * 0.5],
      [-0.85, -0.22, IDLE_ARM_Z_R * 0.5],
      [-0.25, 0, IDLE_ARM_Z_R],
    ]),
    qTrack('RightElbow', [0, 0.6, 1.4, 2.2], [
      [-0.65, 0, 0],
      [-1.58, 0, 0],
      [-1.58, 0, 0],
      [-0.45, 0, 0],
    ]),
  ]);

  const broom_sweep = new THREE.AnimationClip('broom_sweep', 1.4, [
    pTrack('Hips', [0, 0.7, 1.4], [[0, 0.90, 0], [0, 0.89, 0], [0, 0.90, 0]]),
    qTrack('Hips', [0, 1.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('Spine', [0, 0.35, 0.7, 1.05, 1.4], [
      [0.18, -0.15, 0],
      [0.22, 0.12, 0],
      [0.18, 0.18, 0],
      [0.22, -0.10, 0],
      [0.18, -0.15, 0],
    ]),
    qTrack('Chest', [0, 1.4], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('Neck', [0, 1.4], [[0.06, 0, 0], [0.06, 0, 0]]),
    qTrack('Head', [0, 0.7, 1.4], [[0.18, 0, 0], [0.22, 0, 0], [0.18, 0, 0]]),
    qTrack('LeftShoulder', [0, 0.35, 0.7, 1.05, 1.4], [
      [-0.55, 0.2, 0.1],
      [-0.68, 0.05, 0.15],
      [-0.52, -0.15, 0.1],
      [-0.68, 0.05, 0.15],
      [-0.55, 0.2, 0.1],
    ]),
    qTrack('LeftElbow', [0, 0.7, 1.4], [[-0.75, 0, 0], [-0.85, 0, 0], [-0.75, 0, 0]]),
    qTrack('RightShoulder', [0, 0.35, 0.7, 1.05, 1.4], [
      [-0.72, -0.25, -0.15],
      [-0.88, 0.1, -0.1],
      [-0.68, 0.25, -0.15],
      [-0.88, 0.1, -0.1],
      [-0.72, -0.25, -0.15],
    ]),
    qTrack('RightElbow', [0, 0.7, 1.4], [[-0.95, 0, 0], [-1.05, 0, 0], [-0.95, 0, 0]]),
  ]);

  cachedClips = {
    apose,
    idle,
    walk,
    run,
    turn,
    sit,
    sit_vehicle,
    sit_passenger,
    sit_moto,
    stand,
    talk,
    jump,
    crouch,
    carry,
    carry_walk,
    carry_right_idle,
    carry_right_walk,
    interact,
    knee_bend,
    arm_raise,
    body_twist,
    head_look,
    sleep_lie,
    wake_up,
    pray,
    wudu_wash,
    drink_tea,
    broom_sweep,
  };

  return cachedClips;
}
