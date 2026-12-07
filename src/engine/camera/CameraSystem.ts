import * as THREE from 'three';
import { CameraMode } from '../../types/engine';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { CharacterRig } from '../character/CharacterBuilder';

const _pivot = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _eyeWorld = new THREE.Vector3();
const _camOriginScratch = { x: 0, y: 0, z: 0 };
const _camDirScratch = { x: 0, y: 0, z: 0 };
const _camCheckScratch = { x: 0, y: 0, z: 0 };

export class CameraSystem {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'third_person';
  private yaw = 0; // Radians around Y (3P & on-foot 1P)
  private pitch = 0.22; // Radians elevation
  private vehicleCockpitYaw = 0; // Relative horizontal look inside 1P cockpit
  private vehicleCockpitPitch = 0.04;
  private targetDistance = 4.5;
  private currentDistance = 4.5;
  private blendFp = 0; // 0 = 3rd person, 1 = 1st person
  private bobTimer = 0;
  private smoothedEyeY = 1.63;
  private smoothedPivotY = 1.53;
  private hasSmoothedEye = false;
  private inVehicleActive = false;
  private currentFov = 60;
  private manualLookCooldown = 0;
  private wallSqueeze1P = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.18, 245);
  }

  public setFarPlane(far: number): void {
    const safeFar = Math.max(200, far);
    if (Math.abs(this.camera.far - safeFar) > 1) {
      this.camera.far = safeFar;
      this.camera.updateProjectionMatrix();
    }
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.2, aspect);
    this.camera.updateProjectionMatrix();
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    this.wallSqueeze1P = false;
    if (mode === 'first_person') {
      // Snap cleanly into eye anchor so player never sees a trailing headless body at low FPS
      this.blendFp = 1;
      this.hasSmoothedEye = false;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.45, 0.45);
      this.vehicleCockpitPitch = 0.04;
    } else {
      this.blendFp = 0;
      this.currentDistance = Math.max(0.85, Math.min(this.currentDistance, 1.8));
    }
  }

  public toggleMode(): CameraMode {
    const next: CameraMode = this.mode === 'third_person' ? 'first_person' : 'third_person';
    this.setMode(next);
    return this.mode;
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.inVehicleActive && this.mode === 'first_person'
      ? this.vehicleCockpitPitch
      : this.pitch;
  }

  public setInitialYaw(yaw: number): void {
    this.yaw = yaw;
  }

  public resetVehicleLook(): void {
    this.vehicleCockpitYaw = 0;
    this.vehicleCockpitPitch = 0.04;
  }

  public setThirdPersonDistance(distance: number): void {
    this.targetDistance = THREE.MathUtils.clamp(distance, 2.6, 8.0);
  }

  public adjustDistance(delta: number): void {
    this.setThirdPersonDistance(this.targetDistance + delta);
  }

  public addLookDelta(dx: number, dy: number, sensitivity: number): void {
    if (Math.abs(dx) > 0.15 || Math.abs(dy) > 0.15) {
      this.manualLookCooldown = 1.25;
    }
    const scale = 0.0042 * sensitivity;
    if (this.inVehicleActive && this.mode === 'first_person') {
      this.vehicleCockpitYaw = THREE.MathUtils.clamp(
        this.vehicleCockpitYaw - dx * scale,
        -1.95,
        1.95
      );
      this.vehicleCockpitPitch = THREE.MathUtils.clamp(
        this.vehicleCockpitPitch + dy * scale,
        -0.52,
        0.62
      );
      return;
    }

    this.yaw -= dx * scale;
    const minP = this.mode === 'first_person' ? -0.82 : -0.48;
    const maxP = this.mode === 'first_person' ? 0.68 : 1.05;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * scale, minP, maxP);
  }

  private updateFov(targetFov: number, dt: number): void {
    const nextFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(nextFov - this.currentFov) > 0.02) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    rig: CharacterRig,
    physics: PhysicsSystem,
    horizontalSpeed: number,
    isCrouching: boolean,
    isSitting: boolean,
    playerYaw?: number,
    forwardMoveInput = 0,
    isSleeping = false,
    strafeInput = 0
  ): void {
    this.inVehicleActive = false;
    const dt = Math.min(delta, 0.05);
    if (this.manualLookCooldown > 0) {
      this.manualLookCooldown = Math.max(0, this.manualLookCooldown - dt);
    }

    // Gentle camera assist behind player ONLY during steady forward movement (prevents diagonal strafe yaw jitter)
    if (
      this.mode === 'third_person' &&
      !isSitting &&
      !isSleeping &&
      playerYaw !== undefined &&
      horizontalSpeed > 1.1 &&
      forwardMoveInput > 0.35 &&
      Math.abs(strafeInput) < 0.30 &&
      this.manualLookCooldown <= 0
    ) {
      const behindYaw = playerYaw + Math.PI;
      let diff = ((behindYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 1.45);
    }

    const targetFov = horizontalSpeed > 4.8 ? 65 : 60;
    this.updateFov(targetFov, dt);

    // Dedicated clean bedroom framing while lying asleep on the bed
    if (isSleeping && this.mode === 'third_person') {
      this.wallSqueeze1P = false;
      rig.setFirstPersonHeadHidden(false);
      const sleepCamPos = { x: -17.15, y: 1.62, z: 76.25 };
      physics.resolveCameraPosition({ x: -19.1, y: 0.72, z: 78.45 }, sleepCamPos, 0.24);
      _desiredCamPos.set(sleepCamPos.x, sleepCamPos.y, sleepCamPos.z);
      if (this.camera.position.distanceToSquared(_desiredCamPos) > 36) {
        this.camera.position.copy(_desiredCamPos);
      } else {
        this.camera.position.lerp(_desiredCamPos, Math.min(1, dt * 6));
      }
      this.camera.lookAt(-19.1, 0.72, 78.45);
      this.currentDistance = 2.4;
      this.blendFp = 0;
      return;
    }

    const crouchOffset = isCrouching ? -0.42 : isSitting ? -0.35 : 0;
    const fallbackEyeY = playerPos.y + rig.eyeHeightLocal + crouchOffset;

    if (!this.hasSmoothedEye) {
      this.smoothedEyeY = fallbackEyeY;
      this.smoothedPivotY = fallbackEyeY - 0.10;
      this.hasSmoothedEye = true;
    }
    this.smoothedPivotY = THREE.MathUtils.damp(this.smoothedPivotY, fallbackEyeY - 0.10, 20, dt);

    // Pivot at character upper shoulder / neck base for 3P orbit (damped vertically over micro floor steps)
    _pivot.set(playerPos.x, this.smoothedPivotY, playerPos.z);

    // Compute desired 3P direction and pre-clamp target Y BEFORE raycasting so vertical
    // clamping never steers the camera behind a ceiling, doorway lintel, or floor.
    const cosPitch = Math.cos(this.pitch);
    const sinPitch = Math.sin(this.pitch);
    const rawTpX = _pivot.x + Math.sin(this.yaw) * cosPitch * this.targetDistance;
    const rawTpY = THREE.MathUtils.clamp(
      _pivot.y + sinPitch * this.targetDistance,
      Math.max(0.38, playerPos.y + 0.34),
      playerPos.y + 2.85
    );
    const rawTpZ = _pivot.z + Math.cos(this.yaw) * cosPitch * this.targetDistance;

    _rayDir.set(rawTpX - _pivot.x, rawTpY - _pivot.y, rawTpZ - _pivot.z);
    const desiredOrbitLen = Math.max(0.5, _rayDir.length());
    _rayDir.divideScalar(desiredOrbitLen);

    _camOriginScratch.x = _pivot.x;
    _camOriginScratch.y = _pivot.y;
    _camOriginScratch.z = _pivot.z;
    _camDirScratch.x = _rayDir.x;
    _camDirScratch.y = _rayDir.y;
    _camDirScratch.z = _rayDir.z;
    const safeMaxDist = physics.raycastCameraObstacles(
      _camOriginScratch,
      _camDirScratch,
      desiredOrbitLen
    );

    const wallPullDist = Math.max(0.32, safeMaxDist - 0.28);

    // Instant pull-in on significant wall hit while ignoring < 3.5cm whisker micro-oscillation
    if (wallPullDist < this.currentDistance - 0.035) {
      this.currentDistance = wallPullDist;
    } else if (wallPullDist < this.currentDistance) {
      this.currentDistance = THREE.MathUtils.damp(this.currentDistance, wallPullDist, 28, dt);
    } else {
      this.currentDistance = THREE.MathUtils.damp(this.currentDistance, wallPullDist, 10, dt);
    }

    // Hysteresis bridge: if wall squeezes 3P camera < 0.72m (torso collision zone), snap cleanly
    // into forward 1P eye anchor; restore 3P cleanly once clearance recovers >= 0.88m.
    if (this.mode === 'first_person') {
      this.wallSqueeze1P = false;
      this.blendFp = 1;
    } else {
      if (!this.wallSqueeze1P && wallPullDist < 0.72) {
        this.wallSqueeze1P = true;
      } else if (this.wallSqueeze1P && wallPullDist >= 0.88 && this.currentDistance >= 0.86) {
        this.wallSqueeze1P = false;
      }
      this.blendFp = this.wallSqueeze1P ? 1 : 0;
    }

    // Compute safe forward-aligned 1P eye position in front of face/chest so no collar/shoulder/head enters near plane
    const lookFwdX = -Math.sin(this.yaw);
    const lookFwdZ = -Math.cos(this.yaw);
    let eyeTargetX = playerPos.x + lookFwdX * 0.16;
    let eyeTargetY = fallbackEyeY;
    let eyeTargetZ = playerPos.z + lookFwdZ * 0.16;

    if (rig.eyeAnchor && this.blendFp > 0.05 && playerYaw !== undefined) {
      let yawErr = ((playerYaw - (this.yaw + Math.PI) + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (yawErr < -Math.PI) yawErr += Math.PI * 2;
      if (Math.abs(yawErr) < 0.35) {
        rig.root.updateMatrixWorld(true);
        rig.eyeAnchor.getWorldPosition(_eyeWorld);
        eyeTargetX = _eyeWorld.x + lookFwdX * 0.04;
        eyeTargetY = _eyeWorld.y;
        eyeTargetZ = _eyeWorld.z + lookFwdZ * 0.04;
      }
    }

    // Smooth high-frequency step bounce while tracking crouch/jump responsively
    this.smoothedEyeY = THREE.MathUtils.damp(this.smoothedEyeY, eyeTargetY, 18, dt);

    // Subtle non-nauseating stride motion in 1P
    let bobY = 0;
    if (horizontalSpeed > 0.4 && this.blendFp > 0.3) {
      this.bobTimer += dt * (horizontalSpeed > 4.2 ? 11.5 : 7.4);
      bobY = Math.sin(this.bobTimer) * 0.012 * this.blendFp;
    }

    // Hide character head/hair/hat only when camera is at forward eye position
    const hideHead = this.blendFp >= 0.5;
    rig.setFirstPersonHeadHidden(hideHead);
    const desiredNear = hideHead ? 0.08 : 0.18;
    if (Math.abs(this.camera.near - desiredNear) > 0.01) {
      this.camera.near = desiredNear;
      this.camera.updateProjectionMatrix();
    }

    // Maintain >= 0.72m body clearance on the 3P branch so 3P never enters the torso mesh
    const safeTpDist = Math.max(0.72, this.currentDistance);
    const tpX = _pivot.x + _rayDir.x * safeTpDist;
    const tpY = _pivot.y + _rayDir.y * safeTpDist;
    const tpZ = _pivot.z + _rayDir.z * safeTpDist;

    const fpX = eyeTargetX;
    const fpY = this.smoothedEyeY + bobY;
    const fpZ = eyeTargetZ;

    _desiredCamPos.set(
      this.blendFp >= 0.5 ? fpX : tpX,
      this.blendFp >= 0.5 ? fpY : tpY,
      this.blendFp >= 0.5 ? fpZ : tpZ
    );

    // Final AABB & floor safety push-out when in 3P / blended view
    if (this.blendFp < 0.85) {
      _camCheckScratch.x = _desiredCamPos.x;
      _camCheckScratch.y = _desiredCamPos.y;
      _camCheckScratch.z = _desiredCamPos.z;
      _camOriginScratch.x = _pivot.x;
      _camOriginScratch.y = _pivot.y;
      _camOriginScratch.z = _pivot.z;
      physics.resolveCameraPosition(_camOriginScratch, _camCheckScratch, 0.22);
      _desiredCamPos.set(_camCheckScratch.x, _camCheckScratch.y, _camCheckScratch.z);
    }

    this.camera.position.copy(_desiredCamPos);

    if (this.blendFp > 0.5) {
      const clampedPitch = THREE.MathUtils.clamp(this.pitch, -0.82, 0.68);
      const lookDist = 12;
      const lx = fpX - Math.sin(this.yaw) * Math.cos(clampedPitch) * lookDist;
      const ly = fpY - Math.sin(clampedPitch) * lookDist;
      const lz = fpZ - Math.cos(this.yaw) * Math.cos(clampedPitch) * lookDist;
      this.camera.lookAt(lx, ly, lz);
    } else {
      this.camera.lookAt(_pivot.x, _pivot.y - 0.04, _pivot.z);
    }
  }

  public updateVehicleCamera(
    delta: number,
    vehiclePos: THREE.Vector3,
    vehicleYaw: number,
    vehicleLength: number,
    vehicleHeight: number,
    vehicleSpeed: number,
    rig: CharacterRig,
    physics: PhysicsSystem,
    seatEyeWorld: THREE.Vector3
  ): void {
    this.inVehicleActive = true;
    const dt = Math.min(delta, 0.05);
    const targetFp = this.mode === 'first_person' ? 1 : 0;
    this.blendFp = THREE.MathUtils.damp(this.blendFp, targetFp, 14, dt);

    rig.setFirstPersonHeadHidden(this.mode === 'first_person' || this.blendFp >= 0.15);

    const targetFov = Math.abs(vehicleSpeed) > 12 ? 66 : 61;
    this.updateFov(targetFov, dt);

    // Gentle auto-follow behind vehicle in 3P when driving
    if (this.mode === 'third_person' && Math.abs(vehicleSpeed) > 1.2) {
      const behindYaw = vehicleYaw + Math.PI;
      let diff = ((behindYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 2.4);
    }

    const pivotY = Math.max(1.2, vehicleHeight * 0.72);
    _pivot.set(vehiclePos.x, vehiclePos.y + pivotY, vehiclePos.z);

    const cosPitch = Math.cos(this.pitch);
    const sinPitch = Math.sin(this.pitch);
    const chaseDist = Math.max(this.targetDistance, vehicleLength * 1.12 + 1.85);
    const rawTpX = _pivot.x + Math.sin(this.yaw) * cosPitch * chaseDist;
    const rawTpY = Math.max(0.85, _pivot.y + sinPitch * chaseDist);
    const rawTpZ = _pivot.z + Math.cos(this.yaw) * cosPitch * chaseDist;

    _rayDir.set(rawTpX - _pivot.x, rawTpY - _pivot.y, rawTpZ - _pivot.z);
    const desiredLen = Math.max(1.2, _rayDir.length());
    _rayDir.divideScalar(desiredLen);

    _camOriginScratch.x = _pivot.x;
    _camOriginScratch.y = _pivot.y;
    _camOriginScratch.z = _pivot.z;
    _camDirScratch.x = _rayDir.x;
    _camDirScratch.y = _rayDir.y;
    _camDirScratch.z = _rayDir.z;
    const safeMaxDist = physics.raycastCameraObstacles(
      _camOriginScratch,
      _camDirScratch,
      desiredLen
    );
    const clampedDist = Math.max(1.8, safeMaxDist - 0.3);
    if (clampedDist < this.currentDistance) {
      this.currentDistance = clampedDist;
    } else {
      this.currentDistance = THREE.MathUtils.damp(this.currentDistance, clampedDist, 10, dt);
    }

    const tpX = _pivot.x + _rayDir.x * this.currentDistance;
    const tpY = _pivot.y + _rayDir.y * this.currentDistance;
    const tpZ = _pivot.z + _rayDir.z * this.currentDistance;

    // First-person cockpit eye view aligned with seat eye & forward windshield
    const fpX = seatEyeWorld.x;
    const fpY = seatEyeWorld.y;
    const fpZ = seatEyeWorld.z;

    _desiredCamPos.set(
      THREE.MathUtils.lerp(tpX, fpX, this.blendFp),
      THREE.MathUtils.lerp(tpY, fpY, this.blendFp),
      THREE.MathUtils.lerp(tpZ, fpZ, this.blendFp)
    );

    if (this.blendFp < 0.5) {
      _camCheckScratch.x = _desiredCamPos.x;
      _camCheckScratch.y = _desiredCamPos.y;
      _camCheckScratch.z = _desiredCamPos.z;
      physics.resolveCameraPosition(_camOriginScratch, _camCheckScratch, 0.24);
      _desiredCamPos.set(_camCheckScratch.x, _camCheckScratch.y, _camCheckScratch.z);
    }

    this.camera.position.copy(_desiredCamPos);

    if (this.blendFp > 0.5) {
      const lookYaw = vehicleYaw + this.vehicleCockpitYaw;
      const cp = THREE.MathUtils.clamp(this.vehicleCockpitPitch, -0.52, 0.62);
      const lookDist = 14;
      const lx = fpX + Math.sin(lookYaw) * Math.cos(cp) * lookDist;
      const ly = fpY - Math.sin(cp) * lookDist;
      const lz = fpZ + Math.cos(lookYaw) * Math.cos(cp) * lookDist;
      this.camera.lookAt(lx, ly, lz);
    } else {
      this.camera.lookAt(_pivot.x, _pivot.y - 0.1, _pivot.z);
    }
  }
}
