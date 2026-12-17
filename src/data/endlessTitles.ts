import type { DailyAuditResult, EndlessTitleId, GameState } from '../engine/types';
import { ENDLESS_V2_BALANCE } from './endlessV2';
import type { LocalizedText } from './scenarios';

export type { EndlessTitleId } from '../engine/types';

export interface EndlessTitleConfig {
  id: EndlessTitleId;
  icon: string;
  isDoubleEdged: boolean;
  name: LocalizedText;
  condition: LocalizedText;
  proTag: LocalizedText;
  conTag?: LocalizedText;
}

export const ENDLESS_TITLES: Record<EndlessTitleId, EndlessTitleConfig> = {
  billion_valuation: {
    id: 'billion_valuation',
    icon: '👑',
    isDoubleEdged: false,
    name: { zh: '十亿估值推手', en: 'Valuation Mogul' },
    condition: {
      zh: '累计老板身价达到 ¥2,000,000',
      en: 'Reach ¥2,000,000 accumulated Owner Valuation',
    },
    proTag: {
      zh: '全店公允房价 +5%',
      en: '+5% hotel fair price anchor',
    },
  },
  high_leverage_gambler: {
    id: 'high_leverage_gambler',
    icon: '🏦',
    isDoubleEdged: false,
    name: { zh: '高杠杆赌徒', en: 'Leverage Virtuoso' },
    condition: {
      zh: '背负 ≥¥400,000 副楼按揭并还清全部 6 期',
      en: 'Carry ≥¥400k annex mortgage & repay all 6 installments',
    },
    proTag: {
      zh: '后续过桥借款利息减半',
      en: '50% lower interest on future bridge loans',
    },
  },
  iron_gop_master: {
    id: 'iron_gop_master',
    icon: '🛡️',
    isDoubleEdged: false,
    name: { zh: '铁腕 GOP 大师', en: 'Iron GOP Master' },
    condition: {
      zh: '连续 2 次半月考核 GOP 净利率 > 35%',
      en: 'Beat 35% GOP margin in 2 consecutive 15-day checks',
    },
    proTag: {
      zh: '董事会信任上限 +1',
      en: '+1 max Board Trust shield',
    },
  },
  ota_terminator: {
    id: 'ota_terminator',
    icon: '⚔️',
    isDoubleEdged: true,
    name: { zh: 'OTA 终结者', en: 'OTA Terminator' },
    condition: {
      zh: '无尽模式连续 10 天自有会员房量占比 > 85%',
      en: 'Over 85% member share for 10 consecutive Endless days',
    },
    proTag: {
      zh: '自有会员复购与公允价 +12%',
      en: '+12% member demand & fair rate',
    },
    conTag: {
      zh: 'OTA 彻底断流封杀，私域维护费 +30%',
      en: 'OTA permanently disabled & +30% CRM cost',
    },
  },
  tightrope_tycoon: {
    id: 'tightrope_tycoon',
    icon: '🎩',
    isDoubleEdged: true,
    name: { zh: '走钢丝的红顶商人', en: 'Tightrope Tycoon' },
    condition: {
      zh: '无尽模式连续 5 天收盘现金 <¥30,000 且 RevPAR >¥400',
      en: 'Close <¥30k cash & >¥400 RevPAR for 5 straight days',
    },
    proTag: {
      zh: '危机公关赔付费用 -15%',
      en: '-15% PR crisis payouts',
    },
    conTag: {
      zh: '员工士气更敏感（低配排班与危机更易掉口碑）',
      en: 'Higher staff morale & rating sensitivity',
    },
  },
  black_swan_defuser: {
    id: 'black_swan_defuser',
    icon: '💣',
    isDoubleEdged: true,
    name: { zh: '黑天鹅拆弹专家', en: 'Black Swan Defuser' },
    condition: {
      zh: 'Q2+ 累计挺过 5 次大额危机事件未倒闭',
      en: 'Survive 5 major Endless crises without bankruptcy',
    },
    proTag: {
      zh: '后续合规整改罚款减免 30%',
      en: '-30% compliance inspection fines',
    },
    conTag: {
      zh: '监管复检抽查频率略微上升',
      en: 'Slightly higher compliance audit frequency',
    },
  },
  big_tech_rival: {
    id: 'big_tech_rival',
    icon: '📱',
    isDoubleEdged: false,
    name: { zh: '互联网大厂平替', en: 'Big Tech Rival' },
    condition: {
      zh: '拥有自研独立 App、会员池 ≥500 且连续 7 天零 OTA 成交',
      en: 'Own V2 App, ≥500 members & 7 straight days with 0 OTA sales',
    },
    proTag: {
      zh: '会员 App IT 运维费 -30% · 会员需求 +10%',
      en: '-30% App IT OpEx · +10% member demand',
    },
  },
};

export const ENDLESS_TITLE_LIST: EndlessTitleConfig[] = [
  ENDLESS_TITLES.billion_valuation,
  ENDLESS_TITLES.high_leverage_gambler,
  ENDLESS_TITLES.iron_gop_master,
  ENDLESS_TITLES.ota_terminator,
  ENDLESS_TITLES.tightrope_tycoon,
  ENDLESS_TITLES.black_swan_defuser,
  ENDLESS_TITLES.big_tech_rival,
];

export function hasEndlessTitle(
  state: Pick<GameState, 'activeEndlessTitles'>,
  id: EndlessTitleId,
): boolean {
  return (state.activeEndlessTitles ?? []).includes(id);
}

export interface EndlessTitleModifiers {
  fairPriceMultiplier: number;
  memberDemandMultiplier: number;
  crmCostMultiplier: number;
  otaTerminated: boolean;
  bridgeLoanInterestMultiplier: number;
  complianceFineMultiplier: number;
  complianceFrequencyMultiplier: number;
  prCrisisCostMultiplier: number;
  staffMoraleSensitive: boolean;
  extraBoardTrustCap: number;
  memberAppItOpexMultiplier: number;
}

export function getEndlessTitleModifiers(
  state: Pick<GameState, 'activeEndlessTitles'>,
): EndlessTitleModifiers {
  const titles = state.activeEndlessTitles ?? [];
  const otaTerminated = titles.includes('ota_terminator');
  const tightrope = titles.includes('tightrope_tycoon');
  const blackSwan = titles.includes('black_swan_defuser');
  const bigTech = titles.includes('big_tech_rival');

  return {
    fairPriceMultiplier:
      (titles.includes('billion_valuation') ? 1.05 : 1) * (otaTerminated ? 1.12 : 1),
    memberDemandMultiplier: (otaTerminated ? 1.12 : 1) * (bigTech ? 1.1 : 1),
    crmCostMultiplier: otaTerminated ? 1.3 : 1,
    otaTerminated,
    bridgeLoanInterestMultiplier: titles.includes('high_leverage_gambler') ? 0.5 : 1,
    complianceFineMultiplier: blackSwan ? 0.7 : 1,
    complianceFrequencyMultiplier: blackSwan ? 1.4 : 1,
    prCrisisCostMultiplier: tightrope ? 0.85 : 1,
    staffMoraleSensitive: tightrope,
    extraBoardTrustCap: titles.includes('iron_gop_master') ? 1 : 0,
    memberAppItOpexMultiplier: bigTech ? 0.7 : 1,
  };
}

export function evaluateEndlessTitlesUnlock(
  state: Pick<
    GameState,
    | 'isEndless'
    | 'ownerValuation'
    | 'hasAnnexAcquired'
    | 'annexPeakDebt'
    | 'annexInstallmentsPaid'
    | 'annexDebtRemaining'
    | 'consecutiveHighGopChecks'
    | 'consecutiveHighMemberShareDays'
    | 'consecutiveTightropeDays'
    | 'crisesSurvivedCount'
    | 'activeEndlessTitles'
  > &
    Partial<Pick<GameState, 'memberPool' | 'memberAppState' | 'consecutiveZeroOtaDays'>>,
  audit?: Pick<DailyAuditResult, 'memberSold' | 'roomsSold' | 'otaSold' | 'endingCash' | 'revPAR'>,
): {
  newlyUnlocked: EndlessTitleId[];
  nextActiveTitles: EndlessTitleId[];
  nextConsecutiveHighMemberShareDays: number;
  nextConsecutiveTightropeDays: number;
  nextConsecutiveZeroOtaDays: number;
} {
  let nextHighMemDays = state.consecutiveHighMemberShareDays ?? 0;
  let nextTightropeDays = state.consecutiveTightropeDays ?? 0;
  let nextZeroOtaDays = state.consecutiveZeroOtaDays ?? 0;

  if (audit) {
    if (state.isEndless) {
      const memberShare = audit.roomsSold > 0 ? audit.memberSold / audit.roomsSold : 0;
      nextHighMemDays = memberShare > 0.85 ? nextHighMemDays + 1 : 0;

      nextTightropeDays =
        audit.endingCash < 30000 && audit.revPAR > 400 ? nextTightropeDays + 1 : 0;
    }
    nextZeroOtaDays = audit.otaSold === 0 ? nextZeroOtaDays + 1 : 0;
  }

  const active = new Set<EndlessTitleId>(state.activeEndlessTitles ?? []);
  const newlyUnlocked: EndlessTitleId[] = [];

  const tryUnlock = (id: EndlessTitleId, cond: boolean) => {
    if (cond && !active.has(id)) {
      active.add(id);
      newlyUnlocked.push(id);
    }
  };

  tryUnlock('billion_valuation', (state.ownerValuation ?? 0) >= 2000000);
  tryUnlock(
    'high_leverage_gambler',
    Boolean(
      state.hasAnnexAcquired &&
        (state.annexPeakDebt ?? 0) >= 400000 &&
        (state.annexInstallmentsPaid ?? 0) >= ENDLESS_V2_BALANCE.annexInstallmentCount &&
        (state.annexDebtRemaining ?? 0) <= 0,
    ),
  );
  tryUnlock('iron_gop_master', (state.consecutiveHighGopChecks ?? 0) >= 2);
  tryUnlock('ota_terminator', Boolean(state.isEndless && nextHighMemDays >= 10));
  tryUnlock('tightrope_tycoon', Boolean(state.isEndless && nextTightropeDays >= 5));
  tryUnlock('black_swan_defuser', Boolean(state.isEndless && (state.crisesSurvivedCount ?? 0) >= 5));
  tryUnlock(
    'big_tech_rival',
    Boolean(
      state.memberAppState?.tier === 'v2_native' &&
        (state.memberPool ?? 0) >= 500 &&
        nextZeroOtaDays >= 7,
    ),
  );

  return {
    newlyUnlocked,
    nextActiveTitles: Array.from(active),
    nextConsecutiveHighMemberShareDays: nextHighMemDays,
    nextConsecutiveTightropeDays: nextTightropeDays,
    nextConsecutiveZeroOtaDays: nextZeroOtaDays,
  };
}
