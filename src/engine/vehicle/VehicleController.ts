import * as THREE from 'three';
import {
  SeatPostureType,
  VehicleModelId,
  VehicleModelSpec,
  VehicleSeatConfig,
  VehicleTelemetry,
} from '../../types/vehicle';
import { OwnedVehicle } from '../../types/player';
import { getVehicleSpec } from '../../data/vehicleCatalog';
import { BuiltVehicleRig, VehicleBuilder } from './VehicleBuilder';
import { PhysicsSystem } from '../physics/PhysicsSystem';

export interface DrivableVehicleEntity {
  id: string;
  spec: VehicleModelSpec;
  rig: BuiltVehicleRig;
  ownedRecordId?: string;
  plateNumber: string;
  primaryColor: string;
  secondaryColor: string;
  position: THREE.Vector3;
  yaw: number;
  speed: number; // signed forward speed m/s
  lateralSpeed: number; // signed sideways drift slip m/s
  steerAngle: number;
  fuel: number; // 0..100
  condition: number; // 0..100
  headlightsOn: boolean;
  occupiedByPlayer: boolean;
  suspensionPhase: number;
  pitchTilt: number;
  rollTilt: number;
  busDoorAngle: number;
  colliderId: string;
}

export interface DrivingInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  reverse: boolean;
  steer: number; // -1 (right) .. 1 (left)
  handbrake: boolean;
}

const _seatLocalScratch = new THREE.Vector3();
const _seatWorldScratch = new THREE.Vector3();
const _eyeWorldScratch = new THREE.Vector3();
const _seatResultScratch: {
  position: THREE.Vector3;
  localOffset: THREE.Vector3;
  seatYaw: number;
  yaw: number;
  eyeWorld: THREE.Vector3;
  sitPose: SeatPostureType;
} = {
  position: _seatWorldScratch,
  localOffset: _seatLocalScratch,
  seatYaw: 0,
  yaw: 0,
  eyeWorld: _eyeWorldScratch,
  sitPose: 'car_driver',
};

export class VehicleController {
  public readonly group = new THREE.Group();
  private entities = new Map<string, DrivableVehicleEntity>();
  private activeVehicleId: string | null = null;
  private activeSeatRole: 'driver' | 'passenger' = 'driver';
  private activeSeatId: string | null = null;
  private otherVehiclesScratch: { id: string; x: number; z: number; radius: number }[] = [];

  constructor(private physics: PhysicsSystem) {
    this.group.name = 'DrivableVehiclesRoot';
  }

  public getAllVehicles(): DrivableVehicleEntity[] {
    return Array.from(this.entities.values());
  }

  public getVehicle(id: string): DrivableVehicleEntity | undefined {
    return this.entities.get(id);
  }

  public getActiveVehicle(): DrivableVehicleEntity | null {
    if (!this.activeVehicleId) return null;
    return this.entities.get(this.activeVehicleId) ?? null;
  }

  public getActiveSeatRole(): 'driver' | 'passenger' {
    return this.activeSeatRole;
  }

  public getActiveSeatConfig(v: DrivableVehicleEntity): VehicleSeatConfig {
    if (this.activeSeatId) {
      const exact = v.spec.seats.find((s) => s.id === this.activeSeatId);
      if (exact) return exact;
    }
    return v.spec.seats.find((s) => s.role === this.activeSeatRole) ?? v.spec.seats[0];
  }

  public spawnWorldVehicle(params: {
    id: string;
    modelId: VehicleModelId | string;
    x: number;
    z: number;
    yaw: number;
    primaryColor?: string;
    secondaryColor?: string;
    plateNumber?: string;
    fuel?: number;
    condition?: number;
    ownedRecordId?: string;
  }): DrivableVehicleEntity {
    if (this.entities.has(params.id)) {
      this.despawnVehicle(params.id);
    }

    const spec = getVehicleSpec(params.modelId);
    const primary = params.primaryColor || spec.defaultColors.primary;
    const secondary = params.secondaryColor || spec.defaultColors.secondary;
    const rig = VehicleBuilder.build(spec, primary, secondary);
    rig.root.position.set(params.x, 0, params.z);
    rig.root.rotation.y = params.yaw;
    this.group.add(rig.root);

    const colliderId = `veh_col_${params.id}`;
    const entity: DrivableVehicleEntity = {
      id: params.id,
      spec,
      rig,
      ownedRecordId: params.ownedRecordId,
      plateNumber: params.plateNumber || `KH-${Math.floor(1000 + Math.random() * 8999)}`,
      primaryColor: primary,
      secondaryColor: secondary,
      position: new THREE.Vector3(params.x, 0, params.z),
      yaw: params.yaw,
      speed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      fuel: params.fuel ?? 85,
      condition: params.condition ?? 100,
      headlightsOn: false,
      occupiedByPlayer: false,
      suspensionPhase: Math.random() * Math.PI * 2,
      pitchTilt: 0,
      rollTilt: 0,
      busDoorAngle: 0,
      colliderId,
    };

    this.entities.set(params.id, entity);
    this.syncStaticCollider(entity);
    return entity;
  }

  public spawnFromOwnedRecord(
    owned: OwnedVehicle,
    x: number,
    z: number,
    yaw: number
  ): DrivableVehicleEntity {
    return this.spawnWorldVehicle({
      id: owned.id,
      modelId: owned.modelId,
      x,
      z,
      yaw,
      primaryColor: owned.color,
      secondaryColor: owned.secondaryColor,
      plateNumber: owned.plateNumber,
      fuel: owned.fuel,
      condition: owned.condition,
      ownedRecordId: owned.id,
    });
  }

  public despawnVehicle(id: string): void {
    const entity = this.entities.get(id);
    if (!entity) return;
    if (this.activeVehicleId === id) {
      this.activeVehicleId = null;
    }
    this.physics.removeStaticBox(entity.colliderId);
    this.group.remove(entity.rig.root);
    this.entities.delete(id);
  }

  private syncStaticCollider(entity: DrivableVehicleEntity): void {
    if (entity.occupiedByPlayer) {
      this.physics.removeStaticBox(entity.colliderId);
      return;
    }
    const cos = Math.abs(Math.cos(entity.yaw));
    const sin = Math.abs(Math.sin(entity.yaw));
    const halfW = (entity.spec.dimensions.width * cos + entity.spec.dimensions.length * sin) * 0.5;
    const halfL = (entity.spec.dimensions.width * sin + entity.spec.dimensions.length * cos) * 0.5;

    this.physics.addStaticBox(
      {
        id: entity.colliderId,
        minX: entity.position.x - halfW,
        maxX: entity.position.x + halfW,
        minY: 0,
        maxY: entity.spec.dimensions.height,
        minZ: entity.position.z - halfL,
        maxZ: entity.position.z + halfL,
      },
      false
    );
  }

  public findNearestEnterable(playerPos: THREE.Vector3): DrivableVehicleEntity | null {
    let best: DrivableVehicleEntity | null = null;
    let bestDistSq = Infinity;
    for (const v of this.entities.values()) {
      const dx = v.position.x - playerPos.x;
      const dz = v.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const maxRange = Math.max(2.6, v.spec.dimensions.length * 0.55 + 1.35);
      if (distSq <= maxRange * maxRange && distSq < bestDistSq) {
        bestDistSq = distSq;
        best = v;
      }
    }
    return best;
  }

  public enterVehicle(
    vehicleId: string,
    role: 'driver' | 'passenger' = 'driver',
    seatId?: string
  ): DrivableVehicleEntity | null {
    const entity = this.entities.get(vehicleId);
    if (!entity) return null;

    const chosenSeat =
      (seatId ? entity.spec.seats.find((s) => s.id === seatId) : undefined) ??
      entity.spec.seats.find((s) => s.role === role) ??
      entity.spec.seats[0];

    this.activeSeatRole = chosenSeat?.role ?? 'driver';
    this.activeSeatId = chosenSeat?.id ?? null;
    this.activeVehicleId = vehicleId;
    entity.occupiedByPlayer = true;
    entity.lateralSpeed = 0;
    this.syncStaticCollider(entity);
    return entity;
  }

  public exitVehicle(): { exitPos: THREE.Vector3; vehicle: DrivableVehicleEntity } | null {
    const v = this.getActiveVehicle();
    if (!v) return null;

    const activeSeat = this.getActiveSeatConfig(v);

    v.speed = 0;
    v.lateralSpeed = 0;
    v.occupiedByPlayer = false;
    this.activeVehicleId = null;
    this.activeSeatId = null;
    this.syncStaticCollider(v);

    const sideOffset = v.spec.dimensions.width * 0.5 + 0.9;
    const candidates: THREE.Vector3[] = [];
    if (activeSeat.exitOffset) {
      candidates.push(new THREE.Vector3(activeSeat.exitOffset.x, 0, activeSeat.exitOffset.z));
    }
    candidates.push(
      new THREE.Vector3(sideOffset, 0, activeSeat.localOffset.z),
      new THREE.Vector3(-sideOffset, 0, activeSeat.localOffset.z),
      new THREE.Vector3(0, 0, -(v.spec.dimensions.length * 0.5 + 1.0)),
      new THREE.Vector3(0, 0, v.spec.dimensions.length * 0.5 + 1.0)
    );

    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const local of candidates) {
      local.applyAxisAngle(yAxis, v.yaw).add(v.position);
      if (this.physics.isPositionClear(local.x, 0, local.z, 0.42)) {
        return { exitPos: local, vehicle: v };
      }
    }

    return {
      exitPos: new THREE.Vector3(v.position.x, 0, v.position.z - 2.0),
      vehicle: v,
    };
  }

  public toggleHeadlights(): boolean {
    const v = this.getActiveVehicle();
    if (!v) return false;
    v.headlightsOn = !v.headlightsOn;
    v.rig.headlightMat.emissiveIntensity = v.headlightsOn ? 2.2 : 0.7;
    if (v.rig.headlightGlowMesh) {
      v.rig.headlightGlowMesh.visible = v.headlightsOn;
    }
    return v.headlightsOn;
  }

  public getSeatWorldTransform(v: DrivableVehicleEntity): {
    position: THREE.Vector3;
    localOffset: THREE.Vector3;
    seatYaw: number;
    yaw: number;
    eyeWorld: THREE.Vector3;
    sitPose: SeatPostureType;
  } {
    const seat = this.getActiveSeatConfig(v);
    v.rig.root.updateMatrixWorld(true);

    const isCar = v.spec.category === 'car';
    const seatY = isCar ? seat.localOffset.y - 0.08 : seat.localOffset.y;
    _seatLocalScratch.set(seat.localOffset.x, seatY, seat.localOffset.z);
    _seatWorldScratch.copy(_seatLocalScratch).applyMatrix4(v.rig.bodyTiltGroup.matrixWorld);

    const eyeSpec = seat.eyeOffset ?? v.spec.driverEyeOffset;
    _eyeWorldScratch
      .set(eyeSpec.x, eyeSpec.y, eyeSpec.z)
      .applyMatrix4(v.rig.bodyTiltGroup.matrixWorld);

    const seatYaw = seat.seatYaw ?? 0;
    _seatResultScratch.seatYaw = seatYaw;
    _seatResultScratch.yaw = v.yaw + seatYaw;
    _seatResultScratch.sitPose =
      seat.sitPose ?? (seat.role === 'passenger' ? 'car_passenger' : 'car_driver');
    return _seatResultScratch;
  }

  public updateNearbyBusDoors(delta: number, playerPos: THREE.Vector3): void {
    const dt = Math.min(delta, 0.05);
    const maxDistSq = 4.8 * 4.8;
    for (const v of this.entities.values()) {
      if (!v.rig.busDoorPivot) continue;
      const dx = v.position.x - playerPos.x;
      const dz = v.position.z - playerPos.z;
      const shouldOpen = !v.occupiedByPlayer && dx * dx + dz * dz <= maxDistSq;
      const targetAngle = shouldOpen ? Math.PI * 0.48 : 0;
      const nextAngle = THREE.MathUtils.damp(v.busDoorAngle, targetAngle, 7.5, dt);
      if (
        Math.abs(nextAngle - v.busDoorAngle) > 0.0004 ||
        Math.abs(v.rig.busDoorPivot.rotation.y - nextAngle) > 0.0004
      ) {
        v.busDoorAngle = nextAngle;
        v.rig.busDoorPivot.rotation.y = nextAngle;
      }
    }
  }

  public updateActiveVehicle(
    delta: number,
    input: DrivingInput,
    onCollisionImpact?: (damagePercent: number) => void
  ): VehicleTelemetry | null {
    const v = this.getActiveVehicle();
    if (!v) return null;

    const dt = Math.min(delta, 0.05);
    const p = v.spec.physics;
    const isBicycle = v.spec.modelId === 'bike_city';
    const isTwoWheeler = v.spec.modelId === 'moto_street' || isBicycle;
    const canOperateEngine =
      this.activeSeatRole === 'driver' && v.condition > 1 && (isBicycle || v.fuel > 0.05);

    const prevSpeed = v.speed;
    let accelInput = 0;

    // Torque curve: strong launch torque at low speed tapering smoothly at top speed
    const speedRatio = THREE.MathUtils.clamp(
      Math.abs(v.speed) / Math.max(1, p.maxForwardSpeed),
      0,
      1
    );
    const torqueFactor =
      speedRatio < 0.35
        ? 1.22
        : THREE.MathUtils.lerp(1.12, 0.58, (speedRatio - 0.35) / 0.65);

    if (canOperateEngine) {
      if (input.throttle > 0.05 && !input.reverse) {
        if (v.speed < -0.4) {
          v.speed = Math.min(0, v.speed + p.brakeDeceleration * dt);
        } else {
          accelInput = input.throttle;
          v.speed = Math.min(
            p.maxForwardSpeed,
            v.speed + p.acceleration * torqueFactor * input.throttle * dt
          );
        }
      } else if (input.reverse) {
        if (v.speed > 0.4) {
          v.speed = Math.max(0, v.speed - p.brakeDeceleration * dt);
        } else {
          accelInput = -0.6;
          v.speed = Math.max(-p.maxReverseSpeed, v.speed - p.acceleration * 0.68 * dt);
        }
      }
    }

    // Active Braking / Handbrake / Aerodynamic + Rolling Drag
    if (input.brake > 0.05 || input.handbrake) {
      const decel = p.brakeDeceleration * (input.handbrake ? 1.4 : 1.0);
      if (v.speed > 0) v.speed = Math.max(0, v.speed - decel * dt);
      else if (v.speed < 0) v.speed = Math.min(0, v.speed + decel * dt);
    } else if (accelInput === 0) {
      const aeroDrag = p.coastDrag + 0.025 * v.speed * Math.abs(v.speed);
      if (v.speed > 0) v.speed = Math.max(0, v.speed - aeroDrag * dt);
      else if (v.speed < 0) v.speed = Math.min(0, v.speed + Math.abs(aeroDrag) * dt);
    }

    // Speed-sensitive Steering Response
    const highSpeedSteerDamp = 1 - 0.38 * speedRatio * speedRatio;
    const targetSteer =
      this.activeSeatRole === 'driver'
        ? input.steer * p.maxSteerAngle * highSpeedSteerDamp
        : 0;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 10.5, dt);

    // Steering turning scales smoothly with speed & permits handbrake tightening
    const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / 2.6, 0, 1);
    const reverseFlip = v.speed >= -0.05 ? 1 : -1;
    const handbrakeTurnBoost = input.handbrake && Math.abs(v.speed) > 4.0 ? 1.24 : 1.0;
    const yawRate = v.steerAngle * p.turnResponsiveness * speedFactor * reverseFlip * handbrakeTurnBoost;
    v.yaw += yawRate * dt;

    // Lateral Tire Grip & Drift Slip Physics
    const centrifugalSlip = -yawRate * v.speed * (input.handbrake ? 0.42 : 0.14);
    v.lateralSpeed += centrifugalSlip * dt * 8.0;
    const lateralGrip = input.handbrake ? 2.4 : isTwoWheeler ? 14.0 : 9.2;
    v.lateralSpeed = THREE.MathUtils.damp(v.lateralSpeed, 0, lateralGrip, dt);

    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const rightX = cosY;
    const rightZ = -sinY;
    const stepDx = (sinY * v.speed + rightX * v.lateralSpeed) * dt;
    const stepDz = (cosY * v.speed + rightZ * v.lateralSpeed) * dt;
    const stepDist = Math.hypot(stepDx, stepDz);

    // Reuse scratch list for other parked/drivable vehicles
    this.otherVehiclesScratch.length = 0;
    for (const [otherId, ov] of this.entities.entries()) {
      if (otherId === v.id) continue;
      this.otherVehiclesScratch.push({
        id: otherId,
        x: ov.position.x,
        z: ov.position.z,
        radius: Math.max(ov.spec.dimensions.width * 0.52, ov.spec.dimensions.length * 0.4),
      });
    }

    // Swept Multi-Circle Hull Collision against static buildings/props, parked cars, traffic & NPCs
    const resolved = this.physics.resolveVehicleHullMovement(
      v.position.x,
      v.position.z,
      stepDx,
      stepDz,
      v.yaw,
      v.spec.dimensions.length * 0.5,
      v.spec.dimensions.width * 0.5,
      v.colliderId,
      this.otherVehiclesScratch
    );
    v.position.x = resolved.x;
    v.position.z = resolved.z;

    if (resolved.hitImpact) {
      const worldVx = sinY * v.speed + rightX * v.lateralSpeed;
      const worldVz = cosY * v.speed + rightZ * v.lateralSpeed;
      const nLen = Math.hypot(resolved.normalX, resolved.normalZ);
      if (nLen > 0.01) {
        const nx = resolved.normalX / nLen;
        const nz = resolved.normalZ / nLen;
        const vDotN = worldVx * nx + worldVz * nz;
        if (vDotN < 0) {
          const impactMagnitude = -vDotN;
          if (impactMagnitude > 2.4) {
            const impactDamage = Math.min(18, impactMagnitude * 0.85);
            v.condition = Math.max(0, v.condition - impactDamage);
            onCollisionImpact?.(impactDamage);
          }
          // Wall-slide projection + small elastic rebound along impact normal
          const bounceFactor = impactMagnitude > 3.5 ? 1.25 : 1.02;
          const postVx = worldVx - nx * vDotN * bounceFactor;
          const postVz = worldVz - nz * vDotN * bounceFactor;
          v.speed = (postVx * sinY + postVz * cosY) * 0.92;
          v.lateralSpeed = (postVx * rightX + postVz * rightZ) * 0.7;
        }
      } else if (Math.abs(v.speed) > 2.2) {
        const impactDamage = Math.min(16, Math.abs(v.speed) * 0.75);
        v.condition = Math.max(0, v.condition - impactDamage);
        v.speed *= -0.22;
        onCollisionImpact?.(impactDamage);
      }
    }

    // Fuel consumption
    if (!isBicycle && stepDist > 0.001 && v.fuel > 0) {
      const usedLiters = stepDist * p.fuelConsumptionPerMeter;
      const usedPct = (usedLiters / Math.max(1, p.fuelCapacityLiters)) * 100;
      v.fuel = Math.max(0, v.fuel - usedPct);
    }

    // Visual Rig Sync
    v.rig.root.position.copy(v.position);
    v.rig.root.rotation.y = v.yaw;

    // Physical weight transfer (longitudinal accel pitch + centrifugal lateral roll)
    const longAccel = (v.speed - prevSpeed) / Math.max(0.005, dt);
    const targetPitch = THREE.MathUtils.clamp(
      -longAccel * 0.0028 + (input.brake > 0.1 ? p.bodyPitchFactor * 0.65 : 0),
      -p.bodyPitchFactor * 1.4,
      p.bodyPitchFactor * 1.4
    );
    const isLeaner = isTwoWheeler || v.spec.category === 'rickshaw';
    const leanSign = isLeaner ? 1 : -1;
    const targetRoll = THREE.MathUtils.clamp(
      leanSign * (v.steerAngle * speedFactor + v.lateralSpeed * 0.08) * p.bodyRollFactor,
      -0.36,
      0.36
    );

    v.pitchTilt = THREE.MathUtils.damp(v.pitchTilt, targetPitch, 10, dt);
    v.rollTilt = THREE.MathUtils.damp(v.rollTilt, targetRoll, 10, dt);
    v.suspensionPhase += dt * Math.abs(v.speed) * 2.4;
    const bounce = Math.sin(v.suspensionPhase) * 0.011 * speedFactor;

    v.rig.bodyTiltGroup.rotation.x = v.pitchTilt;
    v.rig.bodyTiltGroup.rotation.z = v.rollTilt;
    v.rig.bodyTiltGroup.position.y = bounce;

    for (const pivot of v.rig.frontSteerPivots) {
      pivot.rotation.y = v.steerAngle;
    }
    v.rig.steeringControl.rotation.y = v.steerAngle * 1.4;

    const spinDelta = (v.speed * dt) / Math.max(0.15, p.wheelRadius);
    for (const wheel of v.rig.wheelSpinMeshes) {
      wheel.rotation.x += spinDelta;
    }

    const braking = input.brake > 0.1 || input.handbrake || v.speed < -0.2;
    v.rig.brakeLightMat.emissiveIntensity = braking ? 2.4 : 0.35;

    const gear: 'P' | 'D' | 'R' =
      Math.abs(v.speed) < 0.2 && accelInput === 0
        ? 'P'
        : v.speed < -0.1 || input.reverse
          ? 'R'
          : 'D';

    return {
      vehicleId: v.id,
      modelId: v.spec.modelId,
      nameAr: v.spec.nameAr,
      category: v.spec.category,
      speedKmh: Math.round(Math.abs(v.speed) * 3.6),
      gear,
      fuelPercent: Math.round(v.fuel),
      conditionPercent: Math.round(v.condition),
      headlightsOn: v.headlightsOn,
      seatRole: this.activeSeatRole,
      isBicycle,
    };
  }
}
