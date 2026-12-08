import * as THREE from 'three';
import { NpcRelationshipRecord } from '../../types/player';

export type NpcFsmState = 'Patrol' | 'Work' | 'Rest' | 'Converse';
export type NpcLodTier = 'high' | 'medium' | 'low';

export interface NpcDialogueChoice {
  id: string;
  textAr: string;
  replyAr: string;
  affinityDelta: number;
  trustDelta: number;
  memoryTagAr: string;
  costSdg?: number;
}

export interface NpcBrainProfile {
  npcId: string;
  nameAr: string;
  roleAr: string;
  workplacePos: THREE.Vector3;
  restPos: THREE.Vector3;
  needs: {
    energy: number; // 0..100
    social: number; // 0..100
    workDrive: number; // 0..100
  };
  fsmState: NpcFsmState;
  lodTier: NpcLodTier;
  dialogueOptions: NpcDialogueChoice[];
}

// Unified Game Time System: 2 real minutes = 1 in-game hour (1 in-game day = 48 real minutes)
export const GAME_MINUTES_PER_REAL_SECOND = 0.5;
export const REAL_MINUTES_PER_GAME_DAY = 48;

export function formatGameClockAr(minutesOfDay: number): string {
  const m = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
}

export class NpcAiSystem {
  private gameTimeMinutes = 540; // Starts at 09:00 AM
  public readonly profiles = new Map<string, NpcBrainProfile>();

  constructor(initialMinutes = 540) {
    this.gameTimeMinutes = initialMinutes;
    this.registerDefaultProfiles();
  }

  public setGameTimeMinutes(minutes: number): void {
    this.gameTimeMinutes = ((minutes % 1440) + 1440) % 1440;
  }

  public getGameTimeMinutes(): number {
    return this.gameTimeMinutes;
  }

  private registerDefaultProfiles(): void {
    const specs: Array<Omit<NpcBrainProfile, 'needs' | 'fsmState' | 'lodTier'>> = [
      {
        npcId: 'npc_street_woman',
        nameAr: 'أميرة — متجولة على الكورنيش',
        roleAr: 'من أهالي الخرطوم',
        workplacePos: new THREE.Vector3(-12, 0, -18.5),
        restPos: new THREE.Vector3(-22, 0, -18.5),
        dialogueOptions: [
          {
            id: 'greet_warm',
            textAr: 'صباح الخير يا خالة أميرة، كيف الجو على النيل اليوم؟',
            replyAr: 'أهلاً بولدي! النسيم على الكورنيش جميل والطرق مفتوحة، ربنا يوفقك في مشوارك.',
            affinityDelta: 8,
            trustDelta: 6,
            memoryTagAr: 'بادرك بالتحية اللطيفة على كورنيش النيل',
          },
          {
            id: 'ask_corniche',
            textAr: 'وين أفضل مكان للقيادة والتمشية؟',
            replyAr: 'شارع النيل ممتد شرقاً وغرباً على ضفاف النهر، ومساحات الخرطوم المفتوحة ممتازة لتجربة المركبات.',
            affinityDelta: 5,
            trustDelta: 5,
            memoryTagAr: 'سأل عن طرق الخرطوم والكورنيش',
          },
          {
            id: 'gift_dates',
            textAr: 'تفضلي كيس تمر بركاوي هدية (50 SDG)',
            replyAr: 'كتر خيرك يا زول! هديتك على الراس، ما حننسى كرمك أبداً.',
            affinityDelta: 15,
            trustDelta: 12,
            memoryTagAr: 'أهداها تمر بركاوي على الكورنيش',
            costSdg: 50,
          },
        ],
      },
      {
        npcId: 'npc_osman',
        nameAr: 'العم عثمان — خبير الخرطوم',
        roleAr: 'دليل الطرق والمعالم',
        workplacePos: new THREE.Vector3(6, 0, 13.0),
        restPos: new THREE.Vector3(-2, 0, 11.5),
        dialogueOptions: [
          {
            id: 'greet_osman',
            textAr: 'حبابك عم عثمان، كيف حركة الشوارع اليوم؟',
            replyAr: 'الحمد لله الشوارع منظمة ومفتوحة! تقدر تجرب المركبات من المعرض أو تعبي بنزين من المحطة.',
            affinityDelta: 8,
            trustDelta: 6,
            memoryTagAr: 'ناقش حركة الطرق في الخرطوم',
          },
          {
            id: 'ask_vehicles',
            textAr: 'أين أجد ورشة الصيانة ومحطة الوقود؟',
            replyAr: 'ورشة الصيانة ومعرض المركبات على يسار الشارع الرئيسي، ومحطة الوقود على اليمين.',
            affinityDelta: 6,
            trustDelta: 8,
            memoryTagAr: 'استفسر عن مواقع الصيانة والوقود',
          },
          {
            id: 'gift_coffee',
            textAr: 'عزومة جبنة سودانية بالهيل (50 SDG)',
            replyAr: 'جبنة أصيلة من يد طيبة! لو احتجت أي مساعدة في الطرق أنا في خدمتك.',
            affinityDelta: 14,
            trustDelta: 12,
            memoryTagAr: 'عزمه على فنجان جبنة',
            costSdg: 50,
          },
        ],
      },
      {
        npcId: 'npc_street_doctor',
        nameAr: 'د. طارق — متجول في الحي',
        roleAr: 'طبيب مسعف',
        workplacePos: new THREE.Vector3(-48, 0, 66.2),
        restPos: new THREE.Vector3(-40, 0, 66.2),
        dialogueOptions: [
          {
            id: 'greet_doc',
            textAr: 'يعطيك العافية دكتور، كيف الوضع الصحي اليوم؟',
            replyAr: 'الله يعافيك! اهتم بشرب الماء البارد عند انخفاض الطاقة وقُد بحذر في التقاطعات.',
            affinityDelta: 8,
            trustDelta: 7,
            memoryTagAr: 'تبادل معه التحية في الميدان',
          },
          {
            id: 'ask_health',
            textAr: 'كيف أحافظ على لياقتي أثناء المشي؟',
            replyAr: 'حافظ على المشي المتوازن وارتدِ ملابس مريحة واستخدم الماء من الحقيبة عند التعب.',
            affinityDelta: 6,
            trustDelta: 6,
            memoryTagAr: 'استشاره في اللياقة والطاقة',
          },
        ],
      },
      {
        npcId: 'npc_street_police',
        nameAr: 'الملازم خالد — دورية المرور',
        roleAr: 'ضابط مرور وسلامة',
        workplacePos: new THREE.Vector3(-24, 0, 66.2),
        restPos: new THREE.Vector3(-16, 0, 66.2),
        dialogueOptions: [
          {
            id: 'greet_police',
            textAr: 'تحية طيبة حضرة الضابط، كيف حالة المرور؟',
            replyAr: 'المرور منساب والقيادة الآمنة تحافظ على سلامة الجميع. انتبه عند الدوران في شارع النيل.',
            affinityDelta: 7,
            trustDelta: 8,
            memoryTagAr: 'التزم بإرشادات المرور والسلامة',
          },
          {
            id: 'ask_safety',
            textAr: 'هل الطريق ممهد للقيادة السريعة؟',
            replyAr: 'تأكد دائماً من سلامة المكابح وحالة المركبة وتجنب الاصطدام بالأرصفة والأعمدة.',
            affinityDelta: 5,
            trustDelta: 6,
            memoryTagAr: 'سأل عن إرشادات السلامة المرورية',
          },
        ],
      },
      {
        npcId: 'npc_street_kid',
        nameAr: 'يوسف — شاب من الخرطوم',
        roleAr: 'هاوي استكشاف',
        workplacePos: new THREE.Vector3(48, 0, 66.2),
        restPos: new THREE.Vector3(38, 0, 66.2),
        dialogueOptions: [
          {
            id: 'greet_kid',
            textAr: 'أهلاً يا بطل، كيف يومك اليوم؟',
            replyAr: 'الحمد لله ممتاز! أنا بتفرج على السيارات والدراجات في الشارع الرئيسي.',
            affinityDelta: 10,
            trustDelta: 8,
            memoryTagAr: 'شجعه على النشاط والحيوية',
          },
          {
            id: 'gift_snack',
            textAr: 'خد مصروف عصير وكركديه (40 SDG)',
            replyAr: 'شكراً جزيلاً يا كابتن! ربنا يسعدك.',
            affinityDelta: 16,
            trustDelta: 10,
            memoryTagAr: 'أهداه مصروف عصير',
            costSdg: 40,
          },
        ],
      },
    ];

    for (const s of specs) {
      this.profiles.set(s.npcId, {
        ...s,
        needs: { energy: 85, social: 70, workDrive: 75 },
        fsmState: 'Patrol',
        lodTier: 'high',
      });
    }
  }

  public advanceClock(deltaSeconds: number): number {
    this.gameTimeMinutes =
      (this.gameTimeMinutes + deltaSeconds * GAME_MINUTES_PER_REAL_SECOND) % 1440;
    return this.gameTimeMinutes;
  }

  public evaluateLod(distanceMeters: number): NpcLodTier {
    if (distanceMeters < 28) return 'high';
    if (distanceMeters < 65) return 'medium';
    return 'low';
  }

  public updateNpcBrain(
    npcId: string,
    distToPlayer: number,
    deltaSeconds: number
  ): { state: NpcFsmState; lod: NpcLodTier; scheduleLabelAr: string } {
    const profile = this.profiles.get(npcId);
    const lod = this.evaluateLod(distToPlayer);
    if (!profile) {
      return { state: distToPlayer <= 3.1 ? 'Converse' : 'Patrol', lod, scheduleLabelAr: 'دورية' };
    }
    profile.lodTier = lod;

    const hour = Math.floor(this.gameTimeMinutes / 60);
    let scheduleLabelAr = 'تجول صباحي';
    if (hour >= 8 && hour < 15) {
      scheduleLabelAr = 'حركة النهار';
      profile.needs.workDrive = Math.min(100, profile.needs.workDrive + deltaSeconds * 1.5);
      profile.needs.energy = Math.max(20, profile.needs.energy - deltaSeconds * 0.4);
    } else if (hour >= 15 && hour < 19) {
      scheduleLabelAr = 'جولة العصر على الكورنيش';
      profile.needs.energy = Math.min(100, profile.needs.energy + deltaSeconds * 1.1);
    } else {
      scheduleLabelAr = 'جولة مسائية هادئة';
      profile.needs.energy = Math.max(15, profile.needs.energy - deltaSeconds * 0.5);
    }

    if (distToPlayer <= 3.1) {
      profile.fsmState = 'Converse';
      profile.needs.social = Math.min(100, profile.needs.social + deltaSeconds * 4);
    } else if (profile.needs.energy < 32 || hour >= 23 || hour < 5) {
      profile.fsmState = 'Rest';
      profile.needs.energy = Math.min(100, profile.needs.energy + deltaSeconds * 2.8);
    } else if (hour >= 8 && hour < 15 && profile.needs.workDrive > 65) {
      profile.fsmState = 'Work';
    } else {
      profile.fsmState = 'Patrol';
    }

    return { state: profile.fsmState, lod, scheduleLabelAr };
  }

  public getDefaultRelationship(npcId: string): NpcRelationshipRecord {
    const prof = this.profiles.get(npcId);
    return {
      npcId,
      nameAr: prof?.nameAr ?? 'مواطن سوداني',
      affinity: 45,
      trust: 40,
      lastMoodAr: 'ودي',
      memories: ['التقيتم حديثاً في الخرطوم'],
      conversationsCount: 0,
    };
  }
}
