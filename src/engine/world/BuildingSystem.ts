import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { DynamicObstacle } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';
import { AnimationStateMachine } from '../character/AnimationStateMachine';
import { CharacterBuilder, CharacterRig } from '../character/CharacterBuilder';
import { NpcAiSystem } from './NpcAiSystem';
import { CharacterConfig } from '../../types/character';
import { PolyEditorCustomization } from '../../types/poly';

export type StreetNpcRole = 'woman' | 'worker' | 'doctor' | 'police' | 'kid';

interface StreetNpcHandle {
  group: THREE.Group;
  rig: CharacterRig;
  animator: AnimationStateMachine;
  speechSprite: THREE.Sprite;
}

interface PatrollingNpc {
  id: string;
  handle: StreetNpcHandle;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  speed: number;
  walkPhase: number;
  talkPhase: number;
  pauseTimer: number;
  lodTickCounter: number;
  animAccumDt: number;
  greetingAr: string;
}

function createNpcSpeechBubble(textAr: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(20, 16, 12, 0.9)';
    ctx.strokeStyle = '#d69f4c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 52, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#faf6ee';
    ctx.font = 'bold 21px "IBM Plex Sans Arabic", "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(textAr, 128, 35, 220);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.55, 0.44, 1);
  sprite.visible = false;
  return sprite;
}

function buildNpcCustomization(slot: StreetNpcRole, labelAr: string): PolyEditorCustomization {
  const base: PolyEditorCustomization = {
    assetId: `npc_${slot}`,
    title: labelAr,
    glbUrl: 'procedural://sudan_humanoid',
    thumbnailUrl: '',
    name: labelAr,
    hairStyle: 'قصير',
    hairColor: '#191411',
    skinColor: '#7a4b2a',
    mustacheStyle: 'بدون',
    clothingStyle: 'قميص',
    clothingColor: '#e2d7c5',
    pantsStyle: 'قماش',
    shoesStyle: 'كوتشي',
    heightScale: 1.0,
    bulkScale: 1.0,
  };

  if (slot === 'woman') {
    return {
      ...base,
      skinColor: '#86532f',
      hairStyle: 'طويل',
      clothingStyle: 'توب سوداني',
      clothingColor: '#b45309',
      pantsStyle: 'قماش',
      shoesStyle: 'سفنجة',
      heightScale: 0.96,
      bulkScale: 0.95,
    };
  }
  if (slot === 'worker') {
    return {
      ...base,
      skinColor: '#6d3f22',
      hairStyle: 'طاقية',
      mustacheStyle: 'شنب تقيل',
      clothingStyle: 'جلابية',
      clothingColor: '#f4efe6',
      pantsStyle: 'جلابية',
      shoesStyle: 'سفنجة',
      heightScale: 1.02,
      bulkScale: 1.04,
    };
  }
  if (slot === 'doctor') {
    return {
      ...base,
      skinColor: '#7d4d2c',
      hairStyle: 'قصير',
      mustacheStyle: 'شنب خفيف',
      clothingStyle: 'لبس طبيب',
      clothingColor: '#f8fafc',
      pantsStyle: 'قماش',
      shoesStyle: 'جزمة',
    };
  }
  if (slot === 'police') {
    return {
      ...base,
      skinColor: '#6a3c1f',
      hairStyle: 'كاب',
      mustacheStyle: 'لحية',
      clothingStyle: 'لبس شرطة',
      clothingColor: '#1e3a5f',
      pantsStyle: 'قماش',
      shoesStyle: 'جزمة',
      heightScale: 1.03,
      bulkScale: 1.06,
    };
  }
  return {
    ...base,
    skinColor: '#8d5524',
    hairStyle: 'كيرلي',
    clothingStyle: 'تيشيرت',
    clothingColor: '#0284c7',
    pantsStyle: 'جينز',
    shoesStyle: 'كوتشي',
    heightScale: 0.86,
    bulkScale: 0.88,
  };
}

/**
 * BuildingSystem (Refactored to Street Population & Ambient Citizen AI):
 * All buildings, interiors, and misplaced outdoor furniture have been removed.
 * Retains purely local procedural Khartoum street citizens and dynamic obstacle reporting.
 */
export class BuildingSystem {
  public readonly group = new THREE.Group();
  public readonly npcAi = new NpcAiSystem();
  private patrollingNpcs: PatrollingNpc[] = [];
  private npcPositionsScratch: { x: number; z: number }[] = [];

  constructor(
    private assets: AssetManager,
    private interactions: InteractionSystem
  ) {
    this.group.name = 'StreetPopulationRoot';
  }

  public getNpcPositions(): { x: number; z: number }[] {
    while (this.npcPositionsScratch.length < this.patrollingNpcs.length) {
      this.npcPositionsScratch.push({ x: 0, z: 0 });
    }
    this.npcPositionsScratch.length = this.patrollingNpcs.length;
    for (let i = 0; i < this.patrollingNpcs.length; i++) {
      const pos = this.patrollingNpcs[i].handle.group.position;
      this.npcPositionsScratch[i].x = pos.x;
      this.npcPositionsScratch[i].z = pos.z;
    }
    return this.npcPositionsScratch;
  }

  public appendDynamicObstacles(out: DynamicObstacle[]): void {
    for (let i = 0; i < this.patrollingNpcs.length; i++) {
      const npc = this.patrollingNpcs[i];
      const pos = npc.handle.group.position;
      out.push({
        id: npc.id,
        x: pos.x,
        z: pos.z,
        radius: 0.42,
        maxY: 1.85,
      });
    }
  }

  public spawnStreetNpcSquad(): void {
    const streetNpcs: {
      slot: StreetNpcRole;
      waypoints: [number, number][];
      speed: number;
      id: string;
      labelAr: string;
      greetingAr: string;
    }[] = [
      {
        slot: 'woman',
        waypoints: [
          [-22, -18.5],
          [-6, -18.5],
          [10, -18.5],
          [-6, -18.5],
        ],
        speed: 1.25,
        id: 'npc_street_woman',
        labelAr: 'أميرة — متجولة على الكورنيش',
        greetingAr: 'السلام عليكم',
      },
      {
        slot: 'worker',
        waypoints: [
          [-2, 11.5],
          [14, 11.5],
          [14, 14.0],
          [-2, 14.0],
        ],
        speed: 1.15,
        id: 'npc_osman',
        labelAr: 'العم عثمان — خبير الخرطوم',
        greetingAr: 'أهلاً بيك في الخرطوم',
      },
      {
        slot: 'doctor',
        waypoints: [
          [-53, 66.2],
          [-38, 66.2],
        ],
        speed: 1.2,
        id: 'npc_street_doctor',
        labelAr: 'د. طارق — متجول في الحي',
        greetingAr: 'الحمد لله على السلامة',
      },
      {
        slot: 'police',
        waypoints: [
          [-36, 66.2],
          [-21, 66.2],
        ],
        speed: 1.18,
        id: 'npc_street_police',
        labelAr: 'الملازم خالد — دورية المرور',
        greetingAr: 'أهلاً بك، القيادة آمنة',
      },
      {
        slot: 'kid',
        waypoints: [
          [38, 66.2],
          [54, 66.2],
        ],
        speed: 1.5,
        id: 'npc_street_kid',
        labelAr: 'يوسف — شاب من الخرطوم',
        greetingAr: 'السلام عليكم يا كابتن!',
      },
    ];

    const charBuilder = new CharacterBuilder(this.assets);

    for (const s of streetNpcs) {
      const start = s.waypoints[0];
      const next = s.waypoints[1] ?? start;
      const startYaw = Math.atan2(next[0] - start[0], next[1] - start[1]);

      const custom = buildNpcCustomization(s.slot, s.labelAr);
      const npcConfig: CharacterConfig = {
        id: s.id,
        appearance: {
          gender: s.slot === 'woman' ? 'female' : 'male',
          skinTone: custom.skinColor,
          faceShape: 'oval',
          hairStyle: 'short_fade',
          hairColor: custom.hairColor,
          beardStyle: 'none',
          eyebrowStyle: 'natural',
          facialDetail: 'none',
          heightMeters: 1.75 * custom.heightScale,
        },
        outfit: {
          top: 'casual_shirt',
          topColor: custom.clothingColor,
          bottom: 'traditional_sirwal',
          bottomColor: '#334155',
          footwear: 'urban_sneakers',
          footwearColor: '#1e293b',
          headwear: 'none',
          headwearColor: '#f8fafc',
          accessory: 'none',
        },
        poly: custom,
        createdAt: '2026-01-01T00:00:00.000Z',
      };
      const rig = charBuilder.buildSync(npcConfig, custom);
      rig.root.position.set(start[0], 0, start[1]);
      rig.root.rotation.y = startYaw;
      this.group.add(rig.root);

      const speechSprite = createNpcSpeechBubble(s.greetingAr);
      speechSprite.position.set(0, 2.18, 0);
      rig.root.add(speechSprite);

      this.patrollingNpcs.push({
        id: s.id,
        handle: {
          group: rig.root,
          rig,
          animator: new AnimationStateMachine(),
          speechSprite,
        },
        waypoints: s.waypoints.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
        wpIndex: 1 % s.waypoints.length,
        speed: s.speed,
        walkPhase: Math.random() * Math.PI * 2,
        talkPhase: Math.random() * Math.PI * 2,
        pauseTimer: 0,
        lodTickCounter: this.patrollingNpcs.length % 4,
        animAccumDt: 0,
        greetingAr: s.greetingAr,
      });

      this.interactions.register({
        id: s.id,
        type: 'npc_dialogue',
        targetId: s.id,
        labelAr: s.labelAr,
        actionLabelAr: 'تحدث وحوار',
        position: new THREE.Vector3(start[0], 0, start[1]),
        radius: 2.9,
      });
    }
  }

  public update(delta: number, _elapsed: number, playerOrVehiclePos?: THREE.Vector3): void {
    const dt = Math.min(delta, 0.05);
    this.npcAi.advanceClock(dt);

    for (let i = 0; i < this.patrollingNpcs.length; i++) {
      const npc = this.patrollingNpcs[i];
      npc.lodTickCounter = (npc.lodTickCounter + 1) % 4;
      npc.animAccumDt += dt;
      const pos = npc.handle.group.position;
      const distToPlayer = playerOrVehiclePos
        ? Math.hypot(playerOrVehiclePos.x - pos.x, playerOrVehiclePos.z - pos.z)
        : 999;

      const ai = this.npcAi.updateNpcBrain(npc.id, distToPlayer, dt);
      const isCloseToPlayer = distToPlayer <= 5.2;
      const isConversing = distToPlayer <= 3.1;

      if (distToPlayer <= 12) {
        const mat = npc.handle.speechSprite.material as THREE.SpriteMaterial;
        const targetOpacity = isCloseToPlayer ? 1 : 0;
        mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOpacity, 9, dt);
        npc.handle.speechSprite.visible = mat.opacity > 0.03;
      } else if (npc.handle.speechSprite.visible) {
        const mat = npc.handle.speechSprite.material as THREE.SpriteMaterial;
        mat.opacity = 0;
        npc.handle.speechSprite.visible = false;
      }

      const skipFacial = distToPlayer > 18;

      if (isConversing && playerOrVehiclePos) {
        const targetYaw = Math.atan2(
          playerOrVehiclePos.x - pos.x,
          playerOrVehiclePos.z - pos.z
        );
        let diff = ((targetYaw - npc.handle.group.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        npc.handle.group.rotation.y += diff * Math.min(1, dt * 8);
        npc.talkPhase += dt * 3.8;

        const stepDt = npc.animAccumDt;
        npc.animAccumDt = 0;
        npc.handle.animator.update(npc.handle.rig, stepDt, {
          horizontalSpeed: 0,
          verticalVelocity: 0,
          isGrounded: true,
          turnDeltaYaw: 0,
          isCrouching: false,
          isSitting: false,
          isCarrying: false,
          isTalking: true,
          isInteracting: false,
          transitionState: 'none',
          standingUpTimer: 0,
          lookPitch: 0,
          skipFacial,
        });
      } else {
        const target = npc.waypoints[npc.wpIndex];
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const distToWp = Math.hypot(dx, dz);

        const shouldAnimate =
          ai.lod === 'high' ||
          (ai.lod === 'medium' && (npc.lodTickCounter & 1) === 0) ||
          npc.lodTickCounter === 0;

        if (distToWp < 0.35 || ai.state === 'Rest') {
          npc.pauseTimer += dt;
          if (npc.pauseTimer >= 1.1 && ai.state !== 'Rest') {
            npc.pauseTimer = 0;
            npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
          }
          npc.walkPhase += dt * 2.0;
          if (shouldAnimate) {
            const stepDt = npc.animAccumDt;
            npc.animAccumDt = 0;
            npc.handle.animator.update(npc.handle.rig, stepDt, {
              horizontalSpeed: 0,
              verticalVelocity: 0,
              isGrounded: true,
              turnDeltaYaw: 0,
              isCrouching: false,
              isSitting: false,
              isCarrying: false,
              isTalking: false,
              isInteracting: false,
              transitionState: 'none',
              standingUpTimer: 0,
              lookPitch: 0,
              skipFacial,
            });
          }
        } else {
          const speedScale = ai.state === 'Work' ? 1.12 : 1.0;
          const step = Math.min(distToWp, npc.speed * speedScale * dt);
          pos.x += (dx / distToWp) * step;
          pos.z += (dz / distToWp) * step;

          const moveYaw = Math.atan2(dx, dz);
          let diff = ((moveYaw - npc.handle.group.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          npc.handle.group.rotation.y += diff * Math.min(1, dt * 8);

          npc.walkPhase += dt * 6.8;
          if (shouldAnimate) {
            const stepDt = npc.animAccumDt;
            npc.animAccumDt = 0;
            npc.handle.animator.update(npc.handle.rig, stepDt, {
              horizontalSpeed: npc.speed * speedScale,
              verticalVelocity: 0,
              isGrounded: true,
              turnDeltaYaw: 0,
              isCrouching: false,
              isSitting: false,
              isCarrying: false,
              isTalking: false,
              isInteracting: false,
              transitionState: 'none',
              standingUpTimer: 0,
              lookPitch: 0,
              skipFacial,
            });
          }
        }
      }

      const interact = this.interactions.getById(npc.id);
      if (interact) {
        interact.position.set(pos.x, 0, pos.z);
      }
    }
  }

  public dispose(): void {
    for (const npc of this.patrollingNpcs) {
      npc.handle.rig.dispose?.();
      const sm = npc.handle.speechSprite.material as THREE.SpriteMaterial;
      sm.map?.dispose();
      sm.dispose();
    }
    this.patrollingNpcs.length = 0;
  }
}
