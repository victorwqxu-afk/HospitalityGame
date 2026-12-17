import { getEndlessTitleModifiers } from '../data/endlessTitles';
import type { LocalizedText, ScenarioId } from '../data/scenarios';
import { PERSONAS, type PersonaId } from '../data/personas';
import { getTotalRooms } from './expansions';
import type { GameEvent, GameState, MemberAppState, MemberAppTier } from './types';

export const MEMBER_APP_CONFIG = {
  v1_lite: {
    tier: 'v1_lite' as const,
    name: { zh: '基础会员小程序 / 轻量 App', en: 'Lite Member Mini-App (V1)' },
    devCost: 22000,
    influencerDiscountMult: 0.5,
    devDays: 2,
    dailyItOpex: 180,
    memberPoolCap: 120,
    conversionMult: 1.0,
    perkCostPerRoom: 15,
    matureBranchTrafficBonus: 0,
  },
  v2_native: {
    tier: 'v2_native' as const,
    name: { zh: '自研独立品牌会员 App', en: 'Native Brand Loyalty App (V2)' },
    directDevCost: 140000,
    upgradeFromV1Cost: 125000,
    devDays: 5,
    dailyItOpex: 550,
    conversionMult: 1.4,
    perkCostPerRoom: 10,
    matureBranchTrafficBonus: 0.08,
  },
} as const;

export const DEFAULT_MEMBER_APP_STATE: MemberAppState = {
  tier: 'none',
  devInProgress: null,
  pendingInitialMembers: 0,
};

export function getMemberAppDevCost(
  targetTier: 'v1_lite' | 'v2_native',
  currentTier: MemberAppTier,
  personaId: PersonaId,
): number {
  if (targetTier === 'v1_lite') {
    const base = MEMBER_APP_CONFIG.v1_lite.devCost;
    return personaId === 'influencer'
      ? Math.round(base * MEMBER_APP_CONFIG.v1_lite.influencerDiscountMult)
      : base;
  }
  return currentTier === 'v1_lite'
    ? MEMBER_APP_CONFIG.v2_native.upgradeFromV1Cost
    : MEMBER_APP_CONFIG.v2_native.directDevCost;
}

export function getMemberAppDevDays(targetTier: 'v1_lite' | 'v2_native'): number {
  return targetTier === 'v1_lite'
    ? MEMBER_APP_CONFIG.v1_lite.devDays
    : MEMBER_APP_CONFIG.v2_native.devDays;
}

export function getMemberAppDailyItOpex(
  state: Partial<Pick<GameState, 'memberAppState' | 'activeEndlessTitles'>>,
): number {
  const tier = state.memberAppState?.tier ?? 'none';
  if (tier === 'none') return 0;
  const base =
    tier === 'v2_native'
      ? MEMBER_APP_CONFIG.v2_native.dailyItOpex
      : MEMBER_APP_CONFIG.v1_lite.dailyItOpex;
  const mods = getEndlessTitleModifiers({ activeEndlessTitles: state.activeEndlessTitles ?? [] });
  return Math.round(base * mods.memberAppItOpexMultiplier);
}

export function getMemberAppConversionMult(
  state: Partial<Pick<GameState, 'memberAppState'>>,
): number {
  const tier = state.memberAppState?.tier ?? 'none';
  if (tier === 'none') return 0;
  if (tier === 'v2_native') return MEMBER_APP_CONFIG.v2_native.conversionMult;
  return MEMBER_APP_CONFIG.v1_lite.conversionMult;
}

export function getMemberAppPerkCost(
  state: Partial<Pick<GameState, 'memberAppState'>>,
): number {
  const tier = state.memberAppState?.tier ?? 'none';
  if (tier === 'v2_native') return MEMBER_APP_CONFIG.v2_native.perkCostPerRoom;
  return MEMBER_APP_CONFIG.v1_lite.perkCostPerRoom;
}

export function getMatureBranchAppTrafficMult(
  state: Partial<Pick<GameState, 'memberAppState'>>,
): number {
  return state.memberAppState?.tier === 'v2_native'
    ? 1 + MEMBER_APP_CONFIG.v2_native.matureBranchTrafficBonus
    : 1;
}

export function getMemberAppPoolCap(
  state: Pick<GameState, 'extraRooms' | 'baseTotalRooms' | 'hasAnnexAcquired'> &
    Partial<Pick<GameState, 'memberAppState'>>,
): number {
  const tier = state.memberAppState?.tier ?? 'none';
  if (tier === 'none') return 0;
  if (tier === 'v1_lite') return MEMBER_APP_CONFIG.v1_lite.memberPoolCap;
  return Math.max(1200, getTotalRooms(state) * 25);
}

export function computeInitialPendingMembers(
  scenarioInitialMemberPool: number,
  personaId: PersonaId,
): number {
  const persona = PERSONAS[personaId] ?? PERSONAS.auditor;
  return Math.max(0, scenarioInitialMemberPool + persona.memberPoolDelta);
}

export function advanceMemberAppDev(
  state: Pick<
    GameState,
    | 'memberAppState'
    | 'memberPool'
    | 'extraRooms'
    | 'baseTotalRooms'
    | 'hasAnnexAcquired'
    | 'scenarioId'
  >,
  nextDay: number,
): {
  nextAppState: MemberAppState;
  nextMemberPool: number;
  justLaunchedTier: 'v1_lite' | 'v2_native' | null;
  launchedDay: number;
  alerts: LocalizedText[];
} {
  const cur = state.memberAppState ?? DEFAULT_MEMBER_APP_STATE;
  if (!cur.devInProgress) {
    return {
      nextAppState: cur,
      nextMemberPool: state.memberPool,
      justLaunchedTier: null,
      launchedDay: 0,
      alerts: [],
    };
  }

  const remaining = cur.devInProgress.daysLeft - 1;
  if (remaining > 0) {
    return {
      nextAppState: {
        ...cur,
        devInProgress: { ...cur.devInProgress, daysLeft: remaining },
      },
      nextMemberPool: state.memberPool,
      justLaunchedTier: null,
      launchedDay: 0,
      alerts: [],
    };
  }

  const targetTier = cur.devInProgress.targetTier;
  const launchedAppState: MemberAppState = {
    tier: targetTier,
    devInProgress: null,
    pendingInitialMembers: 0,
  };
  const cap = getMemberAppPoolCap({
    ...state,
    memberAppState: launchedAppState,
  });
  const imported = cur.pendingInitialMembers ?? 0;
  const rawPool = (state.memberPool ?? 0) + imported;
  const nextMemberPool = Math.min(cap, Math.max(1, Math.round(rawPool * 10) / 10));

  const alerts: LocalizedText[] =
    targetTier === 'v1_lite'
      ? [
          {
            zh: `📱 【轻量会员 App 上线】直订会员池与限次招募正式解锁${
              imported > 0 ? `，首批 ${imported} 位意向老客已导入（上限 ${cap} 人）` : ''
            }，日 IT 运维 ¥${MEMBER_APP_CONFIG.v1_lite.dailyItOpex}。`,
            en: `📱 [Lite Member App Launched] Direct bookings & promos unlocked${
              imported > 0 ? `, importing ${imported} initial fans (cap ${cap})` : ''
            }. IT OpEx ¥${MEMBER_APP_CONFIG.v1_lite.dailyItOpex}/d.`,
          },
        ]
      : [
          {
            zh: `🚀 【自研独立会员 App 上线】突破 120 人上限、会员转化 +40%、礼遇成本降至 ¥10/间，成熟分店享 +8% 会员导流！`,
            en: `🚀 [Native Loyalty App V2 Launched] Pool cap lifted, +40% signup conversion, ¥10/room perks & +8% mature branch traffic!`,
          },
        ];

  return {
    nextAppState: launchedAppState,
    nextMemberPool,
    justLaunchedTier: targetTier,
    launchedDay: nextDay,
    alerts,
  };
}

export const MEMBER_APP_EVENTS: GameEvent[] = [
  {
    id: 'app_outsourcing_bug',
    title: '【轻量小程序并发卡顿崩溃】',
    titleI18n: { zh: '【小程序外包并发 Bug 崩溃】', en: '[IT Incident] Lite Mini-App Concurrency Bug' },
    category: 'crisis',
    categoryBadgeI18n: { zh: '数字基建 · 小程序故障', en: 'Digital · Mini-App Bug' },
    story:
      '今晚直订访客一集中下单，当年图便宜找外包写的轻量会员小程序突然白屏转圈，多位老客没法在微信核销下单！',
    storyI18n: {
      zh: '高峰时段轻量会员小程序突然出现并发卡顿报错，多位老客直订支付失败！',
      en: 'During evening check-in rush, your outsourced Lite Mini-App threw concurrency errors and froze checkout!',
    },
    isEligible: (s) => s.memberAppState?.tier === 'v1_lite',
    choices: [
      {
        id: 'app_hotfix_emergency',
        label: 'A. 连夜请高级架构师热修并发锁并补偿优惠券',
        labelI18n: {
          zh: 'A. 请工程师连夜热修并发 Bug 并补发安抚券',
          en: 'A. Pay Emergency Hotfix & Issue Recovery Vouchers',
        },
        tag: '热修维稳',
        tagI18n: { zh: '技术热修', en: 'Hotfix' },
        previewSummary: '支出一笔加急外包调试费，保住口碑并拉回直订信心',
        riskHint: {
          zh: '【付出技术加急热修费用 · 稳住会员体验与门店评分】',
          en: '[Emergency tech patch fee · Protects member trust and hotel rating]',
        },
        outcomeText: '工程师两小时上线内存缓存修复补丁，老客收到致歉心意券后很快重下单！',
        outcomeTextI18n: {
          zh: '工程师两小时上线补丁，老客收到致歉券后很快完成直订！',
          en: 'The patch shipped within two hours and members happily completed their direct bookings!',
        },
        effects: {
          cashDelta: -4200,
          ratingDelta: 0.03,
        },
      },
      {
        id: 'app_restart_throttle',
        label: 'B. 后台手动重启硬扛，叫客人先走电话登记',
        labelI18n: {
          zh: 'B. 重启服务端硬扛，引导客人改用电话或平台下单',
          en: 'B. Reboot Server & Ask Guests to Call Front Desk',
        },
        tag: '凑合硬扛',
        tagI18n: { zh: '重启硬扛', en: 'Reboot' },
        previewSummary: '不花额外技术费，但老客体验受损且明日私域热度下降',
        riskHint: {
          zh: '【零修复现金支出 · 口碑微降且短期私域留客变慢】',
          en: '[Zero repair cash · Mild rating drop and slower member signups]',
        },
        outcomeText: '电话登记手忙脚乱错了两间房型，老客吐槽“不如直接上自研独立 App”。',
        outcomeTextI18n: {
          zh: '手工记账又慢又乱，老客纷纷吐槽“这小程序该升级独立 App 了”。',
          en: 'Manual phone logs frustrated guests who complained the mini-app needs a proper upgrade.',
        },
        effects: {
          ratingDelta: -0.14,
          grantBuff: {
            id: 'app_bug_hangover',
            label: '小程序故障阴霾',
            description: '外包小程序故障导致明日直订老客需求微降',
            remainingDays: 2,
            memberDemandMultMod: -0.18,
          },
        },
      },
    ],
  },
  {
    id: 'app_peak_crash',
    title: '【自研 App 旺季服务器 502 宕机】',
    titleI18n: { zh: '【自研 App 旺季 502 宕机告警】', en: '[IT Incident] Native App Peak-Hour 502 Outage' },
    category: 'crisis',
    categoryBadgeI18n: { zh: '数字基建 · 云架构扩容', en: 'Digital · Cloud Ops' },
    story:
      '全店高热度引爆了自研 App 的会员抢房流量，云数据库 CPU 飙到 100% 并弹出 502 报错！必须立刻决定是否买高配弹性扩容包。',
    storyI18n: {
      zh: '旺季客流涌入导致自研 App 数据库 CPU 爆表，全线返回 502 网关超时！',
      en: 'Peak demand overwhelmed your Native App servers—database CPU hit 100% and returned 502 timeouts!',
    },
    isEligible: (s) => s.memberAppState?.tier === 'v2_native',
    choices: [
      {
        id: 'app_cloud_autoscale',
        label: 'A. 立即采购高配弹性云节点扩容护航高峰期',
        labelI18n: {
          zh: 'A. 立刻升级高配云数据库并开启弹性负载均衡',
          en: 'A. Spin Up High-Tier Cloud Autoscale Cluster',
        },
        tag: '弹性扩容',
        tagI18n: { zh: '高配保驾', en: 'Autoscale' },
        previewSummary: '支付云资源扩容账单，瞬间秒恢复并巩固直订增长',
        riskHint: {
          zh: '【支出弹性云主机扩容费 · 秒级恢复并小幅提升会员口碑转化】',
          en: '[Pays cloud scaling surge cost · Instant recovery + slight rating/member boost]',
        },
        outcomeText: '一分钟弹性扩容生效，App 下单丝滑如初，反倒吸纳了一批新注册会员！',
        outcomeTextI18n: {
          zh: '一分钟弹性扩容生效，App 下单丝滑如初，反倒吸纳了一批新注册会员！',
          en: 'Autoscale kicked in within a minute; seamless checkout even brought fresh member signups!',
        },
        effects: {
          cashDelta: -7500,
          ratingDelta: 0.06,
          memberPoolDelta: 8,
        },
      },
      {
        id: 'app_wait_peak_out',
        label: 'B. 限流降级关闭积分与领券，熬过今晚峰值期',
        labelI18n: {
          zh: 'B. 紧急限流停用非核心页面，等深夜流量回落',
          en: 'B. Shed Traffic & Wait Out Peak Hours',
        },
        tag: '省钱降级',
        tagI18n: { zh: '降级保底', en: 'Throttle' },
        previewSummary: '不花云扩容费用，但失去部分会员口碑并导致短期直订降温',
        riskHint: {
          zh: '【零云扩容现金开销 · 口碑受挫且短期会员活跃度走低】',
          en: '[Zero cloud spend · Rating drop and short-term member demand chill]',
        },
        outcomeText: '虽然省了云服务加急费，但不少钻石会员刷不出订单怒转其他酒店。',
        outcomeTextI18n: {
          zh: '虽然省了加急费，但一批钻石会员打不开页面只好转订竞品。',
          en: 'Saved the server bill, yet loyal members bounced to competitors during checkout timeout.',
        },
        effects: {
          ratingDelta: -0.22,
          grantBuff: {
            id: 'app_502_aftermath',
            label: 'App 宕机余波',
            description: '服务器降级导致未来两日会员直订意愿明显下滑',
            remainingDays: 2,
            memberDemandMultMod: -0.25,
          },
        },
      },
    ],
  },
];

export function sanitizeScenarioPendingMembers(
  scenarioId: ScenarioId,
  personaId: PersonaId,
  rawScenarioPool: number,
): number {
  void scenarioId;
  return computeInitialPendingMembers(rawScenarioPool, personaId);
}
