import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PolyWorldManifest, UNIFIED_WORLD_SCALE } from '../../types/poly';
import { SeatPostureType, VehicleModelSpec } from '../../types/vehicle';
import { createContactShadowMesh } from '../character/HumanoidRigHelper';

export interface BuiltVehicleRig {
  root: THREE.Group;
  bodyTiltGroup: THREE.Group;
  steeringControl: THREE.Object3D;
  frontSteerPivots: THREE.Group[];
  wheelSpinMeshes: THREE.Object3D[];
  busDoorPivot?: THREE.Group;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightGlowMesh: THREE.Mesh | null;
  contactShadow: THREE.Mesh;
}

// ==================== SHARED & POOLED MATERIALS (Minimal VRAM on 4GB phones) ====================
const PAINT_MAT_POOL = new Map<string, THREE.MeshStandardMaterial>();
function getPooledStandardMat(
  color: string,
  roughness = 0.38,
  metalness = 0.25
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let mat = PAINT_MAT_POOL.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mat.userData.__sharedCached = true;
    PAINT_MAT_POOL.set(key, mat);
  }
  return mat;
}

const SHARED_TIRE_MAT = new THREE.MeshStandardMaterial({
  color: '#17171a',
  roughness: 0.86,
  metalness: 0.06,
});
const SHARED_RIM_MAT = new THREE.MeshStandardMaterial({
  color: '#d4d4d8',
  roughness: 0.28,
  metalness: 0.78,
});
const SHARED_CHROME_MAT = new THREE.MeshStandardMaterial({
  color: '#e5e7eb',
  roughness: 0.18,
  metalness: 0.88,
});
const SHARED_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: '#1f2937',
  roughness: 0.68,
  metalness: 0.25,
});
const SHARED_SEAT_MAT = new THREE.MeshStandardMaterial({
  color: '#27272a',
  roughness: 0.86,
  metalness: 0.05,
});
const SHARED_DASH_MAT = new THREE.MeshStandardMaterial({
  color: '#111827',
  roughness: 0.75,
  metalness: 0.15,
});
const SHARED_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: '#bae6fd',
  roughness: 0.08,
  metalness: 0.15,
  transparent: true,
  opacity: 0.27,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const SHARED_WOOD_MAT = new THREE.MeshStandardMaterial({
  color: '#78350f',
  roughness: 0.85,
  metalness: 0.05,
});
const SHARED_BEAM_MAT = new THREE.MeshBasicMaterial({
  color: '#fff4c2',
  transparent: true,
  opacity: 0.14,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const SHARED_TAXI_SIGN_MAT = new THREE.MeshStandardMaterial({
  color: '#fef08a',
  emissive: '#facc15',
  emissiveIntensity: 0.75,
  roughness: 0.3,
});
const SHARED_BEACON_RED_MAT = new THREE.MeshStandardMaterial({
  color: '#ef4444',
  emissive: '#ef4444',
  emissiveIntensity: 1.5,
});
const SHARED_BEACON_BLUE_MAT = new THREE.MeshStandardMaterial({
  color: '#3b82f6',
  emissive: '#3b82f6',
  emissiveIntensity: 1.5,
});

for (const m of [
  SHARED_TIRE_MAT,
  SHARED_RIM_MAT,
  SHARED_CHROME_MAT,
  SHARED_TRIM_MAT,
  SHARED_SEAT_MAT,
  SHARED_DASH_MAT,
  SHARED_GLASS_MAT,
  SHARED_WOOD_MAT,
  SHARED_BEAM_MAT,
  SHARED_TAXI_SIGN_MAT,
  SHARED_BEACON_RED_MAT,
  SHARED_BEACON_BLUE_MAT,
]) {
  m.userData.__sharedCached = true;
}

// ==================== SHARED CACHED GEOMETRIES ====================
const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const HEADLIGHT_SPHERE_GEO = new THREE.SphereGeometry(0.075, 10, 8);
const TAILLIGHT_SPHERE_GEO = new THREE.SphereGeometry(0.07, 10, 8);
const STEER_COLUMN_GEO = new THREE.CylinderGeometry(0.024, 0.03, 0.26, 8);
const STEER_RING_GEO = new THREE.TorusGeometry(0.155, 0.022, 8, 16);
const BEAM_CONE_GEO = (() => {
  const g = new THREE.ConeGeometry(1.55, 5.2, 12, 1, true);
  g.rotateX(Math.PI / 2);
  return g;
})();
for (const g of [
  UNIT_BOX_GEO,
  UNIT_CYL_GEO,
  HEADLIGHT_SPHERE_GEO,
  TAILLIGHT_SPHERE_GEO,
  STEER_COLUMN_GEO,
  STEER_RING_GEO,
  BEAM_CONE_GEO,
]) {
  g.userData.__sharedCached = true;
}

const TIRE_GEO_CACHE = new Map<string, THREE.BufferGeometry>();
const RIM_GEO_CACHE = new Map<string, THREE.BufferGeometry>();
const SCULPTED_SHELL_CACHE = new Map<string, THREE.BufferGeometry>();

type StaticMatSlot =
  | 'primary'
  | 'secondary'
  | 'trim'
  | 'chrome'
  | 'seat'
  | 'dash'
  | 'glass'
  | 'wood'
  | 'taxi'
  | 'beacon_red'
  | 'beacon_blue';

interface StaticPartBatch {
  slot: StaticMatSlot;
  castShadow: boolean;
  receiveShadow: boolean;
  geometry: THREE.BufferGeometry;
}

const VEHICLE_STATIC_BATCH_CACHE = new Map<string, StaticPartBatch[]>();

const _batchPos = new THREE.Vector3();
const _batchEuler = new THREE.Euler();
const _batchQuat = new THREE.Quaternion();
const _batchScale = new THREE.Vector3();
const _batchMat4 = new THREE.Matrix4();

function mergeGeos(geos: THREE.BufferGeometry[], disposeInputs = true): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const clean = g.index ? g.toNonIndexed() : g.clone();
    if (!clean.attributes.normal) clean.computeVertexNormals();
    if (!clean.attributes.uv) {
      const c = clean.attributes.position.count;
      clean.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c * 2), 2));
    }
    for (const k of Object.keys(clean.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        clean.deleteAttribute(k);
      }
    }
    return clean;
  });
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (disposeInputs) {
    geos.forEach((g) => g.dispose());
  }
  if (!merged) return UNIT_BOX_GEO;
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

function resolveMaterialSlot(
  mat: THREE.Material,
  primaryMat: THREE.Material,
  secondaryMat: THREE.Material
): StaticMatSlot | null {
  if (mat === primaryMat) return 'primary';
  if (mat === secondaryMat) return 'secondary';
  if (mat === SHARED_TRIM_MAT) return 'trim';
  if (mat === SHARED_CHROME_MAT) return 'chrome';
  if (mat === SHARED_SEAT_MAT) return 'seat';
  if (mat === SHARED_DASH_MAT) return 'dash';
  if (mat === SHARED_GLASS_MAT) return 'glass';
  if (mat === SHARED_WOOD_MAT) return 'wood';
  if (mat === SHARED_TAXI_SIGN_MAT) return 'taxi';
  if (mat === SHARED_BEACON_RED_MAT) return 'beacon_red';
  if (mat === SHARED_BEACON_BLUE_MAT) return 'beacon_blue';
  return null;
}

function getSlotMaterial(
  slot: StaticMatSlot,
  primaryMat: THREE.Material,
  secondaryMat: THREE.Material
): THREE.Material {
  switch (slot) {
    case 'primary':
      return primaryMat;
    case 'secondary':
      return secondaryMat;
    case 'trim':
      return SHARED_TRIM_MAT;
    case 'chrome':
      return SHARED_CHROME_MAT;
    case 'seat':
      return SHARED_SEAT_MAT;
    case 'dash':
      return SHARED_DASH_MAT;
    case 'glass':
      return SHARED_GLASS_MAT;
    case 'wood':
      return SHARED_WOOD_MAT;
    case 'taxi':
      return SHARED_TAXI_SIGN_MAT;
    case 'beacon_red':
      return SHARED_BEACON_RED_MAT;
    case 'beacon_blue':
      return SHARED_BEACON_BLUE_MAT;
  }
}

/**
 * Collapses all static sub-meshes added directly to `bodyTiltGroup` into one merged BufferGeometry
 * per (materialSlot, castShadow) bucket and caches it by `modelId`.
 */
function batchVehicleStaticParts(
  modelId: string,
  bodyTiltGroup: THREE.Group,
  primaryMat: THREE.Material,
  secondaryMat: THREE.Material
): void {
  let cached = VEHICLE_STATIC_BATCH_CACHE.get(modelId);
  const toRemove: THREE.Object3D[] = [];

  for (let i = 0; i < bodyTiltGroup.children.length; i++) {
    const child = bodyTiltGroup.children[i] as THREE.Mesh;
    if (!child.isMesh) continue;
    const mat = child.material as THREE.Material;
    const slot = resolveMaterialSlot(mat, primaryMat, secondaryMat);
    if (slot) {
      toRemove.push(child);
    }
  }

  if (!cached) {
    const buckets = new Map<
      string,
      { slot: StaticMatSlot; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[] }
    >();

    for (let i = 0; i < toRemove.length; i++) {
      const m = toRemove[i] as THREE.Mesh;
      const slot = resolveMaterialSlot(m.material as THREE.Material, primaryMat, secondaryMat)!;
      const key = `${slot}|${m.castShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          slot,
          castShadow: m.castShadow,
          receiveShadow: m.receiveShadow,
          geos: [],
        };
        buckets.set(key, bucket);
      }
      _batchPos.copy(m.position);
      _batchEuler.copy(m.rotation);
      _batchQuat.setFromEuler(_batchEuler);
      _batchScale.copy(m.scale);
      _batchMat4.compose(_batchPos, _batchQuat, _batchScale);

      const cloned = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      cloned.applyMatrix4(_batchMat4);
      bucket.geos.push(cloned);
    }

    cached = [];
    for (const bucket of buckets.values()) {
      const merged = mergeGeos(bucket.geos, true);
      merged.userData.__sharedCached = true;
      cached.push({
        slot: bucket.slot,
        castShadow: bucket.castShadow,
        receiveShadow: bucket.receiveShadow,
        geometry: merged,
      });
    }
    VEHICLE_STATIC_BATCH_CACHE.set(modelId, cached);
  }

  for (let i = 0; i < toRemove.length; i++) {
    bodyTiltGroup.remove(toRemove[i]);
  }
  for (let i = 0; i < cached.length; i++) {
    const part = cached[i];
    const mesh = new THREE.Mesh(
      part.geometry,
      getSlotMaterial(part.slot, primaryMat, secondaryMat)
    );
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    bodyTiltGroup.add(mesh);
  }
}

/**
 * Helper to extrude a 2D silhouette defined in (z, y) coordinates along the X axis
 * centered cleanly at X = 0!
 */
function buildCenteredExtrudeProfile(
  key: string,
  pointsZY: [number, number][],
  widthX: number,
  bevelSize = 0.035
): THREE.BufferGeometry {
  const fullKey = `${key}_${widthX.toFixed(3)}_${bevelSize.toFixed(3)}`;
  const cached = SCULPTED_SHELL_CACHE.get(fullKey);
  if (cached) return cached;

  const shape = new THREE.Shape();
  shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) {
    shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
  }
  shape.closePath();

  const depth = Math.max(0.04, widthX - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0.002,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });

  // ExtrudeGeometry puts shape (X_shape, Y_shape) onto (X, Y) and extrudes along +Z.
  // Rotate +PI/2 around Y so shape X (= z) maps onto +Z (wait: rotationY(-PI/2) maps +X -> +Z, +Z -> -X).
  geo.rotateY(-Math.PI / 2);
  geo.translate(depth * 0.5, 0, 0);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  geo.userData.__sharedCached = true;
  SCULPTED_SHELL_CACHE.set(fullKey, geo);
  return geo;
}

function getTireGeo(radius: number, width: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${width.toFixed(3)}`;
  let g = TIRE_GEO_CACHE.get(key);
  if (!g) {
    const barrel = new THREE.CylinderGeometry(radius, radius, width * 0.86, 16);
    barrel.rotateZ(Math.PI * 0.5);
    const tread = new THREE.CylinderGeometry(radius * 1.015, radius * 1.015, width * 0.62, 16);
    tread.rotateZ(Math.PI * 0.5);
    g = mergeGeos([barrel, tread]);
    g.userData.__sharedCached = true;
    TIRE_GEO_CACHE.set(key, g);
  }
  return g;
}

function getRimGeo(radius: number, width: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${width.toFixed(3)}`;
  let g = RIM_GEO_CACHE.get(key);
  if (!g) {
    const parts: THREE.BufferGeometry[] = [];
    const hub = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.02, 10);
    hub.rotateZ(Math.PI * 0.5);
    parts.push(hub);

    const rimRing = new THREE.CylinderGeometry(radius * 0.59, radius * 0.59, width + 0.008, 14);
    rimRing.rotateZ(Math.PI * 0.5);
    parts.push(rimRing);

    // 5 crisp alloy spokes protruding outward so wheel spin is unmistakably visible
    const spokeLen = radius * 0.52;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.BoxGeometry(width + 0.024, spokeLen, Math.max(0.03, radius * 0.14));
      sp.rotateX(a);
      sp.translate(0, Math.cos(a) * spokeLen * 0.5, Math.sin(a) * spokeLen * 0.5);
      parts.push(sp);
    }

    g = mergeGeos(parts);
    g.userData.__sharedCached = true;
    RIM_GEO_CACHE.set(key, g);
  }
  return g;
}

function addStaticMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
  castShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  if (rx !== 0 || ry !== 0 || rz !== 0) m.rotation.set(rx, ry, rz);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  parent.add(m);
  return m;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  rx = 0
): THREE.Mesh {
  return addStaticMesh(parent, UNIT_BOX_GEO, mat, x, y, z, w, h, d, rx, 0, 0, castShadow);
}

function createWheelAssembly(
  radius: number,
  width: number,
  x: number,
  z: number,
  isFront: boolean,
  bodyTiltGroup: THREE.Group,
  frontSteerPivots: THREE.Group[],
  wheelSpinMeshes: THREE.Object3D[]
): void {
  const steerPivot = new THREE.Group();
  steerPivot.name = isFront ? 'FrontWheelSteerPivot' : 'RearWheelPivot';
  steerPivot.position.set(x, radius, z);
  bodyTiltGroup.add(steerPivot);

  const spinPivot = new THREE.Group();
  spinPivot.name = 'WheelSpinPivot';
  steerPivot.add(spinPivot);

  const tire = new THREE.Mesh(getTireGeo(radius, width), SHARED_TIRE_MAT);
  tire.castShadow = true;
  tire.updateMatrix();
  tire.matrixAutoUpdate = false;
  spinPivot.add(tire);

  const rim = new THREE.Mesh(getRimGeo(radius, width), SHARED_RIM_MAT);
  rim.updateMatrix();
  rim.matrixAutoUpdate = false;
  spinPivot.add(rim);

  wheelSpinMeshes.push(spinPivot);
  if (isFront) {
    frontSteerPivots.push(steerPivot);
  }
}

function addSeatMesh(
  parent: THREE.Object3D,
  x: number,
  seatBaseY: number,
  z: number,
  width = 0.45,
  mat: THREE.Material = SHARED_SEAT_MAT
): void {
  addBox(parent, width, 0.1, 0.44, x, seatBaseY + 0.22, z + 0.04, mat, false);
  addBox(parent, width * 0.92, 0.54, 0.09, x, seatBaseY + 0.52, z - 0.16, mat, false, -0.14);
  addBox(parent, width * 0.46, 0.15, 0.07, x, seatBaseY + 0.83, z - 0.21, mat, false, -0.1);
}

/**
 * VehicleBuilder:
 * 100% local sculpted 3D vehicles built with cached beveled ExtrudeGeometry silhouettes,
 * 5-spoke spinning alloy wheels, open hollow cabins matched to `spec.seats`,
 * and pooled StandardMaterials for crisp visuals and low RAM overhead on 4GB devices.
 */
export class VehicleBuilder {
  public static async preloadFromManifest(_manifest: PolyWorldManifest): Promise<void> {
    return Promise.resolve();
  }

  public static build(
    spec: VehicleModelSpec,
    primaryColor?: string,
    secondaryColor?: string
  ): BuiltVehicleRig {
    const primary = primaryColor || spec.defaultColors.primary;
    const secondary = secondaryColor || spec.defaultColors.secondary;

    const primaryMat = getPooledStandardMat(primary, 0.34, 0.3);
    const secondaryMat = getPooledStandardMat(secondary, 0.46, 0.18);

    const root = new THREE.Group();
    root.name = `Vehicle_${spec.modelId}`;

    const W = spec.dimensions.width;
    const H = spec.dimensions.height;
    const L = spec.dimensions.length;

    const contactShadow = createContactShadowMesh(W * 0.58, L * 0.55);
    root.add(contactShadow);

    const bodyTiltGroup = new THREE.Group();
    root.add(bodyTiltGroup);

    // Per-vehicle light materials so headlights & brake lights toggle per vehicle independently
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fff9e6',
      emissive: '#ffe49e',
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    const brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      emissive: '#ef4444',
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });

    const frontSteerPivots: THREE.Group[] = [];
    const wheelSpinMeshes: THREE.Object3D[] = [];
    const steeringControl = new THREE.Group();
    steeringControl.name = 'SteeringControlPivot';

    const driverSeat = spec.seats.find((s) => s.role === 'driver') ?? spec.seats[0];
    const driverPose: SeatPostureType = driverSeat?.sitPose ?? 'car_driver';
    const isTwoWheeler = spec.modelId === 'moto_street' || spec.modelId === 'bike_city';
    const isRickshaw = spec.category === 'rickshaw';
    const isBus =
      spec.category === 'bus' ||
      spec.modelId === 'service_ambulance' ||
      spec.modelId === 'truck_cargo';

    let busDoorPivot: THREE.Group | undefined;

    if (isTwoWheeler) {
      this.buildTwoWheeler(
        spec,
        primaryMat,
        secondaryMat,
        bodyTiltGroup,
        steeringControl,
        frontSteerPivots,
        wheelSpinMeshes
      );
    } else if (isRickshaw) {
      this.buildRickshaw(
        spec,
        primaryMat,
        secondaryMat,
        bodyTiltGroup,
        frontSteerPivots,
        wheelSpinMeshes
      );
    } else if (isBus) {
      busDoorPivot = this.buildBusOrHeavyVehicle(
        spec,
        primaryMat,
        secondaryMat,
        bodyTiltGroup,
        frontSteerPivots,
        wheelSpinMeshes
      );
    } else {
      this.buildCarOrPickup(
        spec,
        primaryMat,
        secondaryMat,
        bodyTiltGroup,
        frontSteerPivots,
        wheelSpinMeshes
      );
    }

    if (!isTwoWheeler && driverPose === 'car_driver') {
      const steerX = driverSeat.localOffset.x;
      const steerY = driverSeat.localOffset.y + 0.64;
      const steerZ = driverSeat.localOffset.z + 0.44;
      steeringControl.position.set(steerX, steerY, steerZ);

      const column = new THREE.Mesh(STEER_COLUMN_GEO, SHARED_TRIM_MAT);
      column.rotation.x = Math.PI * 0.34;
      column.position.set(0, -0.06, 0.08);
      steeringControl.add(column);

      const wheelRing = new THREE.Mesh(STEER_RING_GEO, SHARED_TRIM_MAT);
      wheelRing.rotation.x = Math.PI * 0.34;
      steeringControl.add(wheelRing);

      const spoke = new THREE.Mesh(UNIT_BOX_GEO, SHARED_CHROME_MAT);
      spoke.scale.set(0.28, 0.022, 0.025);
      spoke.rotation.x = Math.PI * 0.34;
      steeringControl.add(spoke);

      bodyTiltGroup.add(steeringControl);
    }

    const xOffsets =
      isTwoWheeler || isRickshaw
        ? isTwoWheeler
          ? [0]
          : [-W * 0.34, W * 0.34]
        : [-W * 0.35, W * 0.35];
    const lightY = isTwoWheeler ? 0.82 : isRickshaw ? 0.64 : Math.min(0.84, H * 0.38);

    for (const sx of xOffsets) {
      addStaticMesh(
        bodyTiltGroup,
        HEADLIGHT_SPHERE_GEO,
        headlightMat,
        sx,
        lightY,
        L * 0.485,
        1.15,
        0.85,
        0.8,
        0,
        0,
        0,
        false
      );
    }

    const tailOffsets = isTwoWheeler ? [0] : [-W * 0.35, W * 0.35];
    for (const sx of tailOffsets) {
      addStaticMesh(
        bodyTiltGroup,
        TAILLIGHT_SPHERE_GEO,
        brakeLightMat,
        sx,
        lightY + 0.04,
        -L * 0.485,
        1.2,
        0.8,
        0.7,
        0,
        0,
        0,
        false
      );
    }

    const headlightGlowMesh = new THREE.Mesh(BEAM_CONE_GEO, SHARED_BEAM_MAT);
    headlightGlowMesh.position.set(0, 0.52, L * 0.5 + 2.6);
    headlightGlowMesh.visible = false;
    headlightGlowMesh.updateMatrix();
    headlightGlowMesh.matrixAutoUpdate = false;
    bodyTiltGroup.add(headlightGlowMesh);

    batchVehicleStaticParts(spec.modelId, bodyTiltGroup, primaryMat, secondaryMat);

    return {
      root,
      bodyTiltGroup,
      steeringControl,
      frontSteerPivots,
      wheelSpinMeshes,
      busDoorPivot,
      brakeLightMat,
      headlightMat,
      headlightGlowMesh,
      contactShadow,
    };
  }

  private static buildCarOrPickup(
    spec: VehicleModelSpec,
    primaryMat: THREE.Material,
    secondaryMat: THREE.Material,
    bodyTiltGroup: THREE.Group,
    frontSteerPivots: THREE.Group[],
    wheelSpinMeshes: THREE.Object3D[]
  ): void {
    const W = spec.dimensions.width;
    const H = spec.dimensions.height;
    const L = spec.dimensions.length;
    const wr = spec.physics.wheelRadius;
    const isPickup = spec.modelId === 'car_commercial';
    const isSuv = spec.modelId === 'car_suv';
    const isTaxi = spec.modelId === 'car_taxi';

    const driverSeat = spec.seats[0];
    const floorTopY = Math.max(0.14, driverSeat.localOffset.y - 0.1);
    const beltY = floorTopY + 0.62;
    const roofY = H + 0.02;
    const pillarH = roofY - beltY;

    // 1. Floor Pan + Front/Rear Chrome/Trim Bumpers + Exhaust
    addBox(bodyTiltGroup, W * 0.92, 0.12, L * 0.92, 0, floorTopY - 0.05, 0, SHARED_TRIM_MAT);
    addBox(bodyTiltGroup, W * 0.96, 0.17, 0.14, 0, floorTopY + 0.09, L * 0.485, SHARED_TRIM_MAT);
    addBox(bodyTiltGroup, W * 0.96, 0.17, 0.14, 0, floorTopY + 0.09, -L * 0.485, SHARED_TRIM_MAT);
    addStaticMesh(
      bodyTiltGroup,
      UNIT_CYL_GEO,
      SHARED_CHROME_MAT,
      -W * 0.28,
      floorTopY - 0.02,
      -L * 0.5,
      0.06,
      0.18,
      0.06,
      Math.PI / 2,
      0,
      0,
      false
    );

    // 2. Sculpted Sloped Hood Profile (ExtrudeGeometry) + Recessed Grille
    const hoodLen = L * 0.27;
    const cabinFrontZ = L * 0.5 - hoodLen - 0.04;
    const noseZ = L * 0.48;
    const hoodGeo = buildCenteredExtrudeProfile(
      `car_hood_${spec.modelId}`,
      [
        [cabinFrontZ, floorTopY + 0.02],
        [cabinFrontZ, beltY + 0.02],
        [noseZ - 0.08, beltY - 0.09],
        [noseZ, beltY - 0.18],
        [noseZ, floorTopY + 0.05],
      ],
      W * 0.93,
      0.045
    );
    addStaticMesh(bodyTiltGroup, hoodGeo, primaryMat, 0, 0, 0);

    // Grille + license plate
    addBox(bodyTiltGroup, W * 0.54, 0.19, 0.05, 0, floorTopY + 0.34, noseZ + 0.015, secondaryMat);
    addBox(bodyTiltGroup, W * 0.5, 0.04, 0.06, 0, floorTopY + 0.34, noseZ + 0.02, SHARED_CHROME_MAT, false);

    // 3. Sculpted Open Lower Side Panels & Fender Flares (leaves interior hollow!)
    const cabinBackZ = isPickup ? -0.15 : isSuv ? -L * 0.44 : -L * 0.32;
    const cabinLen = cabinFrontZ - cabinBackZ;
    const cabinCenterZ = (cabinFrontZ + cabinBackZ) * 0.5;
    const doorH = beltY - floorTopY;
    const doorY = floorTopY + doorH * 0.5;

    for (const sx of [-1, 1]) {
      const sideX = sx * W * 0.465;
      addBox(bodyTiltGroup, 0.08, doorH, cabinLen, sideX, doorY, cabinCenterZ, primaryMat);
      addBox(bodyTiltGroup, 0.095, 0.08, L * 0.72, sideX, doorY + 0.06, 0, secondaryMat, false);
      // Wheel-arch brow accents
      for (const az of [L * 0.33, -L * 0.33]) {
        addBox(bodyTiltGroup, 0.095, 0.08, wr * 1.6, sideX, wr * 1.92, az, SHARED_TRIM_MAT, false);
      }
      // Side Mirrors mounted cleanly at base of A-pillar
      addBox(
        bodyTiltGroup,
        0.14,
        0.09,
        0.12,
        sx * (W * 0.51),
        beltY + 0.08,
        cabinFrontZ - 0.1,
        primaryMat,
        false
      );
    }

    // 4. Sculpted Rear Deck / Pickup Bed
    const rearLen = cabinBackZ - -L * 0.48;
    if (rearLen > 0.25) {
      const rearZ = (cabinBackZ + -L * 0.48) * 0.5;
      if (isPickup) {
        addBox(bodyTiltGroup, W * 0.94, 0.08, rearLen, 0, floorTopY + 0.04, rearZ, SHARED_TRIM_MAT);
        addBox(bodyTiltGroup, 0.09, doorH * 0.92, rearLen, W * 0.46, doorY, rearZ, primaryMat);
        addBox(bodyTiltGroup, 0.09, doorH * 0.92, rearLen, -W * 0.46, doorY, rearZ, primaryMat);
        addBox(bodyTiltGroup, W * 0.94, doorH * 0.92, 0.09, 0, doorY, -L * 0.47, primaryMat);
        // Pickup tubular rollbar
        addBox(bodyTiltGroup, W * 0.86, 0.06, 0.06, 0, roofY - 0.05, cabinBackZ - 0.08, SHARED_CHROME_MAT);
      } else {
        const tailGeo = buildCenteredExtrudeProfile(
          `car_tail_${spec.modelId}`,
          [
            [-L * 0.48, floorTopY + 0.04],
            [-L * 0.48, beltY - 0.08],
            [cabinBackZ, beltY + 0.02],
            [cabinBackZ, floorTopY + 0.04],
          ],
          W * 0.93,
          0.04
        );
        addStaticMesh(bodyTiltGroup, tailGeo, primaryMat, 0, 0, 0);
      }
    }

    // 5. Interior Dashboard & Sculpted Seats
    addBox(bodyTiltGroup, W * 0.86, 0.26, 0.34, 0, beltY - 0.06, cabinFrontZ - 0.18, SHARED_DASH_MAT, false);
    for (const seat of spec.seats) {
      addSeatMesh(bodyTiltGroup, seat.localOffset.x, seat.localOffset.y, seat.localOffset.z, 0.45);
    }

    // 6. Sculpted Roof Cap, Sloped Pillars & Transparent Glass
    const roofZ0 = cabinBackZ + (isPickup ? 0.04 : 0.18);
    const roofZ1 = cabinFrontZ - 0.28;
    const roofLen = Math.max(0.9, roofZ1 - roofZ0);
    const roofCenterZ = (roofZ0 + roofZ1) * 0.5;

    const roofGeo = buildCenteredExtrudeProfile(
      `car_roof_${spec.modelId}`,
      [
        [roofZ0 - 0.04, roofY - 0.04],
        [roofZ0 + 0.06, roofY + 0.04],
        [roofZ1 - 0.06, roofY + 0.04],
        [roofZ1 + 0.04, roofY - 0.04],
      ],
      W * 0.88,
      0.035
    );
    addStaticMesh(bodyTiltGroup, roofGeo, primaryMat, 0, 0, 0);

    if (isSuv) {
      for (const sx of [-0.34, 0.34]) {
        addBox(bodyTiltGroup, 0.05, 0.05, roofLen * 0.82, sx, roofY + 0.06, roofCenterZ, SHARED_TRIM_MAT, false);
      }
    }

    const pillarY = beltY + pillarH * 0.5;
    for (const sx of [-1, 1]) {
      const px = sx * (W * 0.435);
      addBox(bodyTiltGroup, 0.065, pillarH * 1.08, 0.075, px, pillarY, (cabinFrontZ + roofZ1) * 0.5, primaryMat, true, -0.38);
      addBox(bodyTiltGroup, 0.065, pillarH, 0.08, px, pillarY, (roofZ0 + roofZ1) * 0.52, primaryMat);
      addBox(
        bodyTiltGroup,
        0.075,
        pillarH * 1.03,
        0.1,
        px,
        pillarY,
        (cabinBackZ + roofZ0) * 0.5,
        primaryMat,
        true,
        isPickup || isSuv ? 0.08 : 0.28
      );
      addBox(bodyTiltGroup, 0.018, pillarH * 0.88, roofLen * 0.94, px, pillarY, roofCenterZ, SHARED_GLASS_MAT, false);
    }

    const wsAngle = -0.4;
    const wsH = pillarH / Math.cos(Math.abs(wsAngle));
    addBox(bodyTiltGroup, W * 0.84, wsH, 0.02, 0, pillarY, (cabinFrontZ + roofZ1) * 0.5, SHARED_GLASS_MAT, false, wsAngle);
    const rwAngle = isPickup ? 0.06 : 0.3;
    addBox(bodyTiltGroup, W * 0.82, pillarH * 0.96, 0.02, 0, pillarY, (cabinBackZ + roofZ0) * 0.5, SHARED_GLASS_MAT, false, rwAngle);

    if (isTaxi) {
      addBox(bodyTiltGroup, 0.44, 0.14, 0.2, 0, roofY + 0.1, roofCenterZ + 0.25, SHARED_TAXI_SIGN_MAT);
    }

    // 7. 4 Alloy Wheels
    const trackX = W * 0.45;
    const frontAxleZ = L * 0.33;
    const rearAxleZ = -L * 0.33;
    createWheelAssembly(wr, 0.22, trackX, frontAxleZ, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.22, -trackX, frontAxleZ, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.22, trackX, rearAxleZ, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.22, -trackX, rearAxleZ, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
  }

  private static buildRickshaw(
    spec: VehicleModelSpec,
    primaryMat: THREE.Material,
    secondaryMat: THREE.Material,
    bodyTiltGroup: THREE.Group,
    frontSteerPivots: THREE.Group[],
    wheelSpinMeshes: THREE.Object3D[]
  ): void {
    const W = spec.dimensions.width;
    const H = spec.dimensions.height;
    const L = spec.dimensions.length;
    const wr = spec.physics.wheelRadius;
    const isCargo = spec.modelId === 'raksha_cargo';
    const isVip = spec.modelId === 'raksha_vip';

    const driverSeat = spec.seats[0];
    const floorTopY = Math.max(0.22, driverSeat.localOffset.y - 0.1);
    const roofY = H - 0.04;

    // Platform floor
    addBox(bodyTiltGroup, W * 0.88, 0.09, L * 0.86, 0, floorTopY - 0.045, -0.04, SHARED_TRIM_MAT);

    // Sculpted Curved Front Tuk-Tuk Shield & Mudguard
    const fairingGeo = buildCenteredExtrudeProfile(
      `raksha_nose_${spec.modelId}`,
      [
        [L * 0.28, floorTopY],
        [L * 0.25, floorTopY + 0.72],
        [L * 0.44, floorTopY + 0.56],
        [L * 0.48, floorTopY + 0.14],
        [L * 0.38, floorTopY],
      ],
      W * 0.76,
      0.05
    );
    addStaticMesh(bodyTiltGroup, fairingGeo, primaryMat, 0, 0, 0);

    // Curved front wheel fender
    const fenderGeo = buildCenteredExtrudeProfile(
      'raksha_fender',
      [
        [L * 0.3, wr * 1.4],
        [L * 0.39, wr * 1.72],
        [L * 0.48, wr * 1.45],
        [L * 0.46, wr * 1.28],
        [L * 0.32, wr * 1.25],
      ],
      0.24,
      0.02
    );
    addStaticMesh(bodyTiltGroup, fenderGeo, primaryMat, 0, 0, 0);

    for (const seat of spec.seats) {
      addSeatMesh(
        bodyTiltGroup,
        seat.localOffset.x,
        seat.localOffset.y,
        seat.localOffset.z,
        seat.role === 'driver' ? 0.42 : 0.44
      );
    }

    if (isCargo) {
      const canopyGeo = buildCenteredExtrudeProfile(
        'raksha_cargo_canopy',
        [
          [-0.02, roofY - 0.04],
          [0.12, roofY + 0.04],
          [0.88, roofY + 0.04],
          [0.98, roofY - 0.05],
        ],
        W * 0.88,
        0.025
      );
      addStaticMesh(bodyTiltGroup, canopyGeo, secondaryMat, 0, 0, 0);

      for (const sx of [-1, 1]) {
        addBox(bodyTiltGroup, 0.045, roofY - floorTopY, 0.045, sx * W * 0.41, (roofY + floorTopY) * 0.5, 0.94, SHARED_TRIM_MAT, true, -0.14);
        addBox(bodyTiltGroup, 0.045, roofY - floorTopY, 0.045, sx * W * 0.41, (roofY + floorTopY) * 0.5, -0.02, SHARED_TRIM_MAT);
      }
      addBox(bodyTiltGroup, W * 0.76, 0.56, 0.02, 0, roofY - 0.3, 0.9, SHARED_GLASS_MAT, false, -0.24);

      const boxZ = -0.62;
      addBox(bodyTiltGroup, W * 0.94, 0.08, 1.28, 0, floorTopY + 0.04, boxZ, SHARED_WOOD_MAT);
      addBox(bodyTiltGroup, 0.06, 0.52, 1.28, W * 0.45, floorTopY + 0.3, boxZ, SHARED_WOOD_MAT);
      addBox(bodyTiltGroup, 0.06, 0.52, 1.28, -W * 0.45, floorTopY + 0.3, boxZ, SHARED_WOOD_MAT);
      addBox(bodyTiltGroup, W * 0.94, 0.52, 0.06, 0, floorTopY + 0.3, boxZ - 0.62, SHARED_WOOD_MAT);
    } else {
      const canopyGeo = buildCenteredExtrudeProfile(
        `raksha_canopy_${spec.modelId}`,
        [
          [-L * 0.46, roofY - 0.05],
          [-L * 0.38, roofY + 0.05],
          [L * 0.3, roofY + 0.05],
          [L * 0.36, roofY - 0.06],
        ],
        W * 0.9,
        0.03
      );
      addStaticMesh(bodyTiltGroup, canopyGeo, secondaryMat, 0, 0, 0);

      addBox(bodyTiltGroup, W * 0.92, 0.38, 0.14, 0, floorTopY + 0.2, -L * 0.44, primaryMat);
      for (const sx of [-1, 1]) {
        addBox(bodyTiltGroup, 0.06, 0.42, L * 0.62, sx * W * 0.44, floorTopY + 0.21, -0.22, primaryMat);
        addBox(bodyTiltGroup, 0.045, roofY - floorTopY, 0.05, sx * W * 0.42, (roofY + floorTopY) * 0.5, 0.8, SHARED_TRIM_MAT, true, -0.18);
        addBox(bodyTiltGroup, 0.045, roofY - floorTopY, 0.05, sx * W * 0.42, (roofY + floorTopY) * 0.5, -L * 0.44, SHARED_TRIM_MAT);
        if (isVip) {
          addBox(bodyTiltGroup, 0.02, 0.68, L * 0.55, sx * W * 0.43, roofY - 0.42, -0.16, SHARED_GLASS_MAT, false);
        }
      }
      addBox(bodyTiltGroup, W * 0.78, 0.62, 0.02, 0, roofY - 0.34, 0.84, SHARED_GLASS_MAT, false, -0.22);
      addBox(bodyTiltGroup, W * 0.78, 0.42, 0.02, 0, roofY - 0.35, -L * 0.44, SHARED_GLASS_MAT, false);
    }

    createWheelAssembly(wr, 0.16, 0, L * 0.39, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.18, W * 0.43, -L * 0.35, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.18, -W * 0.43, -L * 0.35, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
  }

  private static buildBusOrHeavyVehicle(
    spec: VehicleModelSpec,
    primaryMat: THREE.Material,
    secondaryMat: THREE.Material,
    bodyTiltGroup: THREE.Group,
    frontSteerPivots: THREE.Group[],
    wheelSpinMeshes: THREE.Object3D[]
  ): THREE.Group | undefined {
    const W = spec.dimensions.width;
    const H = spec.dimensions.height;
    const L = spec.dimensions.length;
    const wr = spec.physics.wheelRadius;
    const isTruck = spec.modelId === 'truck_cargo';
    const isAmbulance = spec.modelId === 'service_ambulance';

    const driverSeat = spec.seats[0];
    const floorTopY = Math.max(0.32, driverSeat.localOffset.y - 0.1);
    const beltY = floorTopY + 0.72;
    const roofY = H - 0.05;
    const pillarH = roofY - beltY;

    addBox(bodyTiltGroup, W * 0.94, 0.16, L * 0.95, 0, floorTopY - 0.08, 0, SHARED_TRIM_MAT);
    addBox(bodyTiltGroup, W * 0.98, 0.18, 0.14, 0, floorTopY + 0.05, L * 0.49, SHARED_TRIM_MAT);
    addBox(bodyTiltGroup, W * 0.98, 0.18, 0.14, 0, floorTopY + 0.05, -L * 0.49, SHARED_TRIM_MAT);

    const cabFrontZ = L * 0.47;
    addBox(bodyTiltGroup, W * 0.86, 0.3, 0.36, 0, beltY - 0.08, cabFrontZ - 0.24, SHARED_DASH_MAT, false);
    for (const seat of spec.seats) {
      addSeatMesh(bodyTiltGroup, seat.localOffset.x, seat.localOffset.y, seat.localOffset.z, 0.48);
    }

    if (isTruck) {
      const cabBackZ = driverSeat.localOffset.z - 0.55;
      const cabLen = cabFrontZ - cabBackZ;
      const cabZ = (cabFrontZ + cabBackZ) * 0.5;
      const cabRoofY = Math.min(roofY, floorTopY + 1.82);
      const cabPillarH = cabRoofY - beltY;

      const frontNoseGeo = buildCenteredExtrudeProfile(
        'truck_nose',
        [
          [cabFrontZ - 0.36, floorTopY],
          [cabFrontZ - 0.36, beltY],
          [cabFrontZ + 0.04, beltY - 0.06],
          [cabFrontZ + 0.06, floorTopY + 0.06],
        ],
        W * 0.92,
        0.045
      );
      addStaticMesh(bodyTiltGroup, frontNoseGeo, primaryMat, 0, 0, 0);
      addBox(bodyTiltGroup, 0.08, beltY - floorTopY, cabLen, W * 0.45, (beltY + floorTopY) * 0.5, cabZ, primaryMat);
      addBox(bodyTiltGroup, 0.08, beltY - floorTopY, cabLen, -W * 0.45, (beltY + floorTopY) * 0.5, cabZ, primaryMat);
      addBox(bodyTiltGroup, W * 0.9, cabRoofY - floorTopY, 0.1, 0, (cabRoofY + floorTopY) * 0.5, cabBackZ + 0.05, primaryMat);

      addBox(bodyTiltGroup, W * 0.9, 0.08, cabLen, 0, cabRoofY, cabZ, primaryMat);
      for (const sx of [-1, 1]) {
        addBox(bodyTiltGroup, 0.07, cabPillarH, 0.08, sx * W * 0.44, beltY + cabPillarH * 0.5, cabFrontZ - 0.06, primaryMat);
        addBox(bodyTiltGroup, 0.02, cabPillarH * 0.88, cabLen * 0.82, sx * W * 0.44, beltY + cabPillarH * 0.5, cabZ, SHARED_GLASS_MAT, false);
      }
      addBox(bodyTiltGroup, W * 0.84, cabPillarH * 0.9, 0.02, 0, beltY + cabPillarH * 0.5, cabFrontZ - 0.04, SHARED_GLASS_MAT, false, -0.1);

      const boxLen = cabBackZ - -L * 0.48 - 0.12;
      const boxZ = (cabBackZ - 0.12 + -L * 0.48) * 0.5;
      const boxH = H - floorTopY;
      addBox(bodyTiltGroup, W * 0.96, boxH, boxLen, 0, floorTopY + boxH * 0.5, boxZ, secondaryMat);
      addBox(bodyTiltGroup, W * 0.98, 0.12, boxLen, 0, floorTopY + boxH - 0.05, boxZ, SHARED_TRIM_MAT, false);
    } else {
      const bodyLen = L * 0.94;
      const wallH = beltY - floorTopY;
      const wallY = floorTopY + wallH * 0.5;

      // Sculpted sloped bus front nose
      const busNoseGeo = buildCenteredExtrudeProfile(
        `bus_nose_${spec.modelId}`,
        [
          [cabFrontZ - 0.34, floorTopY],
          [cabFrontZ - 0.34, beltY],
          [cabFrontZ + 0.04, beltY - 0.06],
          [cabFrontZ + 0.05, floorTopY + 0.05],
        ],
        W * 0.92,
        0.045
      );
      addStaticMesh(bodyTiltGroup, busNoseGeo, primaryMat, 0, 0, 0);

      addBox(bodyTiltGroup, 0.08, wallH, bodyLen, W * 0.46, wallY, 0, primaryMat);
      addBox(bodyTiltGroup, 0.095, 0.14, bodyLen * 0.94, W * 0.465, wallY + 0.08, 0, secondaryMat, false);

      const doorZ = L * 0.28;
      const doorGap = spec.category === 'bus' ? 1.0 : 0;
      if (doorGap > 0) {
        const frontPartLen = cabFrontZ - (doorZ + doorGap * 0.1);
        if (frontPartLen > 0.15) {
          addBox(bodyTiltGroup, 0.08, wallH, frontPartLen, -W * 0.46, wallY, (cabFrontZ + doorZ + doorGap * 0.1) * 0.5, primaryMat);
        }
        const rearPartStart = doorZ - doorGap * 0.9;
        const rearPartEnd = -L * 0.47;
        const rearPartLen = rearPartStart - rearPartEnd;
        if (rearPartLen > 0.2) {
          addBox(bodyTiltGroup, 0.08, wallH, rearPartLen, -W * 0.46, wallY, (rearPartStart + rearPartEnd) * 0.5, primaryMat);
          addBox(bodyTiltGroup, 0.095, 0.14, rearPartLen * 0.92, -W * 0.465, wallY + 0.08, (rearPartStart + rearPartEnd) * 0.5, secondaryMat, false);
        }
      } else {
        addBox(bodyTiltGroup, 0.08, wallH, bodyLen, -W * 0.46, wallY, 0, primaryMat);
        addBox(bodyTiltGroup, 0.095, 0.14, bodyLen * 0.94, -W * 0.465, wallY + 0.08, 0, secondaryMat, false);
      }

      addBox(bodyTiltGroup, W * 0.92, wallH, 0.09, 0, wallY, -L * 0.47, primaryMat);

      const busRoofGeo = buildCenteredExtrudeProfile(
        `bus_roof_${spec.modelId}`,
        [
          [-L * 0.48, roofY - 0.04],
          [-L * 0.42, roofY + 0.05],
          [cabFrontZ - 0.16, roofY + 0.05],
          [cabFrontZ - 0.04, roofY - 0.04],
        ],
        W * 0.92,
        0.035
      );
      addStaticMesh(bodyTiltGroup, busRoofGeo, primaryMat, 0, 0, 0);

      // Roof HVAC pods on larger transit/intercity buses
      if (L > 6.5) {
        addBox(bodyTiltGroup, W * 0.56, 0.16, 1.35, 0, roofY + 0.12, -0.6, SHARED_CHROME_MAT, false);
      }

      const pilY = beltY + pillarH * 0.5;
      const pilZSteps = L > 6.5 ? [-L * 0.46, -L * 0.18, L * 0.1, cabFrontZ - 0.08] : [-L * 0.46, 0, cabFrontZ - 0.08];
      for (const sx of [-1, 1]) {
        for (const pz of pilZSteps) {
          addBox(bodyTiltGroup, 0.075, pillarH, 0.09, sx * W * 0.45, pilY, pz, primaryMat);
        }
        addBox(bodyTiltGroup, 0.02, pillarH * 0.88, bodyLen * 0.88, sx * W * 0.45, pilY, -0.04, SHARED_GLASS_MAT, false);
      }
      addBox(bodyTiltGroup, W * 0.86, pillarH * 0.92, 0.02, 0, pilY, cabFrontZ - 0.06, SHARED_GLASS_MAT, false, -0.12);
      addBox(bodyTiltGroup, W * 0.82, pillarH * 0.72, 0.02, 0, pilY + 0.08, -L * 0.47, SHARED_GLASS_MAT, false);

      if (isAmbulance) {
        addBox(bodyTiltGroup, 0.45, 0.12, 0.2, 0.35, roofY + 0.1, cabFrontZ - 0.7, SHARED_BEACON_RED_MAT);
        addBox(bodyTiltGroup, 0.45, 0.12, 0.2, -0.35, roofY + 0.1, cabFrontZ - 0.7, SHARED_BEACON_BLUE_MAT);
      }
    }

    let busDoorPivot: THREE.Group | undefined;
    if (spec.category === 'bus') {
      const doorH = Math.min(UNIFIED_WORLD_SCALE.DOOR_HEIGHT * 0.92, H * 0.7);
      const doorW = 0.92;
      busDoorPivot = new THREE.Group();
      busDoorPivot.name = 'BusPassengerDoorPivot';
      busDoorPivot.position.set(-W * 0.47, floorTopY, L * 0.28);

      const frame = new THREE.Mesh(UNIT_BOX_GEO, primaryMat);
      frame.scale.set(0.06, doorH, doorW);
      frame.position.set(0, doorH * 0.5, -doorW * 0.5);
      frame.castShadow = true;
      busDoorPivot.add(frame);

      const glass = new THREE.Mesh(UNIT_BOX_GEO, SHARED_GLASS_MAT);
      glass.scale.set(0.07, doorH * 0.52, doorW * 0.76);
      glass.position.set(0, doorH * 0.64, -doorW * 0.5);
      busDoorPivot.add(glass);

      bodyTiltGroup.add(busDoorPivot);
    }

    const trackX = W * 0.45;
    const frontAxleZ = L * 0.34;
    const rearAxleZ = -L * 0.32;
    createWheelAssembly(wr, 0.26, trackX, frontAxleZ, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.26, -trackX, frontAxleZ, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.28, trackX, rearAxleZ, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, 0.28, -trackX, rearAxleZ, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);

    return busDoorPivot;
  }

  private static buildTwoWheeler(
    spec: VehicleModelSpec,
    primaryMat: THREE.Material,
    secondaryMat: THREE.Material,
    bodyTiltGroup: THREE.Group,
    steeringControl: THREE.Object3D,
    frontSteerPivots: THREE.Group[],
    wheelSpinMeshes: THREE.Object3D[]
  ): void {
    const L = spec.dimensions.length;
    const wr = spec.physics.wheelRadius;
    const isBike = spec.modelId === 'bike_city';
    const frontZ = L * 0.38;
    const rearZ = -L * 0.38;

    // Tubular Diamond/Cradle Frame
    addStaticMesh(
      bodyTiltGroup,
      UNIT_CYL_GEO,
      isBike ? primaryMat : secondaryMat,
      0,
      wr + 0.18,
      0.04,
      0.055,
      L * 0.54,
      0.055,
      Math.PI * 0.45,
      0,
      0
    );
    addStaticMesh(
      bodyTiltGroup,
      UNIT_CYL_GEO,
      primaryMat,
      0,
      wr + 0.28,
      -0.16,
      0.05,
      0.46,
      0.05,
      -0.32,
      0,
      0
    );

    if (!isBike) {
      // Sculpted teardrop motorcycle fuel tank + engine block + chrome exhaust pipe
      addStaticMesh(
        bodyTiltGroup,
        HEADLIGHT_SPHERE_GEO,
        primaryMat,
        0,
        0.84,
        0.24,
        2.1,
        1.55,
        3.2
      );
      addBox(bodyTiltGroup, 0.22, 0.24, 0.28, 0, wr + 0.08, 0.02, SHARED_TRIM_MAT);
      addStaticMesh(
        bodyTiltGroup,
        UNIT_CYL_GEO,
        SHARED_CHROME_MAT,
        -0.16,
        wr - 0.02,
        -0.32,
        0.07,
        0.72,
        0.07,
        Math.PI * 0.5,
        0,
        0
      );
    }

    // Saddle
    addBox(
      bodyTiltGroup,
      isBike ? 0.16 : 0.25,
      0.09,
      isBike ? 0.26 : 0.66,
      0,
      0.76,
      -0.18,
      SHARED_SEAT_MAT,
      false
    );

    // Steering forks + curved handlebars
    steeringControl.position.set(0, 0.94, frontZ - 0.12);
    for (const fx of isBike ? [0] : [-0.08, 0.08]) {
      const fork = new THREE.Mesh(UNIT_CYL_GEO, SHARED_CHROME_MAT);
      fork.scale.set(0.036, 0.62, 0.036);
      fork.rotation.x = -0.32;
      fork.position.set(fx, -0.24, 0.08);
      steeringControl.add(fork);
    }

    const bar = new THREE.Mesh(UNIT_CYL_GEO, SHARED_TRIM_MAT);
    bar.scale.set(0.034, 0.62, 0.034);
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 0.05, -0.02);
    steeringControl.add(bar);
    bodyTiltGroup.add(steeringControl);

    createWheelAssembly(wr, isBike ? 0.06 : 0.14, 0, frontZ, true, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
    createWheelAssembly(wr, isBike ? 0.06 : 0.16, 0, rearZ, false, bodyTiltGroup, frontSteerPivots, wheelSpinMeshes);
  }
}
