import RAPIER from '@dimforge/rapier3d-compat';

export interface StaticColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface DynamicObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
  maxY: number;
}

export interface VehicleHullMoveResult {
  x: number;
  z: number;
  hitImpact: boolean;
  normalX: number;
  normalZ: number;
  hitDynamic: boolean;
}

interface SpatialBoxEntry {
  box: StaticColliderBox;
  stamp: number;
}

const GRID_CELL_SIZE = 16;
const GRID_OFFSET = 512;
const WORLD_MIN_BOUND = -144;
const WORLD_MAX_BOUND = 144;
const PLAYER_COLLIDER_RADIUS = 0.36;

const _whiskerOffsets = new Float64Array(27);
const _rayOriginScratch = { x: 0, y: 0, z: 0 };

function cellKey(cx: number, cz: number): number {
  return (cx + GRID_OFFSET) * 1024 + (cz + GRID_OFFSET);
}

/**
 * PhysicsSystem: Powered by Rapier 3D (@dimforge/rapier3d-compat) + deterministic
 * sub-stepped capsule-vs-AABB, dynamic circle obstacles (NPCs & AI traffic),
 * and multi-circle swept vehicle hull collision guard accelerated by a 16m spatial hash grid.
 */
export class PhysicsSystem {
  private rapierReady = false;
  private world: RAPIER.World | null = null;
  private playerBody: RAPIER.RigidBody | null = null;
  private playerCollider: RAPIER.Collider | null = null;
  private controller: RAPIER.KinematicCharacterController | null = null;

  private staticBoxes: StaticColliderBox[] = [];
  private floorSlabs: StaticColliderBox[] = [];
  private rayObstacles: StaticColliderBox[] = [];
  private rapierColliders = new Map<string, RAPIER.Collider>();
  private dynamicObstacles: DynamicObstacle[] = [];

  private boxEntries = new Map<string, SpatialBoxEntry>();
  private rayEntries = new Map<string, SpatialBoxEntry>();
  private boxGrid = new Map<number, SpatialBoxEntry[]>();
  private rayGrid = new Map<number, SpatialBoxEntry[]>();
  private queryScratch: StaticColliderBox[] = [];
  private queryStamp = 0;

  public async init(startPos: { x: number; y: number; z: number }): Promise<void> {
    try {
      await RAPIER.init();
      this.world = new RAPIER.World({ x: 0, y: -18.0, z: 0 });

      // Ground plane covering open Khartoum city
      const groundDesc = RAPIER.ColliderDesc.cuboid(180, 0.5, 180).setTranslation(0, -0.5, 0);
      this.world.createCollider(groundDesc);

      // Player capsule rigid body synchronized cleanly to 0.36m radius
      const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        startPos.x,
        startPos.y + 0.9,
        startPos.z
      );
      this.playerBody = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.capsule(0.54, PLAYER_COLLIDER_RADIUS);
      this.playerCollider = this.world.createCollider(colDesc, this.playerBody);

      this.controller = this.world.createCharacterController(0.03);
      this.controller.enableAutostep(0.42, 0.2, true);
      this.controller.enableSnapToGround(0.25);
      this.controller.setSlideEnabled(true);

      for (const box of this.staticBoxes) {
        this.createRapierBox(box);
      }

      this.rapierReady = true;
    } catch {
      this.rapierReady = false;
    }
  }

  public isRapierActive(): boolean {
    return this.rapierReady;
  }

  public setDynamicObstacles(obstacles: ReadonlyArray<DynamicObstacle>): void {
    while (this.dynamicObstacles.length < obstacles.length) {
      this.dynamicObstacles.push({ id: '', x: 0, z: 0, radius: 0.4, maxY: 1.8 });
    }
    this.dynamicObstacles.length = obstacles.length;
    for (let i = 0; i < obstacles.length; i++) {
      const src = obstacles[i];
      const dst = this.dynamicObstacles[i];
      dst.id = src.id;
      dst.x = src.x;
      dst.z = src.z;
      dst.radius = src.radius;
      dst.maxY = src.maxY;
    }
  }

  private insertIntoGrid(
    grid: Map<number, SpatialBoxEntry[]>,
    entry: SpatialBoxEntry
  ): void {
    const minCx = Math.floor(entry.box.minX / GRID_CELL_SIZE);
    const maxCx = Math.floor(entry.box.maxX / GRID_CELL_SIZE);
    const minCz = Math.floor(entry.box.minZ / GRID_CELL_SIZE);
    const maxCz = Math.floor(entry.box.maxZ / GRID_CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = cellKey(cx, cz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(entry);
      }
    }
  }

  private removeFromGrid(
    grid: Map<number, SpatialBoxEntry[]>,
    entry: SpatialBoxEntry
  ): void {
    const minCx = Math.floor(entry.box.minX / GRID_CELL_SIZE);
    const maxCx = Math.floor(entry.box.maxX / GRID_CELL_SIZE);
    const minCz = Math.floor(entry.box.minZ / GRID_CELL_SIZE);
    const maxCz = Math.floor(entry.box.maxZ / GRID_CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = cellKey(cx, cz);
        const bucket = grid.get(key);
        if (!bucket) continue;
        const idx = bucket.indexOf(entry);
        if (idx >= 0) {
          bucket.splice(idx, 1);
          if (bucket.length === 0) grid.delete(key);
        }
      }
    }
  }

  private queryGridRegion(
    grid: Map<number, SpatialBoxEntry[]>,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): StaticColliderBox[] {
    const stamp = ++this.queryStamp;
    const out = this.queryScratch;
    out.length = 0;
    const minCx = Math.floor(minX / GRID_CELL_SIZE);
    const maxCx = Math.floor(maxX / GRID_CELL_SIZE);
    const minCz = Math.floor(minZ / GRID_CELL_SIZE);
    const maxCz = Math.floor(maxZ / GRID_CELL_SIZE);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.stamp !== stamp) {
            entry.stamp = stamp;
            out.push(entry.box);
          }
        }
      }
    }
    return out;
  }

  public addStaticBox(
    box: StaticColliderBox,
    blocksCamera = true,
    blocksPlayer = true
  ): void {
    this.removeStaticBox(box.id);
    if (blocksPlayer) {
      this.staticBoxes.push(box);
      const boxEntry: SpatialBoxEntry = { box, stamp: 0 };
      this.boxEntries.set(box.id, boxEntry);
      this.insertIntoGrid(this.boxGrid, boxEntry);
      if (this.rapierReady && this.world) {
        this.createRapierBox(box);
      }
    }

    if (blocksCamera) {
      this.rayObstacles.push(box);
      const rayEntry: SpatialBoxEntry = { box, stamp: 0 };
      this.rayEntries.set(box.id, rayEntry);
      this.insertIntoGrid(this.rayGrid, rayEntry);
    }
  }

  public addFloorSlab(box: StaticColliderBox): void {
    this.floorSlabs = this.floorSlabs.filter((s) => s.id !== box.id);
    this.floorSlabs.push(box);
  }

  public removeStaticBox(id: string): void {
    const oldBoxEntry = this.boxEntries.get(id);
    if (oldBoxEntry) {
      this.removeFromGrid(this.boxGrid, oldBoxEntry);
      this.boxEntries.delete(id);
      this.staticBoxes = this.staticBoxes.filter((b) => b.id !== id);
    }
    const oldRayEntry = this.rayEntries.get(id);
    if (oldRayEntry) {
      this.removeFromGrid(this.rayGrid, oldRayEntry);
      this.rayEntries.delete(id);
      this.rayObstacles = this.rayObstacles.filter((b) => b.id !== id);
    }
    const col = this.rapierColliders.get(id);
    if (col && this.world) {
      this.world.removeCollider(col, true);
      this.rapierColliders.delete(id);
    }
  }

  private createRapierBox(box: StaticColliderBox): void {
    if (!this.world) return;
    const hx = Math.max(0.05, (box.maxX - box.minX) * 0.5);
    const hy = Math.max(0.05, (box.maxY - box.minY) * 0.5);
    const hz = Math.max(0.05, (box.maxZ - box.minZ) * 0.5);
    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz);
    const col = this.world.createCollider(desc);
    this.rapierColliders.set(box.id, col);
  }

  public isPositionClear(x: number, y: number, z: number, radius = 0.42): boolean {
    if (x < WORLD_MIN_BOUND || x > WORLD_MAX_BOUND || z < WORLD_MIN_BOUND || z > WORLD_MAX_BOUND) {
      return false;
    }
    const pad = radius + 0.15;
    const nearby = this.queryGridRegion(this.boxGrid, x - pad, x + pad, z - pad, z + pad);
    const rSq = radius * radius;
    for (let i = 0; i < nearby.length; i++) {
      const box = nearby[i];
      if (y + 1.65 > box.minY && y + 0.1 < box.maxY) {
        const cx = Math.max(box.minX, Math.min(x, box.maxX));
        const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
        const dx = x - cx;
        const dz = z - cz;
        if (dx * dx + dz * dz < rSq) {
          return false;
        }
      }
    }

    for (let i = 0; i < this.dynamicObstacles.length; i++) {
      const dyn = this.dynamicObstacles[i];
      if (y < dyn.maxY) {
        const dx = x - dyn.x;
        const dz = z - dyn.z;
        const comb = radius + dyn.radius;
        if (dx * dx + dz * dz < comb * comb) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Unsticks a saved/spawned coordinate if it overlaps any static wall, pole, tree, or vehicle.
   */
  public ensurePositionClear(
    x: number,
    y: number,
    z: number,
    fallback = { x: 0, y: 0, z: 12 }
  ): { x: number; y: number; z: number } {
    if (this.isPositionClear(x, y, z, 0.42)) {
      return { x, y, z };
    }
    for (let r = 1.0; r <= 9.6; r += 1.2) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const tx = x + Math.cos(ang) * r;
        const tz = z + Math.sin(ang) * r;
        if (this.isPositionClear(tx, y, tz, 0.45)) {
          return { x: tx, y, z: tz };
        }
      }
    }
    return fallback;
  }

  /**
   * Resolves swept multi-circle vehicle hull movement against:
   * - Khartoum perimeter boundaries
   * - Static colliders (Nile embankment, poles, trees, fuel pumps, repair bay, parked cars)
   * - Other drivable vehicles passed by VehicleController
   * - Dynamic traffic vehicles and patrolling street NPCs
   */
  public resolveVehicleHullMovement(
    currentX: number,
    currentZ: number,
    deltaX: number,
    deltaZ: number,
    yaw: number,
    halfLength: number,
    halfWidth: number,
    ignoreColliderId?: string,
    otherVehicles?: ReadonlyArray<{ id: string; x: number; z: number; radius: number }>
  ): VehicleHullMoveResult {
    const dist = Math.hypot(deltaX, deltaZ);
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / 0.25)));
    const stepX = deltaX / steps;
    const stepZ = deltaZ / steps;

    // 2 or 3 hull circles along local Z axis to accurately match oblong vehicle footprints
    const circleRadius = Math.max(0.26, Math.min(halfWidth * 0.96, halfLength * 0.46));
    const spanZ = Math.max(0, halfLength - circleRadius);
    const localZs = spanZ > 0.3 ? [-spanZ, 0, spanZ] : [0];
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    let x = currentX;
    let z = currentZ;
    let hitImpact = false;
    let hitDynamic = false;
    let normalX = 0;
    let normalZ = 0;

    for (let s = 0; s < steps; s++) {
      x += stepX;
      z += stepZ;

      const minWorldX = WORLD_MIN_BOUND + halfWidth;
      const maxWorldX = WORLD_MAX_BOUND - halfWidth;
      const minWorldZ = WORLD_MIN_BOUND + halfWidth;
      const maxWorldZ = WORLD_MAX_BOUND - halfWidth;

      if (x < minWorldX) {
        x = minWorldX;
        hitImpact = true;
        normalX = 1;
        normalZ = 0;
      } else if (x > maxWorldX) {
        x = maxWorldX;
        hitImpact = true;
        normalX = -1;
        normalZ = 0;
      }
      if (z < minWorldZ) {
        z = minWorldZ;
        hitImpact = true;
        normalX = 0;
        normalZ = 1;
      } else if (z > maxWorldZ) {
        z = maxWorldZ;
        hitImpact = true;
        normalX = 0;
        normalZ = -1;
      }

      const queryPad = halfLength + halfWidth + 0.6;
      const nearby = this.queryGridRegion(
        this.boxGrid,
        x - queryPad,
        x + queryPad,
        z - queryPad,
        z + queryPad
      );

      for (let c = 0; c < localZs.length; c++) {
        const lz = localZs[c];
        const cxWorld = x + sinY * lz;
        const czWorld = z + cosY * lz;
        const rSq = circleRadius * circleRadius;

        // 1. Static boxes
        for (let i = 0; i < nearby.length; i++) {
          const box = nearby[i];
          if (box.id === ignoreColliderId || box.maxY < 0.25) continue;
          const closestX = Math.max(box.minX, Math.min(cxWorld, box.maxX));
          const closestZ = Math.max(box.minZ, Math.min(czWorld, box.maxZ));
          const dx = cxWorld - closestX;
          const dz = czWorld - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < rSq) {
            hitImpact = true;
            const d = Math.sqrt(distSq);
            if (d > 0.0001) {
              const nx = dx / d;
              const nz = dz / d;
              const push = circleRadius - d;
              x += nx * push;
              z += nz * push;
              normalX = nx;
              normalZ = nz;
            } else {
              const penL = Math.abs(cxWorld - box.minX);
              const penR = Math.abs(box.maxX - cxWorld);
              const penF = Math.abs(czWorld - box.minZ);
              const penB = Math.abs(box.maxZ - czWorld);
              const m = Math.min(penL, penR, penF, penB);
              if (m === penL) {
                x = box.minX - circleRadius - sinY * lz;
                normalX = -1;
                normalZ = 0;
              } else if (m === penR) {
                x = box.maxX + circleRadius - sinY * lz;
                normalX = 1;
                normalZ = 0;
              } else if (m === penF) {
                z = box.minZ - circleRadius - cosY * lz;
                normalX = 0;
                normalZ = -1;
              } else {
                z = box.maxZ + circleRadius - cosY * lz;
                normalX = 0;
                normalZ = 1;
              }
            }
          }
        }

        // 2. Other spawned drivable/parked vehicles
        if (otherVehicles) {
          for (let i = 0; i < otherVehicles.length; i++) {
            const ov = otherVehicles[i];
            if (`veh_col_${ov.id}` === ignoreColliderId || ov.id === ignoreColliderId) continue;
            const dx = cxWorld - ov.x;
            const dz = czWorld - ov.z;
            const combined = circleRadius + ov.radius;
            const distSq = dx * dx + dz * dz;
            if (distSq < combined * combined) {
              hitImpact = true;
              const d = Math.sqrt(distSq);
              if (d > 0.0001) {
                const nx = dx / d;
                const nz = dz / d;
                const push = combined - d;
                x += nx * push;
                z += nz * push;
                normalX = nx;
                normalZ = nz;
              } else {
                x -= stepX;
                z -= stepZ;
              }
            }
          }
        }

        // 3. Dynamic NPC traffic cars & patrolling citizens
        for (let i = 0; i < this.dynamicObstacles.length; i++) {
          const dyn = this.dynamicObstacles[i];
          if (dyn.maxY < 0.25) continue;
          const dx = cxWorld - dyn.x;
          const dz = czWorld - dyn.z;
          const combined = circleRadius + dyn.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < combined * combined) {
            hitImpact = true;
            hitDynamic = true;
            const d = Math.sqrt(distSq);
            if (d > 0.0001) {
              const nx = dx / d;
              const nz = dz / d;
              const push = combined - d;
              x += nx * push;
              z += nz * push;
              normalX = nx;
              normalZ = nz;
            } else {
              x -= stepX;
              z -= stepZ;
            }
          }
        }
      }
    }

    return { x, z, hitImpact, normalX, normalZ, hitDynamic };
  }

  public resolveVehicleMovement(
    currentX: number,
    currentZ: number,
    desiredX: number,
    desiredZ: number,
    radius: number,
    ignoreColliderId?: string,
    otherVehicles?: { id: string; x: number; z: number; radius: number }[]
  ): { x: number; z: number; hitImpact: boolean } {
    const res = this.resolveVehicleHullMovement(
      currentX,
      currentZ,
      desiredX - currentX,
      desiredZ - currentZ,
      0,
      radius,
      radius,
      ignoreColliderId,
      otherVehicles
    );
    return { x: res.x, z: res.z, hitImpact: res.hitImpact };
  }

  public teleportPlayer(x: number, y: number, z: number): void {
    if (this.rapierReady && this.playerBody) {
      this.playerBody.setTranslation({ x, y: y + 0.9, z }, true);
      this.playerBody.setNextKinematicTranslation({ x, y: y + 0.9, z });
      this.world?.step();
    }
  }

  private findSupportY(x: number, y: number, z: number): number {
    let supportY = 0;
    for (let i = 0; i < this.floorSlabs.length; i++) {
      const slab = this.floorSlabs[i];
      if (
        x >= slab.minX - 0.1 &&
        x <= slab.maxX + 0.1 &&
        z >= slab.minZ - 0.1 &&
        z <= slab.maxZ + 0.1 &&
        y + 0.55 >= slab.maxY
      ) {
        if (slab.maxY > supportY) {
          supportY = slab.maxY;
        }
      }
    }
    return supportY;
  }

  /**
   * Moves the player by desiredDelta using velocity sub-stepping (MAX_STEP = 0.12m)
   * and continuously resolves overlaps even when the player is standing still so moving
   * traffic vehicles and street NPCs never clip through an idle player.
   */
  public moveCharacter(
    currentFeet: { x: number; y: number; z: number },
    desiredDelta: { x: number; y: number; z: number },
    playerRadius = PLAYER_COLLIDER_RADIUS
  ): { x: number; y: number; z: number; grounded: boolean } {
    let nextX = currentFeet.x;
    let nextY = currentFeet.y + desiredDelta.y;
    let nextZ = currentFeet.z;

    const stepTargetDx = desiredDelta.x;
    const stepTargetDz = desiredDelta.z;

    const horizDist = Math.hypot(stepTargetDx, stepTargetDz);
    const steps = Math.max(1, Math.min(8, Math.ceil(horizDist / 0.12)));
    const subDx = stepTargetDx / steps;
    const subDz = stepTargetDz / steps;
    const rSq = playerRadius * playerRadius;
    const pad = playerRadius + 0.4;

    for (let s = 0; s < steps; s++) {
      nextX = Math.max(WORLD_MIN_BOUND, Math.min(WORLD_MAX_BOUND, nextX + subDx));
      nextZ = Math.max(WORLD_MIN_BOUND, Math.min(WORLD_MAX_BOUND, nextZ + subDz));

      // Resolve XZ static colliders via spatial hash grid
      const nearby = this.queryGridRegion(
        this.boxGrid,
        nextX - pad,
        nextX + pad,
        nextZ - pad,
        nextZ + pad
      );
      for (let i = 0; i < nearby.length; i++) {
        const box = nearby[i];
        if (nextY + 1.65 > box.minY && nextY + 0.12 < box.maxY) {
          const closestX = Math.max(box.minX, Math.min(nextX, box.maxX));
          const closestZ = Math.max(box.minZ, Math.min(nextZ, box.maxZ));
          const dx = nextX - closestX;
          const dz = nextZ - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < rSq) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = playerRadius - dist;
              nextX += (dx / dist) * push;
              nextZ += (dz / dist) * push;
            } else {
              const leftPen = Math.abs(nextX - box.minX);
              const rightPen = Math.abs(box.maxX - nextX);
              const frontPen = Math.abs(nextZ - box.minZ);
              const backPen = Math.abs(box.maxZ - nextZ);
              const m = Math.min(leftPen, rightPen, frontPen, backPen);
              if (m === leftPen) nextX = box.minX - playerRadius;
              else if (m === rightPen) nextX = box.maxX + playerRadius;
              else if (m === frontPen) nextZ = box.minZ - playerRadius;
              else nextZ = box.maxZ + playerRadius;
            }
          }
        }
      }

      // Resolve dynamic NPC & traffic vehicle circle colliders (runs even when player is idle!)
      for (let i = 0; i < this.dynamicObstacles.length; i++) {
        const dyn = this.dynamicObstacles[i];
        if (nextY + 0.12 < dyn.maxY) {
          const dx = nextX - dyn.x;
          const dz = nextZ - dyn.z;
          const combined = playerRadius + dyn.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < combined * combined) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = combined - dist;
              nextX += (dx / dist) * push;
              nextZ += (dz / dist) * push;
            } else {
              nextZ += combined;
            }
          }
        }
      }
    }

    const supportY = this.findSupportY(nextX, currentFeet.y, nextZ);
    let grounded = false;
    if (nextY <= supportY || (desiredDelta.y <= 0.005 && nextY <= supportY + 0.045 && currentFeet.y <= supportY + 0.07)) {
      nextY = supportY;
      grounded = true;
    }

    if (
      this.rapierReady &&
      this.playerBody &&
      (horizDist > 1e-4 || Math.abs(nextY - currentFeet.y) > 1e-4)
    ) {
      this.playerBody.setTranslation({ x: nextX, y: nextY + 0.9, z: nextZ }, false);
    }

    return { x: nextX, y: nextY, z: nextZ, grounded };
  }

  /**
   * Multi-whisker raycast helper for Third-Person camera wall & ceiling avoidance (spatial-grid accelerated).
   */
  public raycastCameraObstacles(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDistance: number
  ): number {
    let minHit = maxDistance;
    const endX = origin.x + dir.x * maxDistance;
    const endZ = origin.z + dir.z * maxDistance;
    const minX = Math.min(origin.x, endX) - 0.65;
    const maxX = Math.max(origin.x, endX) + 0.65;
    const minZ = Math.min(origin.z, endZ) - 0.65;
    const maxZ = Math.max(origin.z, endZ) + 0.65;

    const candidates = this.queryGridRegion(this.rayGrid, minX, maxX, minZ, maxZ);
    if (candidates.length === 0) return minHit;

    // Build orthonormal tangent frame around camera ray direction for frustum corner whiskers
    const rightLen = Math.hypot(dir.z, dir.x);
    const rx = rightLen > 0.001 ? dir.z / rightLen : 1;
    const rz = rightLen > 0.001 ? -dir.x / rightLen : 0;
    const ux = -dir.y * rz;
    const uy = dir.z * rx - dir.x * rz;
    const uz = dir.y * rx;

    const rx16 = rx * 0.16;
    const rz16 = rz * 0.16;
    const ux14 = ux * 0.14;
    const uy14 = uy * 0.14;
    const uz14 = uz * 0.14;
    const rx12 = rx * 0.12;
    const rz12 = rz * 0.12;
    const ux11 = ux * 0.11;
    const uy11 = uy * 0.11;
    const uz11 = uz * 0.11;

    _whiskerOffsets[0] = 0; _whiskerOffsets[1] = 0; _whiskerOffsets[2] = 0;
    _whiskerOffsets[3] = rx16; _whiskerOffsets[4] = 0; _whiskerOffsets[5] = rz16;
    _whiskerOffsets[6] = -rx16; _whiskerOffsets[7] = 0; _whiskerOffsets[8] = -rz16;
    _whiskerOffsets[9] = ux14; _whiskerOffsets[10] = uy14; _whiskerOffsets[11] = uz14;
    _whiskerOffsets[12] = -ux14; _whiskerOffsets[13] = -uy14; _whiskerOffsets[14] = -uz14;
    _whiskerOffsets[15] = rx12 + ux11; _whiskerOffsets[16] = uy11; _whiskerOffsets[17] = rz12 + uz11;
    _whiskerOffsets[18] = -rx12 + ux11; _whiskerOffsets[19] = uy11; _whiskerOffsets[20] = -rz12 + uz11;
    _whiskerOffsets[21] = rx12 - ux11; _whiskerOffsets[22] = -uy11; _whiskerOffsets[23] = rz12 - uz11;
    _whiskerOffsets[24] = -rx12 - ux11; _whiskerOffsets[25] = -uy11; _whiskerOffsets[26] = -rz12 - uz11;

    for (let o = 0; o < 27; o += 3) {
      _rayOriginScratch.x = origin.x + _whiskerOffsets[o];
      _rayOriginScratch.y = origin.y + _whiskerOffsets[o + 1];
      _rayOriginScratch.z = origin.z + _whiskerOffsets[o + 2];
      for (let i = 0; i < candidates.length; i++) {
        const box = candidates[i];
        // Ignore hits if whisker origin starts slightly embedded inside the box itself
        if (
          _rayOriginScratch.x >= box.minX &&
          _rayOriginScratch.x <= box.maxX &&
          _rayOriginScratch.y >= box.minY &&
          _rayOriginScratch.y <= box.maxY &&
          _rayOriginScratch.z >= box.minZ &&
          _rayOriginScratch.z <= box.maxZ
        ) {
          continue;
        }
        const t = this.intersectRayBox(_rayOriginScratch, dir, box);
        if (t !== null && t > 0.02 && t < minHit) {
          minHit = t;
        }
      }
    }

    return minHit;
  }

  /**
   * Pushes camera safely outside any static obstacle AABBs and above floor height
   * so post-raycast vertical clamping or grazing wall angles can never clip into geometry.
   */
  public resolveCameraPosition(
    pivot: { x: number; y: number; z: number },
    camPos: { x: number; y: number; z: number },
    camRadius = 0.22
  ): void {
    const pad = camRadius + 0.25;
    const candidates = this.queryGridRegion(
      this.rayGrid,
      Math.min(pivot.x, camPos.x) - pad,
      Math.max(pivot.x, camPos.x) + pad,
      Math.min(pivot.z, camPos.z) - pad,
      Math.max(pivot.z, camPos.z) + pad
    );

    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < candidates.length; i++) {
        const box = candidates[i];
        const cx = Math.max(box.minX, Math.min(camPos.x, box.maxX));
        const cy = Math.max(box.minY, Math.min(camPos.y, box.maxY));
        const cz = Math.max(box.minZ, Math.min(camPos.z, box.maxZ));

        const dx = camPos.x - cx;
        const dy = camPos.y - cy;
        const dz = camPos.z - cz;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < camRadius * camRadius) {
          if (distSq > 1e-6) {
            const d = Math.sqrt(distSq);
            const push = camRadius - d;
            camPos.x += (dx / d) * push;
            camPos.y += (dy / d) * push;
            camPos.z += (dz / d) * push;
          } else {
            // Camera center is inside box: push toward pivot if pivot is outside, else nearest face
            const toPivotX = pivot.x - camPos.x;
            const toPivotY = pivot.y - camPos.y;
            const toPivotZ = pivot.z - camPos.z;
            const penMinX = Math.abs(camPos.x - box.minX);
            const penMaxX = Math.abs(box.maxX - camPos.x);
            const penMinY = Math.abs(camPos.y - box.minY);
            const penMaxY = Math.abs(box.maxY - camPos.y);
            const penMinZ = Math.abs(camPos.z - box.minZ);
            const penMaxZ = Math.abs(box.maxZ - camPos.z);

            const m = Math.min(penMinX, penMaxX, penMinY, penMaxY, penMinZ, penMaxZ);
            if (Math.hypot(toPivotX, toPivotY, toPivotZ) > 0.05) {
              // Step back along pivot-to-cam line until exiting the wall face facing pivot
              const invLen = 1 / Math.hypot(toPivotX, toPivotY, toPivotZ);
              camPos.x += toPivotX * invLen * (m + camRadius);
              camPos.y += toPivotY * invLen * (m + camRadius);
              camPos.z += toPivotZ * invLen * (m + camRadius);
            } else if (m === penMinX) camPos.x = box.minX - camRadius;
            else if (m === penMaxX) camPos.x = box.maxX + camRadius;
            else if (m === penMinY) camPos.y = box.minY - camRadius;
            else if (m === penMaxY) camPos.y = box.maxY + camRadius;
            else if (m === penMinZ) camPos.z = box.minZ - camRadius;
            else camPos.z = box.maxZ + camRadius;
          }
        }
      }

      // Enforce floor clearance after box push-out
      const supportY = this.findSupportY(camPos.x, camPos.y, camPos.z);
      const minFloorY = supportY + 0.24;
      if (camPos.y < minFloorY) {
        camPos.y = minFloorY;
      }
    }
  }

  public isPointInsideCameraObstacles(
    point: { x: number; y: number; z: number },
    margin = 0
  ): string | null {
    const pad = Math.max(0.05, margin + 0.1);
    const candidates = this.queryGridRegion(
      this.rayGrid,
      point.x - pad,
      point.x + pad,
      point.z - pad,
      point.z + pad
    );
    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (
        point.x > box.minX - margin &&
        point.x < box.maxX + margin &&
        point.y > box.minY - margin &&
        point.y < box.maxY + margin &&
        point.z > box.minZ - margin &&
        point.z < box.maxZ + margin
      ) {
        return box.id;
      }
    }
    return null;
  }

  private intersectRayBox(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  ): number | null {
    let tmin = -Infinity;
    let tmax = Infinity;

    if (Math.abs(dir.x) < 1e-6) {
      if (origin.x < box.minX || origin.x > box.maxX) return null;
    } else {
      let t1 = (box.minX - origin.x) / dir.x;
      let t2 = (box.maxX - origin.x) / dir.x;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (Math.abs(dir.y) < 1e-6) {
      if (origin.y < box.minY || origin.y > box.maxY) return null;
    } else {
      let t1 = (box.minY - origin.y) / dir.y;
      let t2 = (box.maxY - origin.y) / dir.y;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (Math.abs(dir.z) < 1e-6) {
      if (origin.z < box.minZ || origin.z > box.maxZ) return null;
    } else {
      let t1 = (box.minZ - origin.z) / dir.z;
      let t2 = (box.maxZ - origin.z) / dir.z;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    return tmin >= 0 ? tmin : tmax >= 0 ? tmax : null;
  }

  public dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.playerBody = null;
    this.playerCollider = null;
    this.controller = null;
    this.staticBoxes = [];
    this.rayObstacles = [];
    this.dynamicObstacles = [];
    this.boxEntries.clear();
    this.rayEntries.clear();
    this.boxGrid.clear();
    this.rayGrid.clear();
    this.rapierReady = false;
  }
}
