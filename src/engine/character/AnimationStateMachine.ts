import * as THREE from 'three';
import { AnimationStateName } from '../../types/character';
import { CharacterRig } from './CharacterBuilder';
import { DetectedCharacterNodes } from './HumanoidRigHelper';
import { HumanoidClipName } from './ProceduralAnimationClips';
import { FaceExpressionState } from './ProceduralFaceTexture';

export interface AnimationContext {
  horizontalSpeed: number;
  verticalVelocity: number;
  isGrounded: boolean;
  turnDeltaYaw: number;
  isCrouching: boolean;
  isSitting: boolean;
  seatPose?: 'bench' | 'car_driver' | 'car_passenger' | 'moto';
  isCarrying: boolean;
  carryMode?: 'none' | 'two_hand' | 'right_hand';
  showChestCrate?: boolean;
  isTalking: boolean;
  isInteracting: boolean;
  isSleeping?: boolean;
  isWakingUp?: boolean;
  isPraying?: boolean;
  isDoingWudu?: boolean;
  isDrinkingTea?: boolean;
  isSweeping?: boolean;
  transitionState: 'none' | 'entering' | 'exiting';
  standingUpTimer: number;
  lookPitch: number;
  forcedTestClip?: HumanoidClipName | null;
  forcedFaceExpression?: FaceExpressionState | null;
  skipFacial?: boolean;
}

/**
 * Fallback procedural bone pose driver for legacy synthetic rigs.
 * Our Sudan procedural humanoids use true THREE.AnimationMixer + THREE.AnimationClip
 * with smooth isolated crossFade transitions (see AnimationStateMachine.update).
 */
export function applyProceduralHumanoidPose(
  nodes: DetectedCharacterNodes,
  modelWrapper: THREE.Object3D | null,
  dt: number,
  phase: number,
  state: AnimationStateName,
  opts?: {
    horizontalSpeed?: number;
    turnDeltaYaw?: number;
    lookPitch?: number;
    overlayOnly?: boolean;
  }
): void {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const horizontalSpeed = opts?.horizontalSpeed ?? 0;
  const turnDeltaYaw = opts?.turnDeltaYaw ?? 0;
  const lookPitch = opts?.lookPitch ?? 0;
  const overlayOnly = Boolean(opts?.overlayOnly);

  let bodyY = 0;
  let spineX = 0;
  let spineZ = 0;
  let headX = THREE.MathUtils.clamp(-lookPitch * 0.32, -0.3, 0.3);
  let headY = 0;

  let lArmX = 0;
  let rArmX = 0;
  let lElbowX = -0.08;
  let rElbowX = -0.08;
  let lLegX = 0;
  let rLegX = 0;
  let lKneeX = 0;
  let rKneeX = 0;
  let lFootX = 0;
  let rFootX = 0;

  switch (state) {
    case 'Idle':
      bodyY = 0;
      spineX = Math.sin(phase * 0.7) * 0.018;
      break;
    case 'Turning':
      spineZ = THREE.MathUtils.clamp(-turnDeltaYaw * 0.85, -0.14, 0.14);
      headY = THREE.MathUtils.clamp(turnDeltaYaw * 2.0, -0.35, 0.35);
      lLegX = -s * 0.16;
      rLegX = s * 0.16;
      break;
    case 'Walking':
    case 'EnteringBuildings':
    case 'ExitingBuildings':
      bodyY = Math.abs(s) * 0.028;
      spineX = 0.05;
      lLegX = -s * 0.52;
      rLegX = s * 0.52;
      lKneeX = Math.max(0.05, -c * 0.52);
      rKneeX = Math.max(0.05, c * 0.52);
      lFootX = -lKneeX * 0.3;
      rFootX = -rKneeX * 0.3;
      lArmX = s * 0.42;
      rArmX = -s * 0.42;
      lElbowX = -0.22 - Math.max(0, -s) * 0.16;
      rElbowX = -0.22 - Math.max(0, s) * 0.16;
      break;
    case 'Running':
      bodyY = Math.abs(s) * 0.055;
      spineX = 0.16;
      lLegX = -s * 0.84;
      rLegX = s * 0.84;
      lKneeX = Math.max(0.12, -c * 0.88);
      rKneeX = Math.max(0.12, c * 0.88);
      lFootX = -lKneeX * 0.26;
      rFootX = -rKneeX * 0.26;
      lArmX = s * 0.78;
      rArmX = -s * 0.78;
      lElbowX = -0.95;
      rElbowX = -0.95;
      break;
    case 'Jumping':
      bodyY = 0.04;
      spineX = -0.05;
      lLegX = -0.38;
      lKneeX = 0.62;
      rLegX = 0.24;
      rKneeX = 0.25;
      lArmX = -0.52;
      rArmX = -0.52;
      break;
    case 'Crouching':
      bodyY = -0.28 + (horizontalSpeed > 0.2 ? Math.abs(s) * 0.02 : 0);
      spineX = 0.24;
      lLegX = -0.55 + (horizontalSpeed > 0.2 ? s * 0.25 : 0);
      lKneeX = 0.95;
      rLegX = -0.55 - (horizontalSpeed > 0.2 ? s * 0.25 : 0);
      rKneeX = 0.95;
      break;
    case 'Sitting':
      bodyY = -0.34;
      spineX = -0.05;
      lLegX = -1.2;
      lKneeX = 1.2;
      rLegX = -1.2;
      rKneeX = 1.2;
      lArmX = -0.35;
      rArmX = -0.35;
      break;
    case 'Standing':
      bodyY = -0.08;
      break;
    case 'Talking':
      headY = Math.sin(phase * 1.4) * 0.16;
      headX = Math.sin(phase * 2.1) * 0.09;
      rArmX = -0.52 + Math.sin(phase * 2.5) * 0.18;
      rElbowX = -0.75;
      break;
    case 'Interaction':
      spineX = 0.16;
      rArmX = -0.78;
      rElbowX = -0.35;
      break;
    case 'CarryingObjects':
      bodyY = horizontalSpeed > 0.2 ? Math.abs(s) * 0.028 : 0;
      lArmX = -0.75;
      rArmX = -0.75;
      lElbowX = -0.55;
      rElbowX = -0.55;
      if (horizontalSpeed > 0.2) {
        lLegX = -s * 0.44;
        rLegX = s * 0.44;
      }
      break;
  }

  if (overlayOnly) {
    // Non-cumulative head look-pitch additive offset (every clip sets Head track first via mixer.update)
    if (
      nodes.bones.head &&
      Math.abs(lookPitch) > 0.01 &&
      state !== 'Sitting' &&
      state !== 'Sleeping' &&
      state !== 'WakingUp' &&
      state !== 'Praying' &&
      state !== 'Sweeping' &&
      state !== 'Wudu' &&
      state !== 'DrinkingTea' &&
      state !== 'Interaction'
    ) {
      const pitchDelta = THREE.MathUtils.clamp(-lookPitch * 0.16, -0.18, 0.18);
      nodes.bones.head.rotation.x = THREE.MathUtils.clamp(
        nodes.bones.head.rotation.x + pitchDelta,
        -0.38,
        0.38
      );
    }
    if (state === 'Crouching' && horizontalSpeed > 0.25) {
      const stride = Math.sin(phase) * 0.28;
      if (nodes.bones.leftHip) nodes.bones.leftHip.rotation.x -= stride;
      if (nodes.bones.rightHip) nodes.bones.rightHip.rotation.x += stride;
      if (nodes.bones.leftKnee) nodes.bones.leftKnee.rotation.x += Math.max(0, stride * 0.45);
      if (nodes.bones.rightKnee) nodes.bones.rightKnee.rotation.x += Math.max(0, -stride * 0.45);
    }
    return;
  }

  const lambda = 13;
  if (modelWrapper) {
    modelWrapper.position.y = THREE.MathUtils.damp(modelWrapper.position.y, bodyY, lambda, dt);
  }

  const { bones } = nodes;
  if (bones.head) {
    bones.head.rotation.x = THREE.MathUtils.damp(bones.head.rotation.x, headX, lambda, dt);
    bones.head.rotation.y = THREE.MathUtils.damp(bones.head.rotation.y, headY, lambda, dt);
  }
  if (bones.spine) {
    bones.spine.rotation.x = THREE.MathUtils.damp(bones.spine.rotation.x, spineX, lambda, dt);
    bones.spine.rotation.z = THREE.MathUtils.damp(bones.spine.rotation.z, spineZ, lambda, dt);
  }
  if (bones.leftShoulder) bones.leftShoulder.rotation.x = THREE.MathUtils.damp(bones.leftShoulder.rotation.x, lArmX, lambda, dt);
  if (bones.leftElbow) bones.leftElbow.rotation.x = THREE.MathUtils.damp(bones.leftElbow.rotation.x, lElbowX, lambda, dt);
  if (bones.rightShoulder) bones.rightShoulder.rotation.x = THREE.MathUtils.damp(bones.rightShoulder.rotation.x, rArmX, lambda, dt);
  if (bones.rightElbow) bones.rightElbow.rotation.x = THREE.MathUtils.damp(bones.rightElbow.rotation.x, rElbowX, lambda, dt);
  if (bones.leftHip) bones.leftHip.rotation.x = THREE.MathUtils.damp(bones.leftHip.rotation.x, lLegX, lambda, dt);
  if (bones.leftKnee) bones.leftKnee.rotation.x = THREE.MathUtils.damp(bones.leftKnee.rotation.x, lKneeX, lambda, dt);
  if (bones.leftFoot) bones.leftFoot.rotation.x = THREE.MathUtils.damp(bones.leftFoot.rotation.x, lFootX, lambda, dt);
  if (bones.rightHip) bones.rightHip.rotation.x = THREE.MathUtils.damp(bones.rightHip.rotation.x, rLegX, lambda, dt);
  if (bones.rightKnee) bones.rightKnee.rotation.x = THREE.MathUtils.damp(bones.rightKnee.rotation.x, rKneeX, lambda, dt);
  if (bones.rightFoot) bones.rightFoot.rotation.x = THREE.MathUtils.damp(bones.rightFoot.rotation.x, rFootX, lambda, dt);
}

/**
 * Drives natural blinking + dynamic 3-state mouth lip-sync (closed / slightly_open / talking_open)
 * using both Head Morph Targets and CanvasTexture facial expressions.
 */
export function updateFacialMicroAnimation(
  rigOrNodes: CharacterRig | DetectedCharacterNodes,
  elapsed: number,
  isTalking: boolean,
  forcedFaceExpression?: FaceExpressionState | null
): void {
  const cycle = elapsed % 3.8;
  const blinkAmt =
    cycle > 3.62 && cycle < 3.77 ? Math.sin(((cycle - 3.62) / 0.15) * Math.PI) : 0;

  // Check if full CharacterRig with morph targets & CanvasTexture expressions
  const asRig = rigOrNodes as CharacterRig;
  if (typeof asRig.setHeadMorphs === 'function' && typeof asRig.setFaceExpression === 'function') {
    let mouthOpen = 0;
    let expr: FaceExpressionState = 'closed';

    if (forcedFaceExpression) {
      expr = forcedFaceExpression;
      mouthOpen = expr === 'talking_open' ? 0.95 : expr === 'slightly_open' ? 0.35 : 0;
    } else if (isTalking) {
      const wave = (Math.sin(elapsed * 11.5) + 1) * 0.5; // 0..1
      mouthOpen = 0.15 + wave * 0.85;
      expr = wave > 0.58 ? 'talking_open' : wave > 0.22 ? 'slightly_open' : 'closed';
    }

    asRig.setHeadMorphs(mouthOpen, blinkAmt);
    asRig.setFaceExpression(expr);
    return;
  }

  // Legacy bone fallback
  const nodes = rigOrNodes as DetectedCharacterNodes;
  const { bones } = nodes;
  for (const lid of [bones.faceLidL, bones.faceLidR]) {
    if (!lid) continue;
    const restPos = (lid.userData.__restPos as THREE.Vector3 | undefined) ?? lid.position;
    lid.position.y = restPos.y - blinkAmt * 0.012;
  }
  if (bones.faceJaw) {
    const restQuat = bones.faceJaw.userData.__restQuat as THREE.Quaternion | undefined;
    if (restQuat) bones.faceJaw.quaternion.copy(restQuat);
    if (isTalking) {
      bones.faceJaw.rotation.x += 0.08 + Math.abs(Math.sin(elapsed * 12.5)) * 0.16;
    }
  }
}

/**
 * AnimationStateMachine:
 * Drives native THREE.AnimationMixer + THREE.AnimationClips across all 13 gameplay states
 * + vehicle seating clips with clean isolated fade weights and stride-locked playback rate.
 */
const actionEntriesCache = new WeakMap<
  Partial<Record<HumanoidClipName, THREE.AnimationAction>>,
  [HumanoidClipName, THREE.AnimationAction | undefined][]
>();

function getActionEntries(
  clipActions: Partial<Record<HumanoidClipName, THREE.AnimationAction>>
): [HumanoidClipName, THREE.AnimationAction | undefined][] {
  let cached = actionEntriesCache.get(clipActions);
  if (!cached) {
    cached = Object.entries(clipActions) as [HumanoidClipName, THREE.AnimationAction | undefined][];
    actionEntriesCache.set(clipActions, cached);
  }
  return cached;
}

export class AnimationStateMachine {
  private currentState: AnimationStateName = 'Idle';
  private activeClipKind: HumanoidClipName | null = null;
  private cycleTime = 0;
  private elapsedClock = 0;
  private airborneTimer = 0;

  public getState(): AnimationStateName {
    return this.currentState;
  }

  public evaluateState(ctx: AnimationContext): AnimationStateName {
    if (ctx.isSleeping) {
      this.currentState = 'Sleeping';
    } else if (ctx.isWakingUp) {
      this.currentState = 'WakingUp';
    } else if (ctx.isPraying) {
      this.currentState = 'Praying';
    } else if (ctx.isDoingWudu) {
      this.currentState = 'Wudu';
    } else if (ctx.isDrinkingTea) {
      this.currentState = 'DrinkingTea';
    } else if (ctx.isSweeping) {
      this.currentState = 'Sweeping';
    } else if (ctx.transitionState === 'entering') {
      this.currentState = 'EnteringBuildings';
    } else if (ctx.transitionState === 'exiting') {
      this.currentState = 'ExitingBuildings';
    } else if (
      !ctx.isGrounded &&
      (ctx.verticalVelocity > 0.85 || this.airborneTimer > 0.16)
    ) {
      this.currentState = 'Jumping';
    } else if (ctx.isSitting) {
      this.currentState = 'Sitting';
    } else if (ctx.standingUpTimer > 0) {
      this.currentState = 'Standing';
    } else if (ctx.isInteracting) {
      this.currentState = 'Interaction';
    } else if (ctx.isTalking) {
      this.currentState = 'Talking';
    } else if (ctx.isCarrying) {
      this.currentState = 'CarryingObjects';
    } else if (ctx.isCrouching) {
      this.currentState = 'Crouching';
    } else if (
      ctx.horizontalSpeed > 4.15 ||
      (this.currentState === 'Running' && ctx.horizontalSpeed > 3.55)
    ) {
      this.currentState = 'Running';
    } else if (
      ctx.horizontalSpeed > 0.25 ||
      ((this.currentState === 'Walking' || this.currentState === 'Running') && ctx.horizontalSpeed > 0.15)
    ) {
      this.currentState = 'Walking';
    } else if (ctx.horizontalSpeed <= 0.22 && Math.abs(ctx.turnDeltaYaw) > 0.16) {
      this.currentState = 'Turning';
    } else {
      this.currentState = 'Idle';
    }
    return this.currentState;
  }

  private selectTargetClipKind(
    rig: CharacterRig,
    state: AnimationStateName,
    ctx: AnimationContext
  ): HumanoidClipName | null {
    if (ctx.forcedTestClip && rig.clipActions[ctx.forcedTestClip]) {
      return ctx.forcedTestClip;
    }

    const actions = rig.clipActions;
    if (state === 'Sitting') {
      const seatClip: HumanoidClipName =
        ctx.seatPose === 'car_driver'
          ? 'sit_vehicle'
          : ctx.seatPose === 'car_passenger'
          ? 'sit_passenger'
          : ctx.seatPose === 'moto'
          ? 'sit_moto'
          : 'sit';
      if (actions[seatClip]) return seatClip;
      return actions.sit ? 'sit' : 'idle';
    }

    if (state === 'CarryingObjects') {
      const isRightHand = ctx.carryMode === 'right_hand';
      const isWalkingCarry = ctx.horizontalSpeed > 0.25;
      const desiredCarry: HumanoidClipName = isRightHand
        ? isWalkingCarry
          ? 'carry_right_walk'
          : 'carry_right_idle'
        : isWalkingCarry
          ? 'carry_walk'
          : 'carry';
      if (actions[desiredCarry]) return desiredCarry;
      return actions.carry ? 'carry' : 'idle';
    }

    const map: Record<AnimationStateName, HumanoidClipName> = {
      Idle: 'idle',
      Walking: 'walk',
      Running: 'run',
      Turning: 'turn',
      Jumping: 'jump',
      Crouching: 'crouch',
      Sitting: 'sit',
      Standing: 'stand',
      EnteringBuildings: 'walk',
      ExitingBuildings: 'walk',
      Talking: 'talk',
      Interaction: 'interact',
      CarryingObjects: 'carry',
      Sleeping: 'sleep_lie',
      WakingUp: 'wake_up',
      Praying: 'pray',
      Wudu: 'wudu_wash',
      DrinkingTea: 'drink_tea',
      Sweeping: 'broom_sweep',
    };

    const desired = map[state] ?? 'idle';
    if (actions[desired]) return desired;
    return actions.idle ? 'idle' : null;
  }

  public update(rig: CharacterRig, delta: number, ctx: AnimationContext): AnimationStateName {
    const dt = Math.min(delta, 0.05);
    this.elapsedClock += dt;
    this.airborneTimer = ctx.isGrounded ? 0 : this.airborneTimer + dt;
    const state = this.evaluateState(ctx);

    let hasActiveBakedClip = false;

    if (rig.mixer && !rig.nodes.hasSyntheticRig && rig.clips.length > 0) {
      const targetKind = this.selectTargetClipKind(rig, state, ctx);
      const entries = getActionEntries(rig.clipActions);
      if (targetKind && rig.clipActions[targetKind]) {
        const nextAction = rig.clipActions[targetKind]!;
        if (this.activeClipKind !== targetKind) {
          const isFastTransition =
            targetKind === 'jump' ||
            targetKind.startsWith('sit') ||
            (this.activeClipKind === 'walk' && targetKind === 'run') ||
            (this.activeClipKind === 'run' && targetKind === 'walk');
          const fadeDur = isFastTransition ? 0.14 : 0.22;

          // Clear stale fades on unrelated actions so no residual limb pose freezes
          for (let i = 0; i < entries.length; i++) {
            const [k, act] = entries[i];
            if (!act || k === targetKind) continue;
            if (act.isRunning() || act.getEffectiveWeight() > 0.001) {
              act.stopFading();
              act.fadeOut(fadeDur);
            }
          }

          nextAction.stopFading();
          // Preserve continuous stride phase if returning mid-fade to walk/run
          if (nextAction.getEffectiveWeight() <= 0.08) {
            nextAction.reset();
          }
          nextAction.enabled = true;
          nextAction.play();
          nextAction.fadeIn(fadeDur);
          this.activeClipKind = targetKind;
        }

        if (targetKind === 'walk' || targetKind === 'carry_walk' || targetKind === 'carry_right_walk') {
          nextAction.timeScale =
            ctx.forcedTestClip === targetKind
              ? 1.0
              : THREE.MathUtils.clamp(ctx.horizontalSpeed / 1.64, 0.72, 1.78);
        } else if (targetKind === 'run') {
          nextAction.timeScale =
            ctx.forcedTestClip === 'run'
              ? 1.0
              : THREE.MathUtils.clamp(ctx.horizontalSpeed / 5.24, 0.86, 1.68);
        } else {
          nextAction.timeScale = 1.0;
        }
        hasActiveBakedClip = true;
      }
      rig.mixer.update(dt);

      // Cleanly stop any faded-out inactive clips so zero residual weight lingers
      if (targetKind) {
        for (let i = 0; i < entries.length; i++) {
          const [k, act] = entries[i];
          if (!act || k === targetKind) continue;
          if (act.isRunning() && act.weight <= 0.0005 && act.getEffectiveWeight() <= 0.0005) {
            act.stop();
          }
        }
      }
    }

    let freq = 2.0;
    if (state === 'Walking') freq = 7.4;
    else if (state === 'Running') freq = 11.5;
    else if (state === 'Crouching') freq = ctx.horizontalSpeed > 0.25 ? 6.0 : 1.8;
    else if (state === 'CarryingObjects') freq = ctx.horizontalSpeed > 0.25 ? 6.4 : 1.8;
    else if (state === 'EnteringBuildings' || state === 'ExitingBuildings') freq = 7.2;

    this.cycleTime += dt * freq;

    // Two-handed crates (plaza carry_crate & shop delivery crate) display on chest rig.carriedCrateMesh;
    // right-hand items (milk, bread, tea cup, broom, shop_item, trash_bag) use rightHandAnchor meshes.
    rig.carriedCrateMesh.visible = Boolean(ctx.showChestCrate);
    rig.contactShadow.scale.setScalar(ctx.isGrounded ? 1.0 : 0.72);

    applyProceduralHumanoidPose(rig.nodes, rig.modelWrapper, dt, this.cycleTime, state, {
      horizontalSpeed: ctx.horizontalSpeed,
      turnDeltaYaw: ctx.turnDeltaYaw,
      lookPitch: ctx.lookPitch,
      overlayOnly: hasActiveBakedClip,
    });

    if (!ctx.skipFacial) {
      updateFacialMicroAnimation(
        rig,
        this.elapsedClock,
        state === 'Talking' || ctx.forcedTestClip === 'talk',
        ctx.forcedFaceExpression
      );
    }

    return state;
  }
}
