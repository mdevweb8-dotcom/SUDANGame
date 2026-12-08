import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { DynamicObstacle, PhysicsSystem } from '../physics/PhysicsSystem';
import { BuildingSystem } from './BuildingSystem';
import { VehicleSystem } from './VehicleSystem';
import { InteractionSystem } from './InteractionSystem';
import { createBillboardSign } from './ProceduralSignage';
import { WorldZoneChunk } from '../../types/world';
import { GraphicsQuality } from '../../types/player';
import { SudaneseHouseBuilder, HOUSE_WORLD_BOUNDS } from './SudaneseHouseBuilder';
import { HOUSE_ROUTINE_CONFIG } from '../../data/economyCatalog';
import { SouqShopBuilder, SOUQ_SHOP_BOUNDS } from './SouqShopBuilder';
import { BankBranchBuilder, BANK_BRANCH_BOUNDS } from './BankBranchBuilder';
import { CharacterBuilder } from '../character/CharacterBuilder';

import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function freezeStaticObject(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}

function freezeSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => freezeStaticObject(obj));
}

function mergeStaticWorldGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  geos.forEach((g) => g.dispose());
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeBoundingSphere();
  return merged;
}

export class WorldSystem {
  public readonly group = new THREE.Group();
  public readonly buildings: BuildingSystem;
  public readonly vehicles: VehicleSystem;
  public readonly house: SudaneseHouseBuilder;
  public readonly shop: SouqShopBuilder;
  public readonly bank: BankBranchBuilder;

  private nileUniforms = { uTime: { value: 0 } };
  private carryCrateMesh: THREE.Group | null = null;
  private dynamicObstaclesScratch: DynamicObstacle[] = [];
  private chunks: WorldZoneChunk[] = [
    { id: 'corniche', nameAr: 'كورنيش النيل — الخرطوم', center: new THREE.Vector3(0, 0, -20), radius: 60, loaded: false },
    { id: 'avenue', nameAr: 'شارع النيل الرئيسي', center: new THREE.Vector3(0, 0, 8), radius: 65, loaded: false },
    { id: 'central', nameAr: 'ميدان الخرطوم المفتوح', center: new THREE.Vector3(0, 0, 44), radius: 75, loaded: false },
    { id: 'south', nameAr: 'ضاحية النيل الجنوبية', center: new THREE.Vector3(0, 0, 74), radius: 75, loaded: false },
  ];

  constructor(
    private assets: AssetManager,
    private physics: PhysicsSystem,
    private interactions: InteractionSystem,
    private isSoftwareGl: boolean,
    private quality: GraphicsQuality = 'medium'
  ) {
    this.group.name = 'WorldRoot';
    this.buildings = new BuildingSystem(assets, interactions);
    this.vehicles = new VehicleSystem(physics);
    this.house = new SudaneseHouseBuilder(physics, interactions, quality === 'low' || isSoftwareGl);
    this.shop = new SouqShopBuilder(physics, interactions, quality === 'low' || isSoftwareGl);
    this.bank = new BankBranchBuilder(assets, physics, interactions);
    this.vehicles.traffic.setLowPowerMode(quality === 'low' || isSoftwareGl);
    this.group.add(this.buildings.group);
    this.group.add(this.vehicles.group);
    this.group.add(this.house.group);
    this.group.add(this.shop.group);
    this.group.add(this.bank.group);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.vehicles.traffic.setLowPowerMode(quality === 'low' || this.isSoftwareGl);
  }

  public getChunkCounts(): { loaded: number; total: number } {
    return {
      loaded: this.chunks.filter((c) => c.loaded).length,
      total: this.chunks.length,
    };
  }

  public getZoneNameAt(x: number, z: number): string {
    if (
      x >= HOUSE_WORLD_BOUNDS.minX - 0.5 &&
      x <= HOUSE_WORLD_BOUNDS.maxX + 0.5 &&
      z >= HOUSE_WORLD_BOUNDS.minZ - 3.0 &&
      z <= HOUSE_WORLD_BOUNDS.maxZ + 0.5
    ) {
      return 'المنزل السوداني القديم';
    }
    if (
      x >= SOUQ_SHOP_BOUNDS.minX - 1.0 &&
      x <= SOUQ_SHOP_BOUNDS.maxX + 1.0 &&
      z >= SOUQ_SHOP_BOUNDS.minZ - 1.0 &&
      z <= SOUQ_SHOP_BOUNDS.maxZ + 1.0
    ) {
      return 'السوق الشعبي — بقالة وبرادات الحاج بابكر';
    }
    if (
      x >= BANK_BRANCH_BOUNDS.minX - 1.0 &&
      x <= BANK_BRANCH_BOUNDS.maxX + 1.0 &&
      z >= BANK_BRANCH_BOUNDS.minZ - 1.0 &&
      z <= BANK_BRANCH_BOUNDS.maxZ + 1.0
    ) {
      return 'فرع بنك حسابي الرئيسي — الخرطوم';
    }
    if (z < -14) return 'كورنيش النيل — الخرطوم';
    if (z < -2) return 'شارع النيل الرئيسي';
    if (x >= 29 && x <= 41 && z >= -2 && z <= 10) return 'محطة وقود النيل';
    if (x <= -30 && x >= -43 && z >= -2 && z <= 10) return 'ورشة صيانة الخرطوم';
    if (x <= -20 && x >= -31 && z >= -2 && z <= 9) return 'معرض وكراج الخرطوم';
    if (z < 28) return 'ساحة النيل المفتوحة';
    if (z < 36) return 'شارع الرياض العريض';
    if (z < 57) return 'ميدان الخرطوم الأوسط';
    if (z < 65) return 'الشارع الجنوبي العريض';
    return 'ضاحية النيل الجنوبية';
  }

  public async initializeStaged(
    onProgress: (stageAr: string, percent: number) => void
  ): Promise<void> {
    onProgress('تجهيز التضاريس وشبكة الطرق وضفاف النيل محلياً...', 25);
    this.buildTerrainAndNile();
    this.chunks[0].loaded = true;

    await this.yieldFrame();
    onProgress('تجهيز محطات الخدمة والطرق والبنية التحتية...', 52);
    this.buildTransportationStations();
    this.buildStreetInfrastructure();
    this.chunks[1].loaded = true;

    await this.yieldFrame();
    onProgress('تجهيز المركبات وحركة المرور والأشجار...', 78);
    this.buildCornichePropsAndFoliage();
    this.vehicles.spawnStarterWorldVehicles();
    this.chunks[2].loaded = true;

    await this.yieldFrame();
    onProgress('تجهيز المارة وسكان الخرطوم والمنزل ودكان السوق وبنك حسابي...', 92);
    this.house.build();
    const charBuilder = new CharacterBuilder(this.assets);
    await this.shop.buildAsync(charBuilder);
    await this.bank.buildAsync(charBuilder);
    this.buildings.spawnStreetNpcSquad();
    this.buildInteractiveCargoProp();
    this.chunks[3].loaded = true;

    onProgress('اكتمل تجهيز مدينة الخرطوم!', 100);
  }

  private yieldFrame(): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, 20));
  }

  private buildTerrainAndNile(): void {
    const groundGeo = new THREE.PlaneGeometry(380, 380);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = this.assets.getDesertGroundMaterial();
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = 0;
    ground.receiveShadow = true;
    freezeStaticObject(ground);
    this.group.add(ground);

    const promGeo = new THREE.PlaneGeometry(240, 12);
    promGeo.rotateX(-Math.PI / 2);
    const promMat = this.assets.getPavingMaterial(30, 2);
    promMat.polygonOffset = true;
    promMat.polygonOffsetFactor = -1;
    promMat.polygonOffsetUnits = -1;
    const promenade = new THREE.Mesh(promGeo, promMat);
    promenade.position.set(0, 0.004, -20);
    promenade.receiveShadow = true;
    freezeStaticObject(promenade);
    this.group.add(promenade);

    // Al-Nil Avenue asphalt road (-14 to -2 on Z)
    const roadGeo = new THREE.PlaneGeometry(240, 12);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = this.assets.getAsphaltMaterial(1, 20);
    roadMat.polygonOffset = true;
    roadMat.polygonOffsetFactor = -2;
    roadMat.polygonOffsetUnits = -2;
    if (roadMat.map) {
      roadMat.map.center.set(0.5, 0.5);
      roadMat.map.rotation = Math.PI / 2;
    }
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.008, -8);
    road.receiveShadow = true;
    freezeStaticObject(road);
    this.group.add(road);

    // Central open urban plaza (z = 2 to 92)
    const plazaGeo = new THREE.PlaneGeometry(144, 92);
    plazaGeo.rotateX(-Math.PI / 2);
    const plazaMat = this.assets.getPavingMaterial(22, 14);
    plazaMat.polygonOffset = true;
    plazaMat.polygonOffsetFactor = -1;
    plazaMat.polygonOffsetUnits = -1;
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.set(0, 0.002, 44);
    plaza.receiveShadow = true;
    freezeStaticObject(plaza);
    this.group.add(plaza);

    // East-West Boulevards (z = 31.5, z = 60.5)
    const blvdGeo = new THREE.PlaneGeometry(140, 7.2);
    blvdGeo.rotateX(-Math.PI / 2);
    for (const bz of [31.5, 60.5]) {
      const blvd = new THREE.Mesh(blvdGeo, roadMat);
      blvd.position.set(0, 0.008, bz);
      blvd.receiveShadow = true;
      freezeStaticObject(blvd);
      this.group.add(blvd);
    }

    // West & East North-South Connector Roads (x = -66 and x = +66)
    const nsGeo = new THREE.PlaneGeometry(7.2, 84);
    nsGeo.rotateX(-Math.PI / 2);
    const nsMat = this.assets.getAsphaltMaterial(1, 10);
    nsMat.polygonOffset = true;
    nsMat.polygonOffsetFactor = -1;
    nsMat.polygonOffsetUnits = -1;
    for (const nx of [-66, 66]) {
      const nsRoad = new THREE.Mesh(nsGeo, nsMat);
      nsRoad.position.set(nx, 0.006, 28);
      nsRoad.receiveShadow = true;
      freezeStaticObject(nsRoad);
      this.group.add(nsRoad);
    }

    // Blue Nile River Water (north of Z = -26)
    const isLightWater = this.quality === 'low' || this.isSoftwareGl;
    const waterGeo = new THREE.PlaneGeometry(
      340,
      110,
      isLightWater ? 8 : 24,
      isLightWater ? 4 : 12
    );
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = isLightWater
      ? new THREE.MeshLambertMaterial({
          color: '#1b5d73',
          transparent: true,
          opacity: 0.92,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#1b5d73',
          roughness: 0.16,
          metalness: 0.18,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
          transparent: true,
          opacity: 0.9,
        });
    if (!isLightWater && waterMat instanceof THREE.MeshPhysicalMaterial) {
      waterMat.customProgramCacheKey = () => 'nile_water_wave';
      waterMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = this.nileUniforms.uTime;
        shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.y += sin(position.x * 0.25 + uTime * 1.4) * 0.06 + cos(position.z * 0.35 + uTime * 1.1) * 0.05;`
        );
      };
    }
    const nile = new THREE.Mesh(waterGeo, waterMat);
    nile.position.set(0, -0.38, -81);
    nile.receiveShadow = !isLightWater;
    freezeStaticObject(nile);
    this.group.add(nile);

    // Stone riverfront embankment wall & railing along Z = -26
    const wallMat = this.assets.getSandstoneMaterial('corniche_wall', '#c9b493', 12);
    const riverWall = new THREE.Mesh(new THREE.BoxGeometry(240, 1.05, 0.7), wallMat);
    riverWall.position.set(0, 0.52, -26.2);
    riverWall.castShadow = true;
    riverWall.receiveShadow = true;
    freezeStaticObject(riverWall);
    this.group.add(riverWall);

    this.physics.addStaticBox(
      {
        id: 'nile_embankment',
        minX: -120,
        maxX: 120,
        minY: 0,
        maxY: 2.2,
        minZ: -27,
        maxZ: -25.8,
      },
      false
    );
  }

  /**
   * Open Roadside Vehicle Service Stations (no enclosed buildings):
   * 1) Fuel Station (محطة وقود النيل) at (35, 4.2)
   * 2) Open Repair Canopy Bay (ورشة صيانة الخرطوم) at (-36, 4.5)
   * 3) Open Dealership & Garage Pad (معرض وكراج الخرطوم) at (-26, 3.2)
   */
  private buildTransportationStations(): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.75 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.88 });
    const asphaltBayMat = this.assets.getAsphaltMaterial(2, 2);

    // 1. FUEL STATION (محطة وقود النيل) at x=35, z=4.2
    const fx = 35;
    const fz = 4.2;
    const fuelGroup = new THREE.Group();
    fuelGroup.position.set(fx, 0, fz);

    const fuelPad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.018, 9.5), asphaltBayMat);
    fuelPad.position.y = 0.001;
    fuelPad.receiveShadow = true;
    fuelGroup.add(fuelPad);

    const canopyTop = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.45, 6.2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    canopyTop.position.set(0, 4.1, 0);
    canopyTop.castShadow = true;
    fuelGroup.add(canopyTop);

    const canopyStripe = new THREE.Mesh(
      new THREE.BoxGeometry(9.72, 0.18, 6.32),
      new THREE.MeshStandardMaterial({ color: '#d97706', emissive: '#b45309', emissiveIntensity: 0.35 })
    );
    canopyStripe.position.set(0, 4.02, 0);
    fuelGroup.add(canopyStripe);

    for (const px of [-3.6, 3.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.0, 10), steelMat);
      col.position.set(px, 2.0, 0);
      col.castShadow = true;
      fuelGroup.add(col);

      this.physics.addStaticBox({
        id: `fuel_col_${px}`,
        minX: fx + px - 0.3,
        maxX: fx + px + 0.3,
        minY: 0,
        maxY: 4.1,
        minZ: fz - 0.3,
        maxZ: fz + 0.3,
      });
    }

    // Two detailed fuel pump islands
    const pumpBodyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.35 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#a7f3d0',
      emissive: '#10b981',
      emissiveIntensity: 0.65,
    });
    for (const ix of [-1.8, 1.8]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.8), concreteMat);
      curb.position.set(ix, 0.1, 0.2);
      fuelGroup.add(curb);

      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.46), pumpBodyMat);
      pump.position.set(ix, 0.9, 0.2);
      pump.castShadow = true;
      fuelGroup.add(pump);

      const disp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.5), screenMat);
      disp.position.set(ix, 1.32, 0.2);
      fuelGroup.add(disp);
    }

    freezeSubtree(fuelGroup);
    this.group.add(fuelGroup);
    this.physics.addStaticBox({ id: 'fuel_pump_1', minX: fx - 2.35, maxX: fx - 1.25, minY: 0, maxY: 1.8, minZ: fz - 0.7, maxZ: fz + 1.1 });
    this.physics.addStaticBox({ id: 'fuel_pump_2', minX: fx + 1.25, maxX: fx + 2.35, minY: 0, maxY: 1.8, minZ: fz - 0.7, maxZ: fz + 1.1 });
    this.interactions.register({
      id: 'station_fuel_nile',
      type: 'fuel_pump',
      labelAr: 'محطة وقود النيل',
      actionLabelAr: 'تعبئة الوقود',
      position: new THREE.Vector3(fx, 0, fz - 1.5),
      radius: 5.8,
    });

    // 2. OPEN REPAIR SERVICE CANOPY (ورشة صيانة الخرطوم - مظلة مفتوحة بدون مبنى) at x=-36, z=4.5
    const rx = -36;
    const rz = 4.5;
    const repairGroup = new THREE.Group();
    repairGroup.position.set(rx, 0, rz);

    const bayPad = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.018, 8.5), concreteMat);
    bayPad.position.y = 0.001;
    bayPad.receiveShadow = true;
    repairGroup.add(bayPad);

    const shedRoof = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 0.28, 7.4),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.5, metalness: 0.5 })
    );
    shedRoof.position.set(0, 3.7, 0.2);
    shedRoof.castShadow = true;
    repairGroup.add(shedRoof);

    // 4 steel support posts (open canopy bay)
    for (const px of [-4.4, 4.4]) {
      for (const pz of [-3.1, 3.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 8), steelMat);
        post.position.set(px, 1.8, pz);
        post.castShadow = true;
        repairGroup.add(post);

        this.physics.addStaticBox({
          id: `repair_post_${px}_${pz}`,
          minX: rx + px - 0.22,
          maxX: rx + px + 0.22,
          minY: 0,
          maxY: 3.7,
          minZ: rz + pz - 0.22,
          maxZ: rz + pz + 0.22,
        });
      }
    }

    // Tool cabinet + stacked tires prop with colliders
    const toolChest = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.1, 0.7),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4, metalness: 0.6 })
    );
    toolChest.position.set(-2.8, 0.6, 2.9);
    toolChest.castShadow = true;
    repairGroup.add(toolChest);

    const tirePropMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
    for (let t = 0; t < 3; t++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14), tirePropMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(2.9, 0.18 + t * 0.24, 2.8);
      repairGroup.add(tire);
    }

    freezeSubtree(repairGroup);
    this.group.add(repairGroup);
    this.physics.addStaticBox({
      id: 'repair_tool_chest',
      minX: rx - 3.6,
      maxX: rx - 2.0,
      minY: 0,
      maxY: 1.2,
      minZ: rz + 2.5,
      maxZ: rz + 3.3,
    });
    this.physics.addStaticBox({
      id: 'repair_tires',
      minX: rx + 2.4,
      maxX: rx + 3.4,
      minY: 0,
      maxY: 0.9,
      minZ: rz + 2.3,
      maxZ: rz + 3.3,
    });
    this.interactions.register({
      id: 'station_repair_khartoum',
      type: 'repair_bay',
      labelAr: 'ورشة صيانة الخرطوم',
      actionLabelAr: 'صيانة وإصلاح',
      position: new THREE.Vector3(rx, 0, rz - 0.8),
      radius: 5.8,
    });

    // 3. OPEN DEALERSHIP & GARAGE TERMINAL PAD (معرض وكراج الخرطوم) at x=-26, z=3.2
    const gx = -26;
    const gz = 3.2;
    const dealerGroup = new THREE.Group();
    dealerGroup.position.set(gx, 0, gz);

    const dealerPad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.018, 6.2), asphaltBayMat);
    dealerPad.position.y = 0.001;
    dealerPad.receiveShadow = true;
    dealerGroup.add(dealerPad);

    // Local digital dealership terminal kiosk pylon (no building!)
    const pylonBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.05, 0.45),
      steelMat
    );
    pylonBody.position.set(0, 1.05, 1.4);
    pylonBody.castShadow = true;
    dealerGroup.add(pylonBody);

    const pylonTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.18, 0.5),
      new THREE.MeshStandardMaterial({ color: '#d69f4c', emissive: '#b45309', emissiveIntensity: 0.35 })
    );
    pylonTrim.position.set(0, 2.0, 1.4);
    dealerGroup.add(pylonTrim);

    const pylonScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.85, 0.48),
      new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#d97706', emissiveIntensity: 0.5 })
    );
    pylonScreen.position.set(0, 1.25, 1.4);
    dealerGroup.add(pylonScreen);

    freezeSubtree(dealerGroup);
    this.group.add(dealerGroup);
    this.physics.addStaticBox({
      id: 'garage_pylon_col',
      minX: gx - 0.55,
      maxX: gx + 0.55,
      minY: 0,
      maxY: 2.15,
      minZ: gz + 1.12,
      maxZ: gz + 1.68,
    });

    // Delivery / Spawn Pad ring on roadside (-25, -3.5)
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.0, 24),
      new THREE.MeshBasicMaterial({ color: '#d69f4c', side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(gx + 1.0, 0.012, gz - 6.7);
    freezeStaticObject(padRing);
    this.group.add(padRing);

    this.interactions.register({
      id: 'terminal_garage_khartoum',
      type: 'garage_terminal',
      labelAr: 'معرض وكراج الخرطوم',
      actionLabelAr: 'المعرض والكراج',
      position: new THREE.Vector3(gx, 0, gz - 1.5),
      radius: 4.8,
    });
  }

  private buildCornichePropsAndFoliage(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.8 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.45, metalness: 0.75 });

    const benchPositions = [-24, -10, 4, 18];
    const seatGeo = new THREE.BoxGeometry(2.2, 0.1, 0.6);
    seatGeo.translate(0, 0.48, 0);
    const backGeo = new THREE.BoxGeometry(2.2, 0.45, 0.08);
    backGeo.rotateX(0.12);
    backGeo.translate(0, 0.82, 0.25);
    const benchWoodGeo = mergeStaticWorldGeos([seatGeo, backGeo]);

    const legLGeo = new THREE.BoxGeometry(0.1, 0.48, 0.54);
    legLGeo.translate(-0.9, 0.24, 0);
    const legRGeo = new THREE.BoxGeometry(0.1, 0.48, 0.54);
    legRGeo.translate(0.9, 0.24, 0);
    const benchIronGeo = mergeStaticWorldGeos([legLGeo, legRGeo]);

    const benchWoodInst = new THREE.InstancedMesh(benchWoodGeo, woodMat, benchPositions.length);
    benchWoodInst.castShadow = true;
    const benchIronInst = new THREE.InstancedMesh(benchIronGeo, ironMat, benchPositions.length);
    const propDummy = new THREE.Object3D();

    benchPositions.forEach((bx, idx) => {
      propDummy.position.set(bx, 0, -23.6);
      propDummy.rotation.set(0, 0, 0);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      benchWoodInst.setMatrixAt(idx, propDummy.matrix);
      benchIronInst.setMatrixAt(idx, propDummy.matrix);

      this.physics.addStaticBox(
        {
          id: `bench_${idx}`,
          minX: bx - 1.15,
          maxX: bx + 1.15,
          minY: 0,
          maxY: 1.0,
          minZ: -24.0,
          maxZ: -23.2,
        },
        false
      );

      this.interactions.register({
        id: `bench_${idx}`,
        type: 'bench',
        labelAr: 'مقعد مطل على النيل',
        actionLabelAr: 'جلوس',
        position: new THREE.Vector3(bx, 0, -22.8),
        radius: 2.2,
        seatPosition: new THREE.Vector3(bx, 0.05, -23.55),
        seatYaw: Math.PI,
      });
    });
    benchWoodInst.instanceMatrix.needsUpdate = true;
    benchIronInst.instanceMatrix.needsUpdate = true;
    benchWoodInst.computeBoundingSphere();
    benchIronInst.computeBoundingSphere();
    freezeStaticObject(benchWoodInst);
    freezeStaticObject(benchIronInst);
    this.group.add(benchWoodInst);
    this.group.add(benchIronInst);

    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffefc4',
      emissive: '#ffbf5e',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const lampXs: number[] = [];
    for (let lx = -48; lx <= 48; lx += 16) lampXs.push(lx);

    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.13, 4.6, 8);
    lampPoleGeo.translate(0, 2.3, 0);
    const lampArmGeo = new THREE.BoxGeometry(0.1, 0.1, 1.0);
    lampArmGeo.translate(0, 4.5, 0.4);
    const lampMetalGeo = mergeStaticWorldGeos([lampPoleGeo, lampArmGeo]);

    const lampBulbGeo = new THREE.SphereGeometry(0.2, 10, 8);
    lampBulbGeo.translate(0, 4.38, 0.85);

    const lampMetalInst = new THREE.InstancedMesh(lampMetalGeo, ironMat, lampXs.length);
    lampMetalInst.castShadow = true;
    const lampBulbInst = new THREE.InstancedMesh(lampBulbGeo, lampGlowMat, lampXs.length);

    lampXs.forEach((lx, idx) => {
      propDummy.position.set(lx, 0, -15.2);
      propDummy.rotation.set(0, 0, 0);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      lampMetalInst.setMatrixAt(idx, propDummy.matrix);
      lampBulbInst.setMatrixAt(idx, propDummy.matrix);

      this.physics.addStaticBox(
        {
          id: `lamp_pole_${lx}`,
          minX: lx - 0.18,
          maxX: lx + 0.18,
          minY: 0,
          maxY: 4.6,
          minZ: -15.38,
          maxZ: -15.02,
        },
        false
      );
    });
    lampMetalInst.instanceMatrix.needsUpdate = true;
    lampBulbInst.instanceMatrix.needsUpdate = true;
    lampMetalInst.computeBoundingSphere();
    lampBulbInst.computeBoundingSphere();
    freezeStaticObject(lampMetalInst);
    freezeStaticObject(lampBulbInst);
    this.group.add(lampMetalInst);
    this.group.add(lampBulbInst);

    this.buildPalmInstancedFoliage();
    this.buildAcaciaInstancedTrees();
  }

  private buildStreetInfrastructure(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3b3f45', roughness: 0.55, metalness: 0.7 });
    const wireMat = new THREE.LineBasicMaterial({ color: '#18181b' });

    const wirePositions: number[] = [];

    const utilCylGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.4, 8);
    utilCylGeo.translate(0, 3.2, 0);
    const utilCrossGeo = new THREE.BoxGeometry(1.4, 0.1, 0.1);
    utilCrossGeo.translate(0, 6.1, 0);
    const utilPoleGeo = mergeStaticWorldGeos([utilCylGeo, utilCrossGeo]);

    const rows = [-1.2, 27.4, 56.4];
    const xs = [-60, -36, -12, 12, 36, 60];
    const utilPoleInst = new THREE.InstancedMesh(utilPoleGeo, poleMat, rows.length * xs.length);
    utilPoleInst.castShadow = true;
    const poleDummy = new THREE.Object3D();
    let utilIdx = 0;

    // Overhead utility poles & catenary power wires along Al-Nil Ave, Blvd 2 & Blvd 3
    for (const rowZ of rows) {
      xs.forEach((px) => {
        poleDummy.position.set(px, 0, rowZ);
        poleDummy.updateMatrix();
        utilPoleInst.setMatrixAt(utilIdx++, poleDummy.matrix);

        this.physics.addStaticBox(
          {
            id: `util_pole_${rowZ}_${px}`,
            minX: px - 0.18,
            maxX: px + 0.18,
            minY: 0,
            maxY: 6.4,
            minZ: rowZ - 0.18,
            maxZ: rowZ + 0.18,
          },
          false
        );
      });

      // Sagging power wires merged into single LineSegments buffer
      for (let i = 0; i < xs.length - 1; i++) {
        for (const wireOff of [-0.55, 0.55]) {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(xs[i], 6.08, rowZ + wireOff),
            new THREE.Vector3((xs[i] + xs[i + 1]) * 0.5, 5.45, rowZ + wireOff),
            new THREE.Vector3(xs[i + 1], 6.08, rowZ + wireOff)
          );
          const pts = curve.getPoints(8);
          for (let p = 0; p < pts.length - 1; p++) {
            wirePositions.push(pts[p].x, pts[p].y, pts[p].z, pts[p + 1].x, pts[p + 1].y, pts[p + 1].z);
          }
        }
      }
    }

    utilPoleInst.instanceMatrix.needsUpdate = true;
    utilPoleInst.computeBoundingSphere();
    freezeStaticObject(utilPoleInst);
    this.group.add(utilPoleInst);

    if (wirePositions.length > 0) {
      const wiresGeo = new THREE.BufferGeometry();
      wiresGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
      wiresGeo.computeBoundingSphere();
      const wireSegs = new THREE.LineSegments(wiresGeo, wireMat);
      freezeStaticObject(wireSegs);
      this.group.add(wireSegs);
    }

    // Khartoum Welcome Billboard + Colliders for support posts
    const bb1 = createBillboardSign('khartoum_welcome', 'أهلاً بكم في الخرطوم', 'مدينة النيلين · عالم حي ومتجدد', '#172536');
    bb1.position.set(-48, 0, -14.8);
    freezeSubtree(bb1);
    this.group.add(bb1);

    this.physics.addStaticBox({ id: 'bb1_post_l', minX: -50.4, maxX: -49.8, minY: 0, maxY: 4.8, minZ: -15.1, maxZ: -14.5 }, false);
    this.physics.addStaticBox({ id: 'bb1_post_r', minX: -46.2, maxX: -45.6, minY: 0, maxY: 4.8, minZ: -15.1, maxZ: -14.5 }, false);
  }

  private buildPalmInstancedFoliage(): void {
    const palmCoords: [number, number, number][] = [
      [-42, -24.2, 1.05],
      [-30, -24.2, 0.92],
      [-17, -24.2, 1.12],
      [-3, -24.2, 0.98],
      [11, -24.2, 1.08],
      [25, -24.2, 0.94],
      [39, -24.2, 1.1],
      [-23, 12, 1.0],
      [-7, 13, 0.96],
      [12, 12.5, 1.04],
      [31, 13.5, 1.0],
      [56, -16, 1.05],
      [-55, -16, 0.9],
      [-13, 36.2, 1.02],
      [12, 36.2, 0.98],
      [36, 36.2, 1.04],
      [-36, 36.2, 0.96],
      [-13, 65.5, 1.0],
      [12, 65.5, 1.02],
      [36, 65.5, 0.98],
      [-36, 65.5, 1.05],
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5838', roughness: 0.92 });
    const frondMat = new THREE.MeshStandardMaterial({ color: '#3b6e35', roughness: 0.78 });

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 5.8, 8);
    trunkGeo.translate(0, 2.9, 0);

    const crownGeo = new THREE.ConeGeometry(2.3, 1.8, 7);
    crownGeo.translate(0, 6.2, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, frondMat, palmCoords.length);
    trunks.castShadow = true;
    crowns.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    palmCoords.forEach(([px, pz, scale], i) => {
      dummy.position.set(px, 0, pz);
      dummy.rotation.set(0, (i * 1.17) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale * (0.92 + (i % 3) * 0.08), scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.28 + (i % 4) * 0.015, 0.42, 0.3 + (i % 3) * 0.04);
      crowns.setColorAt(i, color);

      this.physics.addStaticBox(
        {
          id: `palm_${i}`,
          minX: px - 0.38,
          maxX: px + 0.38,
          minY: 0,
          maxY: 5.5,
          minZ: pz - 0.38,
          maxZ: pz + 0.38,
        },
        false
      );
    });

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();

    freezeStaticObject(trunks);
    freezeStaticObject(crowns);
    this.group.add(trunks);
    this.group.add(crowns);
  }

  private buildAcaciaInstancedTrees(): void {
    const coords: [number, number, number][] = [
      [-76, -24, 1.0],
      [-78, 18, 1.12],
      [76, -24, 0.95],
      [78, 22, 1.1],
      [-78, 52, 1.05],
      [78, 52, 0.94],
      [14, 88, 1.08],
      [-18, 88, 0.98],
      [-84, -8, 1.12],
      [84, 4, 1.0],
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4128', roughness: 0.94 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#4d6b34', roughness: 0.84 });

    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 3.2, 7);
    trunkGeo.translate(0, 1.6, 0);

    const canopyGeo = new THREE.CylinderGeometry(3.4, 1.6, 1.3, 9);
    canopyGeo.translate(0, 3.8, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, coords.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, coords.length);
    trunks.castShadow = true;
    canopies.castShadow = true;

    const dummy = new THREE.Object3D();
    coords.forEach(([px, pz, scale], i) => {
      dummy.position.set(px, 0, pz);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);

      this.physics.addStaticBox(
        {
          id: `acacia_${i}`,
          minX: px - 0.38 * scale,
          maxX: px + 0.38 * scale,
          minY: 0,
          maxY: 4.4,
          minZ: pz - 0.38 * scale,
          maxZ: pz + 0.38 * scale,
        },
        false
      );
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();

    freezeStaticObject(trunks);
    freezeStaticObject(canopies);
    this.group.add(trunks);
    this.group.add(canopies);
  }

  private buildInteractiveCargoProp(): void {
    const crate = new THREE.Group();
    const cx = 6.2;
    const cz = 12.0;
    crate.position.set(cx, 0, cz);
    const crateWood = new THREE.MeshStandardMaterial({ color: '#a87644', roughness: 0.85 });
    const crateStrap = new THREE.MeshStandardMaterial({ color: '#332e2a', roughness: 0.5, metalness: 0.5 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), crateWood);
    box.position.y = 0.21;
    box.castShadow = true;
    crate.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.08, 0.47), crateStrap);
    band.position.y = 0.21;
    crate.add(band);

    this.carryCrateMesh = crate;
    this.group.add(crate);

    this.interactions.register({
      id: 'crate_market_1',
      type: 'carry_crate',
      labelAr: 'صندوق بضائع النيل',
      actionLabelAr: 'حمل الصندوق',
      position: new THREE.Vector3(cx, 0, cz),
      radius: 2.2,
      meshRef: crate,
    });
  }

  public setWorldCrateVisible(visible: boolean, dropPos?: { x: number; z: number }): void {
    if (!this.carryCrateMesh) return;
    this.carryCrateMesh.visible = visible;
    if (visible && dropPos) {
      this.carryCrateMesh.position.set(dropPos.x, 0, dropPos.z);
      const item = this.interactions.getById('crate_market_1');
      if (item) {
        item.position.set(dropPos.x, 0, dropPos.z);
      }
    }
  }

  public update(
    elapsed: number,
    delta: number,
    playerOrVehiclePos: THREE.Vector3
  ): void {
    this.nileUniforms.uTime.value = elapsed;
    this.buildings.update(delta, elapsed, playerOrVehiclePos);

    const mins = this.buildings.npcAi.getGameTimeMinutes();
    const isNight = mins < 345 || mins >= 1110;
    this.house.update(
      delta,
      elapsed,
      isNight,
      HOUSE_ROUTINE_CONFIG.milkHeatDurationSec,
      playerOrVehiclePos
    );
    this.shop.update(delta, elapsed, isNight, playerOrVehiclePos);
    this.bank.update(delta, playerOrVehiclePos);
    this.vehicles.update(delta, playerOrVehiclePos, isNight);

    // Sync moving dynamic obstacles (traffic vehicles + patrolling street NPCs) for solid collision
    this.dynamicObstaclesScratch.length = 0;
    this.buildings.appendDynamicObstacles(this.dynamicObstaclesScratch);
    this.vehicles.traffic.appendDynamicObstacles(this.dynamicObstaclesScratch);
    this.physics.setDynamicObstacles(this.dynamicObstaclesScratch);
  }

  public dispose(): void {
    this.buildings.dispose();
    this.shop.dispose();
    this.bank.dispose();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.__sharedCached && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !m.userData?.__sharedCached && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      } else if (mat && !mat.userData?.__sharedCached && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    });
    this.group.clear();
    this.interactions.clear();
  }
}
