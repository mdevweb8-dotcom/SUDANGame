import * as THREE from 'three';
import { getVehicleSpec } from '../../data/vehicleCatalog';
import { VehicleModelId } from '../../types/vehicle';
import { DynamicObstacle, PhysicsSystem } from '../physics/PhysicsSystem';
import { BuiltVehicleRig, VehicleBuilder } from './VehicleBuilder';

interface TrafficAgent {
  id: string;
  rig: BuiltVehicleRig;
  wheelRadius: number;
  collisionRadius: number;
  height: number;
  lanePoints: THREE.Vector3[];
  segmentIndex: number;
  t: number;
  baseSpeed: number;
  currentSpeed: number;
  position: THREE.Vector3;
  yaw: number;
  steerAngle: number;
  primaryColor: string;
  secondaryColor: string;
}

function buildRoundedAvenueLoop(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  // Eastbound Al-Nil Avenue south lane (z = -5.4, x from -44 to +44)
  pts.push(new THREE.Vector3(-44, 0, -5.4));
  pts.push(new THREE.Vector3(0, 0, -5.4));
  pts.push(new THREE.Vector3(44, 0, -5.4));

  // Smooth east U-turn semicircle around x=44, center z=-8.0, radius 2.6
  const eastArcSteps = 6;
  for (let i = 1; i < eastArcSteps; i++) {
    const a = -Math.PI * 0.5 + (i / eastArcSteps) * Math.PI;
    pts.push(new THREE.Vector3(44 + Math.cos(a) * 6.0, 0, -8.0 + Math.sin(a) * 2.6));
  }

  // Westbound Al-Nil Avenue north lane (z = -10.6, x from +44 to -44)
  pts.push(new THREE.Vector3(44, 0, -10.6));
  pts.push(new THREE.Vector3(0, 0, -10.6));
  pts.push(new THREE.Vector3(-44, 0, -10.6));

  // Smooth west U-turn semicircle around x=-44
  for (let i = 1; i < eastArcSteps; i++) {
    const a = Math.PI * 0.5 + (i / eastArcSteps) * Math.PI;
    pts.push(new THREE.Vector3(-44 + Math.cos(a) * 6.0, 0, -8.0 + Math.sin(a) * 2.6));
  }
  return pts;
}

/**
 * TrafficSystem: Autonomous local NPC urban traffic circulating smoothly along
 * Al-Nil Avenue with intersection signals, night headlights, rounded corner steering,
 * dynamic obstacle reporting, and forward collision avoidance.
 */
export class TrafficSystem {
  public readonly group = new THREE.Group();
  private agents: TrafficAgent[] = [];
  private signalTimer = 0;
  private signalGreenForMain = true;
  private signalRedMat: THREE.MeshStandardMaterial;
  private signalGreenMat: THREE.MeshStandardMaterial;
  private lowPowerMode = false;
  private readonly outerLoop: THREE.Vector3[];
  private readonly outerLoopMeta: { len: number; fwdX: number; fwdZ: number; targetYaw: number }[];

  constructor(private physics?: PhysicsSystem) {
    this.group.name = 'NpcTrafficRoot';
    this.outerLoop = buildRoundedAvenueLoop();
    this.outerLoopMeta = this.outerLoop.map((p0, idx) => {
      const p1 = this.outerLoop[(idx + 1) % this.outerLoop.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.max(0.1, Math.hypot(dx, dz));
      return {
        len,
        fwdX: dx / len,
        fwdZ: dz / len,
        targetYaw: Math.atan2(dx, dz),
      };
    });

    this.signalRedMat = new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      emissive: '#ef4444',
      emissiveIntensity: 0.2,
    });
    this.signalGreenMat = new THREE.MeshStandardMaterial({
      color: '#14532d',
      emissive: '#22c55e',
      emissiveIntensity: 1.5,
    });

    this.buildTrafficLightPole(2.5, -14.2, 'traffic_pole_north');
    this.buildTrafficLightPole(-2.5, -1.8, 'traffic_pole_south');
  }

  public setLowPowerMode(low: boolean): void {
    this.lowPowerMode = low;
  }

  public spawnInitialTrafficFleet(): void {
    if (this.agents.length > 0) return;
    this.spawnTrafficFleet();
  }

  private buildTrafficLightPole(x: number, z: number, colliderId: string): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#27272a',
      roughness: 0.5,
      metalness: 0.7,
    });
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8), poleMat);
    post.position.y = 2.2;
    g.add(post);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.28), poleMat);
    head.position.y = 4.2;
    g.add(head);

    const redLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), this.signalRedMat);
    redLamp.position.set(0, 4.42, 0.14);
    g.add(redLamp);

    const greenLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), this.signalGreenMat);
    greenLamp.position.set(0, 3.98, 0.14);
    g.add(greenLamp);

    this.group.add(g);

    this.physics?.addStaticBox(
      {
        id: colliderId,
        minX: x - 0.18,
        maxX: x + 0.18,
        minY: 0,
        maxY: 4.5,
        minZ: z - 0.18,
        maxZ: z + 0.18,
      },
      false
    );
  }

  private spawnTrafficFleet(): void {
    const fullFleet: {
      modelId: VehicleModelId;
      seg: number;
      t: number;
      speed: number;
      color?: string;
    }[] = [
      { modelId: 'car_taxi', seg: 0, t: 0.35, speed: 7.5 },
      { modelId: 'raksha_passenger', seg: 1, t: 0.55, speed: 5.8, color: '#f59e0b' },
      { modelId: 'bus_minibus', seg: 8, t: 0.25, speed: 6.4 },
      { modelId: 'car_economy', seg: 9, t: 0.45, speed: 7.8, color: '#2563eb' },
      { modelId: 'car_commercial', seg: 11, t: 0.5, speed: 6.8 },
    ];
    const fleet = this.lowPowerMode ? fullFleet.slice(0, 3) : fullFleet;

    fleet.forEach((f, idx) => {
      const seg = f.seg % this.outerLoop.length;
      const spec = getVehicleSpec(f.modelId);
      const primaryColor = f.color || spec.defaultColors.primary;
      const secondaryColor = spec.defaultColors.secondary;
      const rig = VehicleBuilder.build(spec, primaryColor, secondaryColor);
      rig.root.userData.modelId = f.modelId;
      const p0 = this.outerLoop[seg];
      const p1 = this.outerLoop[(seg + 1) % this.outerLoop.length];
      const pos = new THREE.Vector3().lerpVectors(p0, p1, f.t);
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      rig.root.position.copy(pos);
      rig.root.rotation.y = yaw;
      this.group.add(rig.root);

      this.agents.push({
        id: `npc_traffic_${idx}`,
        rig,
        wheelRadius: spec.physics.wheelRadius,
        collisionRadius: Math.max(spec.dimensions.width * 0.54, spec.dimensions.length * 0.4),
        height: spec.dimensions.height,
        lanePoints: this.outerLoop,
        segmentIndex: seg,
        t: f.t,
        baseSpeed: f.speed,
        currentSpeed: f.speed,
        position: pos,
        yaw,
        steerAngle: 0,
        primaryColor,
        secondaryColor,
      });
    });
  }

  public getTrafficObstacles(): { id: string; x: number; z: number; radius: number }[] {
    return this.agents.map((a) => ({
      id: a.id,
      x: a.position.x,
      z: a.position.z,
      radius: a.collisionRadius,
    }));
  }

  public appendDynamicObstacles(out: DynamicObstacle[]): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      out.push({
        id: a.id,
        x: a.position.x,
        z: a.position.z,
        radius: a.collisionRadius,
        maxY: a.height,
      });
    }
  }

  public findNearestAgent(
    playerPos: THREE.Vector3,
    maxRange = 3.5
  ): {
    id: string;
    modelId: VehicleModelId;
    nameAr: string;
    position: THREE.Vector3;
    yaw: number;
  } | null {
    let best: TrafficAgent | null = null;
    let bestDistSq = Infinity;
    const maxRangeSq = maxRange * maxRange;
    for (const a of this.agents) {
      const dx = a.position.x - playerPos.x;
      const dz = a.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxRangeSq && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = a;
      }
    }
    if (!best) return null;
    const modelId = (best.rig.root.userData.modelId as VehicleModelId) || 'car_taxi';
    const spec = getVehicleSpec(modelId);
    return {
      id: best.id,
      modelId,
      nameAr: spec.nameAr,
      position: best.position.clone(),
      yaw: best.yaw,
    };
  }

  public takeOverAgent(agentId: string): {
    modelId: VehicleModelId;
    position: THREE.Vector3;
    yaw: number;
    primaryColor: string;
    secondaryColor: string;
  } | null {
    const idx = this.agents.findIndex((a) => a.id === agentId);
    if (idx < 0) return null;
    const agent = this.agents[idx];
    const modelId = (agent.rig.root.userData.modelId as VehicleModelId) || 'car_taxi';
    const pos = agent.position.clone();
    const yaw = agent.yaw;
    const primaryColor = agent.primaryColor;
    const secondaryColor = agent.secondaryColor;
    this.group.remove(agent.rig.root);
    this.agents.splice(idx, 1);
    return { modelId, position: pos, yaw, primaryColor, secondaryColor };
  }

  public update(delta: number, playerPos: THREE.Vector3, isNight = false): void {
    const dt = Math.min(delta, 0.05);

    this.signalTimer += dt;
    if (this.signalTimer >= 10) {
      this.signalTimer = 0;
      this.signalGreenForMain = !this.signalGreenForMain;
      this.signalGreenMat.emissiveIntensity = this.signalGreenForMain ? 1.6 : 0.15;
      this.signalRedMat.emissiveIntensity = this.signalGreenForMain ? 0.15 : 1.8;
    }

    const yieldPlayerSq = 7.8 * 7.8;
    const yieldOtherSq = 7.5 * 7.5;
    const farWheelSq = 65 * 65;

    for (let i = 0; i < this.agents.length; i++) {
      const agent = this.agents[i];
      const meta = this.outerLoopMeta[agent.segmentIndex];
      const segLen = meta.len;
      const fwdX = meta.fwdX;
      const fwdZ = meta.fwdZ;

      let shouldYield = false;

      if (!this.signalGreenForMain) {
        const distToStop = Math.abs(agent.position.x - (fwdX > 0 ? -4.5 : 4.5));
        if (
          distToStop < 3.4 &&
          ((fwdX > 0 && agent.position.x < -1) || (fwdX < 0 && agent.position.x > 1))
        ) {
          shouldYield = true;
        }
      }

      const dxP = playerPos.x - agent.position.x;
      const dzP = playerPos.z - agent.position.z;
      const distPSq = dxP * dxP + dzP * dzP;
      if (distPSq < yieldPlayerSq) {
        const distP = Math.sqrt(distPSq);
        const dot = (dxP * fwdX + dzP * fwdZ) / Math.max(0.01, distP);
        if (dot > 0.62) shouldYield = true;
      }

      if (!shouldYield) {
        for (let j = 0; j < this.agents.length; j++) {
          if (i === j) continue;
          const other = this.agents[j];
          const dxO = other.position.x - agent.position.x;
          const dzO = other.position.z - agent.position.z;
          const distOSq = dxO * dxO + dzO * dzO;
          if (distOSq < yieldOtherSq) {
            const distO = Math.sqrt(distOSq);
            const dot = (dxO * fwdX + dzO * fwdZ) / Math.max(0.01, distO);
            if (dot > 0.68) {
              shouldYield = true;
              break;
            }
          }
        }
      }

      // Reduce speed slightly during U-turns for realistic cornering
      const isCornerSeg = (agent.segmentIndex >= 2 && agent.segmentIndex <= 7) || agent.segmentIndex >= 10;
      const cruiseSpeed = isCornerSeg ? agent.baseSpeed * 0.68 : agent.baseSpeed;
      const targetSpeed = shouldYield ? 0 : cruiseSpeed;

      agent.currentSpeed = THREE.MathUtils.damp(agent.currentSpeed, targetSpeed, 6, dt);
      agent.rig.brakeLightMat.emissiveIntensity = agent.currentSpeed < 1.2 ? 2.2 : 0.3;
      agent.rig.headlightMat.emissiveIntensity = isNight ? 2.1 : 0.65;
      if (agent.rig.headlightGlowMesh && agent.rig.headlightGlowMesh.visible !== isNight) {
        agent.rig.headlightGlowMesh.visible = isNight;
      }

      if (Math.abs(agent.currentSpeed) > 0.01) {
        agent.t += (agent.currentSpeed * dt) / segLen;
        while (agent.t >= 1) {
          agent.t -= 1;
          agent.segmentIndex = (agent.segmentIndex + 1) % agent.lanePoints.length;
        }
      }

      const curP0 = agent.lanePoints[agent.segmentIndex];
      const curP1 = agent.lanePoints[(agent.segmentIndex + 1) % agent.lanePoints.length];
      agent.position.lerpVectors(curP0, curP1, agent.t);

      const targetYaw = this.outerLoopMeta[agent.segmentIndex].targetYaw;
      let diff = ((targetYaw - agent.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const prevYaw = agent.yaw;
      agent.yaw += diff * Math.min(1, dt * 7.5);
      const yawStep = agent.yaw - prevYaw;

      agent.steerAngle = THREE.MathUtils.damp(
        agent.steerAngle,
        THREE.MathUtils.clamp(yawStep * 14, -0.42, 0.42),
        10,
        dt
      );
      for (const sp of agent.rig.frontSteerPivots) {
        sp.rotation.y = agent.steerAngle;
      }

      agent.rig.root.position.copy(agent.position);
      agent.rig.root.rotation.y = agent.yaw;

      if (Math.abs(agent.currentSpeed) > 0.04 && distPSq < farWheelSq) {
        const spinDelta = (agent.currentSpeed * dt) / Math.max(0.15, agent.wheelRadius);
        for (const w of agent.rig.wheelSpinMeshes) {
          w.rotation.x += spinDelta;
        }
      }
    }
  }
}
