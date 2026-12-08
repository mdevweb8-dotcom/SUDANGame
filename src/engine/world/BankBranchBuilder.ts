import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { CharacterBuilder, CharacterRig } from '../character/CharacterBuilder';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';

function freezeStaticObject(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}

function freezeSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => freezeStaticObject(obj));
}

export const BANK_BRANCH_BOUNDS = {
  centerX: -22.0,
  centerZ: 38.2,
  minX: -27.2,
  maxX: -16.8,
  minZ: 33.8,
  maxZ: 42.6,
  doorPos: { x: -22.0, y: 0.03, z: 33.8 },
  tellerPos: { x: -22.0, y: 0.03, z: 40.2, yaw: 0 },
  customerCounterPos: { x: -22.0, y: 0.03, z: 38.5, yaw: Math.PI },
  atmPos: { x: -18.2, y: 0.03, z: 33.6, yaw: 0 },
};

export class BankBranchBuilder {
  public readonly group = new THREE.Group();
  private tellerRig: CharacterRig | null = null;
  private speechSprite: THREE.Sprite | null = null;
  private signTexture: THREE.CanvasTexture | null = null;

  constructor(
    private readonly assets: AssetManager,
    private readonly physics: PhysicsSystem,
    private readonly interactions: InteractionSystem
  ) {
    this.group.name = 'bank_branch_hesabi';
  }

  public async buildAsync(charBuilder: CharacterBuilder): Promise<void> {
    this.buildArchitecture();
    this.buildTellerCounter();
    this.buildAtmMachine();
    this.buildInteriorProps();
    await this.spawnTellerNpc(charBuilder);
    this.registerInteractions();
    freezeSubtree(this.group);
  }

  private buildArchitecture(): void {
    const { minX, maxX, minZ, maxZ, centerX } = BANK_BRANCH_BOUNDS;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const height = 4.4;

    // 1. Polished Marble Floor
    const floorGeo = new THREE.PlaneGeometry(width, depth);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.22,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(centerX, 0.02, (minZ + maxZ) / 2);
    floor.receiveShadow = true;
    freezeStaticObject(floor);
    this.group.add(floor);

    // 2. Neoclassical Sandstone Facade Materials
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#ebe5d8',
      roughness: 0.85,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#064e3b', // Bank Hesabi signature emerald green
      roughness: 0.45,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#d97706', // Bank Hesabi gold
      roughness: 0.35,
      metalness: 0.4,
    });

    // Back Wall (Z = maxZ)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.35), wallMat);
    backWall.position.set(centerX, height / 2, maxZ);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    freezeStaticObject(backWall);
    this.group.add(backWall);

    this.physics.addStaticBox({
      id: 'bank_wall_back',
      minX,
      maxX,
      minY: 0,
      maxY: height,
      minZ: maxZ - 0.2,
      maxZ: maxZ + 0.2,
    });

    // Left Wall (X = minX)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, height, depth), wallMat);
    leftWall.position.set(minX, height / 2, (minZ + maxZ) / 2);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    freezeStaticObject(leftWall);
    this.group.add(leftWall);

    this.physics.addStaticBox({
      id: 'bank_wall_left',
      minX: minX - 0.2,
      maxX: minX + 0.2,
      minY: 0,
      maxY: height,
      minZ,
      maxZ,
    });

    // Right Wall (X = maxX)
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, height, depth), wallMat);
    rightWall.position.set(maxX, height / 2, (minZ + maxZ) / 2);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    freezeStaticObject(rightWall);
    this.group.add(rightWall);

    this.physics.addStaticBox({
      id: 'bank_wall_right',
      minX: maxX - 0.2,
      maxX: maxX + 0.2,
      minY: 0,
      maxY: height,
      minZ,
      maxZ,
    });

    // Front Wall with Entrance (Z = minZ)
    // Left front section
    const frontLWidth = (width - 3.4) / 2;
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(frontLWidth, height, 0.35), wallMat);
    frontL.position.set(minX + frontLWidth / 2, height / 2, minZ);
    frontL.castShadow = true;
    frontL.receiveShadow = true;
    freezeStaticObject(frontL);
    this.group.add(frontL);

    this.physics.addStaticBox({
      id: 'bank_wall_front_l',
      minX,
      maxX: minX + frontLWidth,
      minY: 0,
      maxY: height,
      minZ: minZ - 0.2,
      maxZ: minZ + 0.2,
    });

    // Right front section
    const frontR = new THREE.Mesh(new THREE.BoxGeometry(frontLWidth, height, 0.35), wallMat);
    frontR.position.set(maxX - frontLWidth / 2, height / 2, minZ);
    frontR.castShadow = true;
    frontR.receiveShadow = true;
    freezeStaticObject(frontR);
    this.group.add(frontR);

    this.physics.addStaticBox({
      id: 'bank_wall_front_r',
      minX: maxX - frontLWidth,
      maxX,
      minY: 0,
      maxY: height,
      minZ: minZ - 0.2,
      maxZ: minZ + 0.2,
    });

    // Entrance Lintel above door
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 0.4), wallMat);
    lintel.position.set(centerX, height - 0.7, minZ);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    freezeStaticObject(lintel);
    this.group.add(lintel);

    // Neoclassical Columns flanking entrance
    const colGeo = new THREE.CylinderGeometry(0.32, 0.38, height, 12);
    for (const cx of [centerX - 2.2, centerX + 2.2]) {
      const col = new THREE.Mesh(colGeo, wallMat);
      col.position.set(cx, height / 2, minZ - 0.3);
      col.castShadow = true;
      freezeStaticObject(col);
      this.group.add(col);

      this.physics.addStaticBox({
        id: `bank_col_${cx}`,
        minX: cx - 0.35,
        maxX: cx + 0.35,
        minY: 0,
        maxY: height,
        minZ: minZ - 0.65,
        maxZ: minZ - 0.05,
      });
    }

    // Grand Entrance Pediment / Roof Header with Emerald & Gold Trim
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.45, depth + 0.8), trimMat);
    roofBase.position.set(centerX, height + 0.22, (minZ + maxZ) / 2);
    roofBase.castShadow = true;
    freezeStaticObject(roofBase);
    this.group.add(roofBase);

    const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.12, depth + 0.9), goldMat);
    goldStripe.position.set(centerX, height + 0.48, (minZ + maxZ) / 2);
    freezeStaticObject(goldStripe);
    this.group.add(goldStripe);

    // Main Arabic Bank Signboard: «بنك حسابي»
    this.buildMainSignboard(centerX, height - 0.4, minZ - 0.25);
  }

  private buildMainSignboard(x: number, y: number, z: number): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Emerald green luxury gradient
      const grad = ctx.createLinearGradient(0, 0, 512, 128);
      grad.addColorStop(0, '#064e3b');
      grad.addColorStop(0.5, '#047857');
      grad.addColorStop(1, '#064e3b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 128);

      // Gold border
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, 488, 104);

      // Gold emblem coin circle
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(64, 64, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ح', 64, 64);

      // Main Arabic Title
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('بنك حسابي', 480, 50);

      // English Subtitle
      ctx.fillStyle = '#ffffff';
      ctx.font = '500 20px sans-serif';
      ctx.fillText('BANK HESABI — KHARTOUM BRANCH', 480, 92);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.signTexture = tex;

    const signMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.3,
      emissive: '#047857',
      emissiveIntensity: 0.25,
    });
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 0.12), signMat);
    signMesh.position.set(x, y, z);
    signMesh.castShadow = true;
    freezeStaticObject(signMesh);
    this.group.add(signMesh);
  }

  private buildTellerCounter(): void {
    const { centerX } = BANK_BRANCH_BOUNDS;
    const cz = 39.4;
    const counterWidth = 5.6;
    const counterHeight = 1.15;
    const counterDepth = 0.85;

    // Mahogany counter base
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#451a03',
      roughness: 0.5,
    });
    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(counterWidth, counterHeight, counterDepth),
      woodMat
    );
    counterBase.position.set(centerX, counterHeight / 2, cz);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    freezeStaticObject(counterBase);
    this.group.add(counterBase);

    // Marble counter top
    const marbleMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.1,
    });
    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(counterWidth + 0.3, 0.08, counterDepth + 0.3),
      marbleMat
    );
    counterTop.position.set(centerX, counterHeight + 0.04, cz);
    counterTop.castShadow = true;
    freezeStaticObject(counterTop);
    this.group.add(counterTop);

    // Glass security partition with brass speaking frame
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.45,
      roughness: 0.08,
      metalness: 0.1,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      metalness: 0.7,
      roughness: 0.3,
    });

    const glassPartition = new THREE.Mesh(
      new THREE.BoxGeometry(counterWidth, 1.1, 0.06),
      glassMat
    );
    glassPartition.position.set(centerX, counterHeight + 0.65, cz);
    freezeStaticObject(glassPartition);
    this.group.add(glassPartition);

    // Window frame border
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(counterWidth, 0.08, 0.09), brassMat);
    frameTop.position.set(centerX, counterHeight + 1.2, cz);
    this.group.add(frameTop);

    // Service window sign
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 64;
    const sCtx = signCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#064e3b';
      sCtx.fillRect(0, 0, 256, 64);
      sCtx.strokeStyle = '#d97706';
      sCtx.lineWidth = 4;
      sCtx.strokeRect(4, 4, 248, 56);
      sCtx.fillStyle = '#fef08a';
      sCtx.font = 'bold 22px sans-serif';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText('نافذة 1 — خدمة العملاء والصرافة', 128, 32);
    }
    const winSignTex = new THREE.CanvasTexture(signCanvas);
    winSignTex.colorSpace = THREE.SRGBColorSpace;
    const winSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.42, 0.04),
      new THREE.MeshStandardMaterial({ map: winSignTex, roughness: 0.3 })
    );
    winSign.position.set(centerX, counterHeight + 1.45, cz - 0.05);
    this.group.add(winSign);

    // Physics collider for the counter
    this.physics.addStaticBox({
      id: 'bank_teller_counter',
      minX: centerX - counterWidth / 2 - 0.1,
      maxX: centerX + counterWidth / 2 + 0.1,
      minY: 0,
      maxY: counterHeight + 1.2,
      minZ: cz - counterDepth / 2 - 0.1,
      maxZ: cz + counterDepth / 2 + 0.1,
    });
  }

  private buildAtmMachine(): void {
    const { atmPos } = BANK_BRANCH_BOUNDS;
    const atmGroup = new THREE.Group();
    atmGroup.position.set(atmPos.x, 0, atmPos.z);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.4,
      metalness: 0.5,
    });
    const greenTrimMat = new THREE.MeshStandardMaterial({
      color: '#059669',
      emissive: '#047857',
      emissiveIntensity: 0.4,
    });

    // ATM housing
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.85, 0.6), bodyMat);
    body.position.set(0, 0.92, 0);
    body.castShadow = true;
    atmGroup.add(body);

    // Glowing Header
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.62), greenTrimMat);
    header.position.set(0, 1.7, 0);
    atmGroup.add(header);

    // Screen
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.65,
    });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.04), screenMat);
    screen.position.set(0, 1.25, -0.31);
    atmGroup.add(screen);

    // Keypad and card slot
    const keypad = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.25, 0.08),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.2 })
    );
    keypad.rotation.x = 0.4;
    keypad.position.set(0, 0.88, -0.28);
    atmGroup.add(keypad);

    freezeSubtree(atmGroup);
    this.group.add(atmGroup);

    this.physics.addStaticBox({
      id: 'bank_atm_col',
      minX: atmPos.x - 0.5,
      maxX: atmPos.x + 0.5,
      minY: 0,
      maxY: 1.9,
      minZ: atmPos.z - 0.4,
      maxZ: atmPos.z + 0.4,
    });
  }

  private buildInteriorProps(): void {
    const { centerX } = BANK_BRANCH_BOUNDS;

    // Queue Stanchions with velvet ropes
    const goldMat = new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.8, roughness: 0.2 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.8 });

    for (const qx of [centerX - 1.6, centerX + 1.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.95, 8), goldMat);
      pole.position.set(qx, 0.48, 36.8);
      pole.castShadow = true;
      this.group.add(pole);
    }

    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 8), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(centerX, 0.82, 36.8);
    this.group.add(rope);
  }

  private async spawnTellerNpc(charBuilder: CharacterBuilder): Promise<void> {
    const { tellerPos } = BANK_BRANCH_BOUNDS;

    // Build the Bank Teller Character: Ahmed the Teller
    this.tellerRig = charBuilder.buildSync(
      {
        id: 'npc_bank_teller_ahmed',
        appearance: {
          gender: 'male',
          skinTone: '#7c4d28',
          faceShape: 'oval',
          hairStyle: 'short_fade',
          hairColor: '#18181b',
          beardStyle: 'trimmed_full',
          eyebrowStyle: 'natural',
          facialDetail: 'none',
          heightMeters: 1.76,
        },
        outfit: {
          top: 'sudanese_jalabiya',
          topColor: '#ffffff',
          bottom: 'traditional_sirwal',
          bottomColor: '#ffffff',
          footwear: 'sudanese_markoub',
          footwearColor: '#451a03',
          headwear: 'embroidered_tagia',
          headwearColor: '#064e3b', // Bank green formal tagia
          accessory: 'none',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        assetId: 'bank_teller_ahmed',
        title: 'أحمد الصراف',
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: '',
        name: 'أحمد الصراف',
        hairStyle: 'طاقية',
        hairColor: '#18181b',
        skinColor: '#7c4d28',
        mustacheStyle: 'لحية',
        clothingStyle: 'جلابية',
        clothingColor: '#ffffff',
        pantsStyle: 'جلابية',
        shoesStyle: 'سفنجة',
        heightScale: 1.0,
        bulkScale: 1.0,
      }
    );

    this.tellerRig.root.position.set(tellerPos.x, tellerPos.y, tellerPos.z);
    this.tellerRig.root.rotation.y = tellerPos.yaw;
    this.group.add(this.tellerRig.root);

    // Nametag Sprite: «أحمد الصراف — موظف بنك حسابي»
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(6, 78, 59, 0.95)';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.fillRect(8, 8, 240, 48);
      ctx.strokeRect(8, 8, 240, 48);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('أحمد — موظف بنك حسابي', 128, 32);
    }
    const nameTex = new THREE.CanvasTexture(canvas);
    nameTex.colorSpace = THREE.SRGBColorSpace;
    const nameMat = new THREE.SpriteMaterial({ map: nameTex, depthTest: false, transparent: true });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.position.set(tellerPos.x, 2.15, tellerPos.z);
    nameSprite.scale.set(1.4, 0.35, 1);
    this.speechSprite = nameSprite;
    this.group.add(nameSprite);
  }

  private registerInteractions(): void {
    const { customerCounterPos, atmPos } = BANK_BRANCH_BOUNDS;

    // Physical Bank Teller Window Interaction
    this.interactions.register({
      id: 'bank_branch_teller',
      type: 'bank_teller',
      labelAr: 'بنك حسابي — موظف خدمة العملاء والصرافة',
      actionLabelAr: 'التحدث مع موظف البنك',
      position: new THREE.Vector3(customerCounterPos.x, 0, customerCounterPos.z),
      radius: 2.8,
    });

    // Outer 24/7 ATM Interaction
    this.interactions.register({
      id: 'bank_branch_atm',
      type: 'bank_atm',
      labelAr: 'صراف آلي — بنك حسابي (خدمة 24/7)',
      actionLabelAr: 'استخدام الصراف الآلي',
      position: new THREE.Vector3(atmPos.x, 0, atmPos.z - 0.7),
      radius: 2.4,
    });
  }

  public update(delta: number, playerPos?: THREE.Vector3): void {
    if (this.tellerRig && playerPos) {
      const { tellerPos } = BANK_BRANCH_BOUNDS;
      const dx = playerPos.x - tellerPos.x;
      const dz = playerPos.z - tellerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 8) {
        const targetAngle = Math.atan2(dx, dz);
        this.tellerRig.root.rotation.y = THREE.MathUtils.damp(
          this.tellerRig.root.rotation.y,
          targetAngle,
          4,
          delta
        );
      }
    }
  }

  public dispose(): void {
    if (this.signTexture) this.signTexture.dispose();
  }
}
