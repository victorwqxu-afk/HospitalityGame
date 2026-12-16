import { getEndlessTitleModifiers } from '../data/endlessTitles';
import {
  computeDynamicCrisisPenalty,
  computeDynamicStaffBonusDemand,
} from '../data/endlessV2';
import {
  ENDLESS_MILESTONE_EVENTS,
  MACRO_CYCLES,
  QUARTERLY_POLICY_CARDS,
  type EndlessMilestoneEvent,
  type LocalizedText,
  type MacroCycle,
  type MilestoneOutcomeBranch,
  type QuarterlyPolicyCard,
} from '../data/endlessV1';
import { PERSONAS } from '../data/personas';
import type { ResolvedDayEffects } from './economy';
import { nextFloat, nextInt, pickRandom } from './rng';
import type {
  ActiveModifier,
  DeferredCashItem,
  EventChoice,
  EventResolution,
  GameEvent,
  GameState,
  OtaQuotaCommitment,
} from './types';

export interface EndlessDailyModifiers {
  dayInQuarter: number;
  demandMultiplier: number;
  baseDemandDelta: number;
  priceElasticityDelta: number;
  otaCommissionDelta: number;
  otaCommissionCap: number | null;
  otaTrafficMultiplier: number;
  directDemandMultiplier: number;
  memberConversionMultiplier: number;
  facilityDecayMultiplier: number;
  reputationPenaltyMultiplier: number;
  fcMultiplier: number;
  vcDeltaPerRoom: number;
  pFairBonus: number;
  ancillaryRevenuePerRoom: number;
  dailyReputationDrift: number;
  midnightClearance: {
    sellRatio: number;
    priceRatioOfFair: number;
  } | null;
  memberCashflowFrozen: boolean;
  lowPriceBonusApplied: boolean;
  visaFreeBonusActive: boolean;
  vcPriceWarPhase: 1 | 2 | null;
}

export function getMacroCycleById(id: string | null | undefined): MacroCycle | null {
  if (!id) return null;
  return MACRO_CYCLES.find((c) => c.id === id) ?? null;
}

export function getPolicyCardById(id: string | null | undefined): QuarterlyPolicyCard | null {
  if (!id) return null;
  return QUARTERLY_POLICY_CARDS.find((c) => c.id === id) ?? null;
}

export function getEndlessMilestoneById(id: string | null | undefined): EndlessMilestoneEvent | null {
  if (!id) return null;
  return ENDLESS_MILESTONE_EVENTS.find((ev) => ev.id === id) ?? null;
}

export function pickNextMacroCycle(
  rngState: number,
  excludeCycleId: string | null,
): { cycle: MacroCycle; rngState: number } {
  const candidates = excludeCycleId
    ? MACRO_CYCLES.filter((c) => c.id !== excludeCycleId)
    : MACRO_CYCLES;
  const pool = candidates.length > 0 ? candidates : MACRO_CYCLES;
  const picked = pickRandom(rngState, pool);
  return { cycle: picked.item, rngState: picked.rngState };
}

export function pickQuarterPolicyCards(
  rngState: number,
  count = 3,
): { cardIds: string[]; rngState: number } {
  const pool = [...QUARTERLY_POLICY_CARDS];
  const target = Math.min(count, pool.length);
  let curRng = rngState;

  for (let i = 0; i < target; i++) {
    const roll = nextInt(curRng, i, pool.length - 1);
    curRng = roll.rngState;
    const tmp = pool[i];
    pool[i] = pool[roll.value];
    pool[roll.value] = tmp;
  }

  return {
    cardIds: pool.slice(0, target).map((c) => c.id),
    rngState: curRng,
  };
}

export function pickEndlessMilestoneEvent(
  rngState: number,
  usedIdsThisQuarter: string[] = [],
): { event: EndlessMilestoneEvent; rngState: number } {
  const unused = ENDLESS_MILESTONE_EVENTS.filter((ev) => !usedIdsThisQuarter.includes(ev.id));
  const pool = unused.length > 0 ? unused : ENDLESS_MILESTONE_EVENTS;
  const picked = pickRandom(rngState, pool);
  return { event: picked.item, rngState: picked.rngState };
}

export function getEndlessDailyModifiers(
  state: Pick<
    GameState,
    | 'isEndless'
    | 'day'
    | 'facilityCondition'
    | 'activeMacroCycleId'
    | 'activePolicyCardId'
    | 'memberCashflowFreezeDaysLeft'
  >,
  currentAdr?: number,
  marketFairPrice?: number,
): EndlessDailyModifiers {
  const dayInQuarter = ((Math.max(1, state.day) - 1) % 30) + 1;

  const result: EndlessDailyModifiers = {
    dayInQuarter,
    demandMultiplier: 1,
    baseDemandDelta: 0,
    priceElasticityDelta: 0,
    otaCommissionDelta: 0,
    otaCommissionCap: null,
    otaTrafficMultiplier: 1,
    directDemandMultiplier: 1,
    memberConversionMultiplier: 1,
    facilityDecayMultiplier: 1,
    reputationPenaltyMultiplier: 1,
    fcMultiplier: 1,
    vcDeltaPerRoom: 0,
    pFairBonus: 0,
    ancillaryRevenuePerRoom: 0,
    dailyReputationDrift: 0,
    midnightClearance: null,
    memberCashflowFrozen: false,
    lowPriceBonusApplied: false,
    visaFreeBonusActive: true,
    vcPriceWarPhase: null,
  };

  if (!state.isEndless) {
    return result;
  }

  const macro = getMacroCycleById(state.activeMacroCycleId);
  if (macro) {
    const mod = macro.modifiers;

    // 1. Phased demand (e.g. vc_price_war: Days 1-20 subdued, Days 21-30 booming)
    if (mod.phasedDemand) {
      if (dayInQuarter <= mod.phasedDemand.phase1EndDayInQuarter) {
        result.demandMultiplier *= mod.phasedDemand.phase1DemandMultiplier;
        result.vcPriceWarPhase = 1;
      } else {
        result.demandMultiplier *= mod.phasedDemand.phase2DemandMultiplier;
        result.priceElasticityDelta += mod.phasedDemand.phase2ElasticityDelta;
        result.vcPriceWarPhase = 2;
      }
    }

    // 2. Facility condition gate (e.g. visa_free_boom requires facilityCondition >= 70)
    const conditionMet =
      mod.minConditionForBonus === undefined || state.facilityCondition >= mod.minConditionForBonus;
    if (mod.minConditionForBonus !== undefined) {
      result.visaFreeBonusActive = conditionMet;
    }

    if (conditionMet) {
      if (mod.priceElasticityDelta !== undefined) {
        result.priceElasticityDelta += mod.priceElasticityDelta;
      }
      if (mod.directDemandMultiplier !== undefined) {
        result.directDemandMultiplier *= mod.directDemandMultiplier;
      }
      if (mod.reputationPenaltyMultiplier !== undefined) {
        result.reputationPenaltyMultiplier *= mod.reputationPenaltyMultiplier;
      }
    }

    // 3. Unconditional macro modifiers
    if (mod.baseDemandDelta !== undefined) {
      result.baseDemandDelta += mod.baseDemandDelta;
    }
    if (mod.otaCommissionCap !== undefined) {
      result.otaCommissionCap =
        result.otaCommissionCap === null
          ? mod.otaCommissionCap
          : Math.min(result.otaCommissionCap, mod.otaCommissionCap);
    }
    if (mod.otaTrafficMultiplier !== undefined) {
      result.otaTrafficMultiplier *= mod.otaTrafficMultiplier;
    }
    if (mod.memberConversionMultiplier !== undefined) {
      result.memberConversionMultiplier *= mod.memberConversionMultiplier;
    }
    if (mod.facilityDecayMultiplier !== undefined) {
      result.facilityDecayMultiplier *= mod.facilityDecayMultiplier;
    }

    // 4. Low-price bonus (e.g. corp_winter when ADR <= P_fair * 0.85)
    if (
      mod.lowPriceBonusThreshold !== undefined &&
      mod.lowPriceBonusDemand !== undefined &&
      currentAdr !== undefined &&
      marketFairPrice !== undefined &&
      marketFairPrice > 0 &&
      currentAdr <= marketFairPrice * mod.lowPriceBonusThreshold
    ) {
      result.baseDemandDelta += mod.lowPriceBonusDemand;
      result.lowPriceBonusApplied = true;
    }
  }

  const card = getPolicyCardById(state.activePolicyCardId);
  if (card) {
    const eff = card.effects;
    if (eff.fcMultiplier !== undefined) {
      result.fcMultiplier *= eff.fcMultiplier;
    }
    if (eff.vcDeltaPerRoom !== undefined) {
      result.vcDeltaPerRoom += eff.vcDeltaPerRoom;
    }
    if (eff.pFairBonus !== undefined) {
      result.pFairBonus += eff.pFairBonus;
    }
    if (card.id === 'luxury_butler') {
      // Matches luxury_butler proTag ("折旧放缓" / "Slower Decay")
      result.facilityDecayMultiplier *= 0.85;
    }
    if (eff.otaTrafficMultiplier !== undefined) {
      result.otaTrafficMultiplier *= eff.otaTrafficMultiplier;
    }
    if (eff.otaCommissionDelta !== undefined) {
      result.otaCommissionDelta += eff.otaCommissionDelta;
    }
    if (eff.memberConversionMultiplier !== undefined) {
      result.memberConversionMultiplier *= eff.memberConversionMultiplier;
    }
    if (eff.reputationPenaltyMultiplier !== undefined) {
      result.reputationPenaltyMultiplier *= eff.reputationPenaltyMultiplier;
    }
    if (eff.ancillaryRevenuePerRoom !== undefined) {
      result.ancillaryRevenuePerRoom += eff.ancillaryRevenuePerRoom;
    }
    if (eff.dailyReputationDrift !== undefined) {
      result.dailyReputationDrift += eff.dailyReputationDrift;
    }
    if (eff.midnightClearance) {
      result.midnightClearance = { ...eff.midnightClearance };
    }
  }

  result.memberCashflowFrozen = (state.memberCashflowFreezeDaysLeft ?? 0) > 0;
  return result;
}

export function endlessMilestoneToGameEvent(ev: EndlessMilestoneEvent): GameEvent {
  const choices: EventChoice[] = ev.choices.map((c) => ({
    id: c.id,
    label: c.label.zh,
    labelI18n: c.label,
    tag: ev.categoryBadge.zh,
    tagI18n: { zh: '季度大考', en: 'Quarterly Exam' },
    previewSummary: c.riskHint.zh,
    riskHint: c.riskHint,
    outcomeText: '',
    effects: {},
  }));

  return {
    id: ev.id,
    title: ev.title.zh,
    titleI18n: ev.title,
    category: 'milestone',
    story: ev.description.zh,
    storyI18n: ev.description,
    isEndlessMilestone: true,
    categoryBadgeI18n: ev.categoryBadge,
    endlessMilestoneId: ev.id,
    choices,
  };
}

export function resolveMilestoneChoice(
  state: GameState,
  ev: EndlessMilestoneEvent,
  choiceId: string,
): {
  resolution: EventResolution;
  dayEffects: ResolvedDayEffects;
  newModifiers: ActiveModifier[];
  newDeferredCash?: DeferredCashItem;
  newOtaQuotaCommitment?: OtaQuotaCommitment;
  isLargeEndlessCrisis: boolean;
  rngState: number;
} {
  const choice = ev.choices.find((c) => c.id === choiceId) ?? ev.choices[0];
  let rngState = state.rngState;
  let probabilityTriggered: boolean | undefined;
  let branch: MilestoneOutcomeBranch;

  if (choice.conditionCheck) {
    const { metric, minThreshold, onPass, onFail } = choice.conditionCheck;
    const metricValue =
      metric === 'facilityCondition'
        ? state.facilityCondition
        : metric === 'reputation'
          ? state.rating
          : state.cash;
    const passed = metricValue >= minThreshold;
    probabilityTriggered = passed;
    branch = passed ? onPass : onFail;
  } else if (choice.probabilisticCheck) {
    const roll = nextFloat(rngState);
    rngState = roll.rngState;
    const persona = PERSONAS[state.personaId ?? 'auditor'];
    const adjustedChance = Math.max(
      0.05,
      Math.min(0.95, choice.probabilisticCheck.successChance + persona.positiveEventChanceBonus),
    );
    const succeeded = roll.value < adjustedChance;
    probabilityTriggered = succeeded;
    branch = succeeded ? choice.probabilisticCheck.onSuccess : choice.probabilisticCheck.onFail;
  } else {
    branch = choice.guaranteed!;
  }

  const eff = branch.effect;
  const titleMods = getEndlessTitleModifiers(state);
  let resolvedCash = eff.cash ?? 0;
  let resolvedRating = eff.reputation ?? 0;

  if (state.isEndless && resolvedCash < 0) {
    if (ev.id === 'surprise_inspection') {
      const baseFine = computeDynamicCrisisPenalty(state, 'compliance');
      resolvedCash =
        choice.id === 'insp_emergency_fix'
          ? -Math.round(baseFine * 0.6)
          : -baseFine;
    } else if (ev.id === 'headhunter_poach') {
      const baseBonus = computeDynamicStaffBonusDemand(state);
      resolvedCash =
        choice.id === 'poach_replace'
          ? -Math.round(baseBonus * 0.6)
          : -baseBonus;
    } else if (ev.id === 'bank_stress_test') {
      const baseFine = computeDynamicCrisisPenalty(state, 'compliance');
      resolvedCash =
        choice.id === 'bank_austerity'
          ? -Math.round(baseFine * 0.35)
          : -baseFine;
    } else if (ev.id === 'ota_renewal') {
      resolvedCash = -Math.round(computeDynamicCrisisPenalty(state, 'compliance') * 0.5);
    }
  }

  if (state.isEndless && titleMods.staffMoraleSensitive && resolvedRating < 0) {
    resolvedRating = Math.round(resolvedRating * 1.2 * 100) / 100;
  }

  const dayEffects: ResolvedDayEffects = {
    eventCashDelta: resolvedCash,
    ratingDelta: resolvedRating,
    otaScoreDelta: eff.otaScore ?? 0,
    otaRelationDelta: eff.otaRelation ?? 0,
    facilityConditionDelta: eff.facilityCondition ?? 0,
    fairPricePermanentDelta: eff.pFairDelta ?? 0,
    memberPoolDelta: 0,
    unavailableRoomsToday: 0,
    freeRoomCountToday: 0,
    extraFcToday: 0,
    extraVcToday: 0,
    otaTrafficMultToday: 1,
    demandMultToday: 1,
    otaCommissionDeltaToday: 0,
  };

  const newModifiers: ActiveModifier[] = [];
  if (eff.tempOtaCommissionDelta) {
    const pct = Math.round(eff.tempOtaCommissionDelta.delta * 100);
    newModifiers.push({
      id: `milestone_ota_comm_${ev.id}`,
      label: {
        zh: `OTA 佣金 ${pct >= 0 ? '+' : ''}${pct}%`,
        en: `OTA Fee ${pct >= 0 ? '+' : ''}${pct}%`,
      },
      description: {
        zh: `未来 ${eff.tempOtaCommissionDelta.durationDays} 天 OTA 抽佣变动 ${pct >= 0 ? '+' : ''}${pct}%`,
        en: `OTA commission shifts ${pct >= 0 ? '+' : ''}${pct}% for ${eff.tempOtaCommissionDelta.durationDays} days`,
      },
      remainingDays: eff.tempOtaCommissionDelta.durationDays,
      otaCommissionDelta: eff.tempOtaCommissionDelta.delta,
    });
  }

  if (eff.tempFcDelta) {
    newModifiers.push({
      id: `milestone_fc_${ev.id}`,
      label: {
        zh: `日成本 ${eff.tempFcDelta.amount >= 0 ? '+' : '-'}¥${Math.abs(eff.tempFcDelta.amount)}`,
        en: `Daily FC ${eff.tempFcDelta.amount >= 0 ? '+' : '-'}¥${Math.abs(eff.tempFcDelta.amount)}`,
      },
      description: {
        zh: `未来 ${eff.tempFcDelta.durationDays} 天每日固定成本变动 ¥${eff.tempFcDelta.amount}`,
        en: `Daily fixed cost shifts ¥${eff.tempFcDelta.amount} for ${eff.tempFcDelta.durationDays} days`,
      },
      remainingDays: eff.tempFcDelta.durationDays,
      tempFcDelta: eff.tempFcDelta.amount,
    });
  }

  if (eff.tempClosedRooms) {
    newModifiers.push({
      id: `milestone_closed_${ev.id}`,
      label: {
        zh: `临时停售 ${eff.tempClosedRooms.rooms} 间`,
        en: `${eff.tempClosedRooms.rooms} Rooms Closed`,
      },
      description: {
        zh: `未来 ${eff.tempClosedRooms.durationDays} 天减少 ${eff.tempClosedRooms.rooms} 间可售客房`,
        en: `${eff.tempClosedRooms.rooms} fewer sellable rooms for ${eff.tempClosedRooms.durationDays} days`,
      },
      remainingDays: eff.tempClosedRooms.durationDays,
      tempClosedRooms: eff.tempClosedRooms.rooms,
    });
  }

  let deferredAmount = eff.deferredCashChange?.amount ?? 0;
  if (
    eff.deferredCashChange &&
    ev.id === 'bank_stress_test' &&
    choice.id === 'bank_bridge_loan' &&
    eff.cash &&
    titleMods.bridgeLoanInterestMultiplier < 1
  ) {
    const principal = Math.abs(eff.cash);
    const baseInterest = Math.max(0, Math.abs(eff.deferredCashChange.amount) - principal);
    deferredAmount = -(
      principal + Math.round(baseInterest * titleMods.bridgeLoanInterestMultiplier)
    );
  }

  const newDeferredCash: DeferredCashItem | undefined = eff.deferredCashChange
    ? {
        amount: deferredAmount,
        dueDay: state.day + eff.deferredCashChange.dueInDays,
        label: choice.label.zh,
        labelI18n: {
          zh: `${ev.title.zh} · 到期自动划扣`,
          en: `${ev.title.en} · Scheduled Settlement`,
        },
        kind: choice.id === 'bank_bridge_loan' ? 'bridge_loan' : 'other',
      }
    : undefined;

  const newOtaQuotaCommitment: OtaQuotaCommitment | undefined = eff.otaQuotaCommitment
    ? {
        minOtaRatio: eff.otaQuotaCommitment.minOtaRatio,
        endDay: state.day + eff.otaQuotaCommitment.durationDays,
        penaltyCash: eff.otaQuotaCommitment.penaltyCash,
      }
    : undefined;

  const modifierTags: LocalizedText[] = [];
  const summaryTags: string[] = [];

  if (dayEffects.eventCashDelta !== 0) {
    const sign = dayEffects.eventCashDelta > 0 ? '+' : '-';
    const zh = `现金 ${sign}¥${Math.abs(dayEffects.eventCashDelta).toLocaleString()}`;
    const en = `Cash ${sign}¥${Math.abs(dayEffects.eventCashDelta).toLocaleString()}`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (dayEffects.ratingDelta !== 0) {
    const sign = dayEffects.ratingDelta > 0 ? '+' : '';
    const zh = `口碑 ${sign}${dayEffects.ratingDelta.toFixed(2)}★`;
    const en = `Rep ${sign}${dayEffects.ratingDelta.toFixed(2)}★`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (dayEffects.otaScoreDelta !== 0) {
    const sign = dayEffects.otaScoreDelta > 0 ? '+' : '';
    const zh = `平台分 ${sign}${dayEffects.otaScoreDelta.toFixed(2)}`;
    const en = `OTA Score ${sign}${dayEffects.otaScoreDelta.toFixed(2)}`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (dayEffects.otaRelationDelta !== 0) {
    const sign = dayEffects.otaRelationDelta > 0 ? '+' : '';
    const zh = `渠道关系 ${sign}${dayEffects.otaRelationDelta}`;
    const en = `OTA Ties ${sign}${dayEffects.otaRelationDelta}`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (dayEffects.fairPricePermanentDelta !== 0) {
    const sign = dayEffects.fairPricePermanentDelta > 0 ? '+' : '';
    const zh = `公允房价 ${sign}¥${dayEffects.fairPricePermanentDelta}`;
    const en = `Fair Rate ${sign}¥${dayEffects.fairPricePermanentDelta}`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (dayEffects.facilityConditionDelta !== 0) {
    const sign = dayEffects.facilityConditionDelta > 0 ? '+' : '';
    const zh = `设施度 ${sign}${dayEffects.facilityConditionDelta}%`;
    const en = `Facility ${sign}${dayEffects.facilityConditionDelta}%`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  for (const mod of newModifiers) {
    const zh = `${mod.label.zh} (${mod.remainingDays}天)`;
    const en = `${mod.label.en} (${mod.remainingDays}d)`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (newDeferredCash) {
    const sign = newDeferredCash.amount >= 0 ? '+' : '-';
    const zh = `D${newDeferredCash.dueDay} 到期 ${sign}¥${Math.abs(newDeferredCash.amount).toLocaleString()}`;
    const en = `D${newDeferredCash.dueDay} Due ${sign}¥${Math.abs(newDeferredCash.amount).toLocaleString()}`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (newOtaQuotaCommitment) {
    const pct = Math.round(newOtaQuotaCommitment.minOtaRatio * 100);
    const zh = `OTA 配额 ≥${pct}% 至 D${newOtaQuotaCommitment.endDay}（违约罚 ¥${newOtaQuotaCommitment.penaltyCash.toLocaleString()}）`;
    const en = `OTA ≥${pct}% until D${newOtaQuotaCommitment.endDay} (¥${newOtaQuotaCommitment.penaltyCash.toLocaleString()} penalty)`;
    modifierTags.push({ zh, en });
    summaryTags.push(zh);
  }
  if (modifierTags.length === 0) {
    modifierTags.push({ zh: '平稳渡过节点考核', en: 'Exam Cleared Cleanly' });
    summaryTags.push('平稳渡过节点考核');
  }

  return {
    resolution: {
      eventId: ev.id,
      eventTitle: ev.title.zh,
      eventTitleI18n: ev.title,
      choiceId: choice.id,
      choiceLabel: choice.label.zh,
      choiceLabelI18n: choice.label,
      usedAd: false,
      outcomeText: branch.outcomeText.zh,
      outcomeTextI18n: branch.outcomeText,
      probabilityTriggered,
      cashDelta: dayEffects.eventCashDelta,
      ratingDelta: dayEffects.ratingDelta,
      otaScoreDelta: dayEffects.otaScoreDelta,
      facilityConditionDelta: dayEffects.facilityConditionDelta,
      memberPoolDelta: 0,
      pFairDelta: dayEffects.fairPricePermanentDelta,
      modifierTags,
      summaryTags,
    },
    dayEffects,
    newModifiers,
    newDeferredCash,
    newOtaQuotaCommitment,
    isLargeEndlessCrisis: Boolean(
      state.isEndless &&
        (dayEffects.eventCashDelta <= -25000 ||
          ev.id === 'surprise_inspection' ||
          ev.id === 'headhunter_poach'),
    ),
    rngState,
  };
}
