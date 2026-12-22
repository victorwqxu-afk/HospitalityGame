import type { AmenitiesState, PoolTier } from '../data/amenities';
import type { BranchInstance } from '../data/branchConfig';
import type { FnbState } from '../data/fnbConfig';
import type { PersonaId } from '../data/personas';
import type { RenovationDowntimeItem, RoomUpgradeId } from '../data/roomUpgrades';
import type { LocalizedText, ScenarioId } from '../data/scenarios';

export type {
  AmenitiesState,
  BranchInstance,
  FnbState,
  PoolTier,
  RenovationDowntimeItem,
  RoomUpgradeId,
};

export type Difficulty = 'standard' | 'hard' | 'hell';

export type Phase =
  | 'title'
  | 'quarter_audit'
  | 'quarter_start'
  | 'morning'
  | 'decision'
  | 'event'
  | 'event_result'
  | 'audit'
  | 'gameover'
  | 'victory';

export type EndlessTitleId =
  | 'billion_valuation'
  | 'high_leverage_gambler'
  | 'iron_gop_master'
  | 'ota_terminator'
  | 'tightrope_tycoon'
  | 'black_swan_defuser'
  | 'big_tech_rival';

export type BoardFireReason =
  | 'gop_trust_zero'
  | 'consecutive_loss'
  | 'brand_delisted'
  | 'idle_cash_trust_zero';

export type WeatherId = 'sunny' | 'cloudy' | 'rain' | 'extreme';

export type MarketConditionId =
  | 'weekday_normal'
  | 'weekday_rain'
  | 'weekend'
  | 'expo'
  | 'concert'
  | 'slump';

export interface MarketConditionConfig {
  id: MarketConditionId;
  name: string;
  nameI18n?: LocalizedText;
  shortTag: string;
  shortTagI18n?: LocalizedText;
  weatherIcon: string;
  briefing: string;
  briefingI18n?: LocalizedText;
  demandMult: number;
  priceMult: number;
  upElasticity: number;
  downElasticity: number;
  gougeThreshold: number;
}

export interface GroupOffer {
  id: string;
  clientName: string;
  clientNameI18n?: LocalizedText;
  description: string;
  descriptionI18n?: LocalizedText;
  rooms: number;
  pricePerRoom: number;
  discountNote: string;
  discountNoteI18n?: LocalizedText;
}

export type MilestoneId = 'bill_day_10' | 'bill_day_20' | 'quarter_festival';

export interface DaySchedule {
  day: number;
  cycleDay: number;
  weekdayIndex: number; // 0 = Mon ... 6 = Sun
  weekdayLabel: string;
  weekdayLabelI18n: LocalizedText;
  isWeekend: boolean;
  weather: WeatherId;
  isPeakEvent: boolean;
  dayDemandMultiplier: number;
  conditionId: MarketConditionId;
  milestoneId?: MilestoneId;
  groupOffer?: GroupOffer;
  morningHeadline: string;
  morningHeadlineI18n: LocalizedText;
}

export interface ActiveBuff {
  id: string;
  label: string;
  labelI18n?: LocalizedText;
  description: string;
  descriptionI18n?: LocalizedText;
  remainingDays: number;
  demandMultMod?: number;
  memberDemandMultMod?: number;
  vcDelta?: number;
  fcDelta?: number;
  fairPriceMod?: number;
  otaCommissionDelta?: number;
  otaTrafficMult?: number;
  unavailableRooms?: number;
  lockedAdrDiscount?: number;
  conversionRateBonus?: number;
}

export interface ActiveModifier {
  id: string;
  label: LocalizedText;
  description: LocalizedText;
  remainingDays: number;
  tempClosedRooms?: number;
  tempFcDelta?: number;
  demandMultiplier?: number;
  otaTrafficMult?: number;
  vcDelta?: number;
  fairPriceMod?: number;
  otaCommissionDelta?: number;
}

export interface ReceivableItem {
  id: string;
  label: LocalizedText;
  amount: number;
  dueDay: number;
}

export interface DeferredBill {
  id: string;
  label: LocalizedText;
  amount: number;
  dueDay: number;
}

export interface DeferredCashItem {
  amount: number;
  dueDay: number;
  label?: string;
  labelI18n?: LocalizedText;
  kind?: 'annex_mortgage' | 'bridge_loan' | 'branch_loan' | 'other';
  branchId?: string;
}

export interface QuarterAuditReport {
  completedQuarter: number;
  nextQuarter: number;
  nextDay: number;
  quarterlyNetProfit: number;
  quarterlyCapExSpent: number;
  capExTaxDeduction: number;
  taxableProfit: number;
  cashBeforeAudit: number;
  corporateTax: number;
  cashAfterTax: number;
  workingCapitalCushion: number;
  distributionToOwner: number;
  retainedCash: number;
  ownerValuationBefore: number;
  ownerValuationAfter: number;
}

export interface Rolling15dStats {
  grossRevenue: number;
  netProfit: number;
  daysCounted: number;
}

export interface OtaQuotaCommitment {
  minOtaRatio: number;
  endDay: number;
  penaltyCash: number;
}

export interface QuarterBriefing {
  quarter: number;
  day: number;
  prevDailyFc: number;
  newDailyFc: number;
  prevBillAmount: number;
  newBillAmount: number;
  inflationMultiplier: number;
  billInflationMultiplier: number;
  demandPressurePenalty: number;
}

export interface BridgeLoan {
  principal: number;
  repayAmount: number;
  dueDay: number;
}

export type UpgradeId = 'smart_laundry' | 'lobby_coffee' | 'vip_lounge';

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  nameI18n?: LocalizedText;
  cost: number;
  tag: string;
  tagI18n?: LocalizedText;
  description: string;
  descriptionI18n?: LocalizedText;
  effectSummary: string;
  effectSummaryI18n?: LocalizedText;
  fairPriceBonus?: number;
  vcReduction?: number;
  dailyRatingBonus?: number;
  memberConversionBonus?: number;
  memberPoolBonus?: number;
  immuneNoise?: boolean;
}

export type MarketingActionId = 'frontdesk_gift' | 'member_coupon' | 'xhs_campaign';

export interface MarketingActionConfig {
  id: MarketingActionId;
  name: string;
  nameI18n?: LocalizedText;
  cost: number;
  tag: string;
  tagI18n?: LocalizedText;
  description: string;
  descriptionI18n?: LocalizedText;
  effectSummary: string;
  effectSummaryI18n?: LocalizedText;
}

export type EventCategory = 'crisis' | 'opportunity' | 'competitor' | 'milestone';

export type AdPlacement = 'forecast_radar' | 'event_rescue' | 'bankruptcy_revival';

export interface EventEffectSpec {
  cashDelta?: number;
  cashDeltaAdrMultiplier?: number;
  ratingDelta?: number;
  otaScoreDelta?: number;
  otaRelationDelta?: number;
  facilityConditionDelta?: number;
  fairPricePermanentDelta?: number;
  memberPoolDelta?: number;
  unavailableRoomsToday?: number;
  freeRoomCountToday?: number;
  extraFcToday?: number;
  extraVcToday?: number;
  otaTrafficMultToday?: number;
  demandMultToday?: number;
  otaCommissionDeltaToday?: number;
  grantFnbAward?: boolean;
  resetFnbPremadeRisk?: boolean;
  switchFnbToFresh?: boolean;
  grantBuff?: ActiveBuff;
  setNextDayCondition?: MarketConditionId;
  nextDayBuff?: ActiveBuff;
  newModifiers?: ActiveModifier[];
  accountsReceivable?: {
    amount: number;
    dueInDays: number;
    label?: LocalizedText;
  };
  deferBill?: {
    amount: number;
    dueInDays: number;
    label?: LocalizedText;
  };
  probabilityBranch?: {
    chance: number;
    isPositiveBranch?: boolean;
    triggeredText: string;
    triggeredTextI18n?: LocalizedText;
    safeText: string;
    safeTextI18n?: LocalizedText;
    triggeredEffects: Omit<EventEffectSpec, 'probabilityBranch'>;
  };
}

export interface EventChoice {
  id: string;
  label: string;
  labelI18n?: LocalizedText;
  tag: string;
  tagI18n?: LocalizedText;
  previewSummary: string;
  riskHint?: LocalizedText;
  requiresAd?: boolean;
  adPlacement?: AdPlacement;
  outcomeText: string;
  outcomeTextI18n?: LocalizedText;
  effects: EventEffectSpec;
}

export interface GameEvent {
  id: string;
  title: string;
  titleI18n?: LocalizedText;
  category: EventCategory;
  story: string;
  storyI18n?: LocalizedText;
  milestoneId?: MilestoneId;
  isScenarioExclusive?: boolean;
  isEndlessMilestone?: boolean;
  categoryBadgeI18n?: LocalizedText;
  endlessMilestoneId?: 'ota_renewal' | 'surprise_inspection' | 'headhunter_poach' | 'bank_stress_test';
  isEligible?: (state: GameState) => boolean;
  choices: EventChoice[];
}

export interface EventResolution {
  eventId: string;
  eventTitle: string;
  eventTitleI18n?: LocalizedText;
  choiceId: string;
  choiceLabel: string;
  choiceLabelI18n?: LocalizedText;
  usedAd: boolean;
  outcomeText: string;
  outcomeTextI18n?: LocalizedText;
  probabilityTriggered?: boolean;
  cashDelta: number;
  ratingDelta: number;
  otaScoreDelta: number;
  facilityConditionDelta: number;
  memberPoolDelta: number;
  pFairDelta: number;
  immunityTriggered?: boolean;
  deferredBillDueDay?: number;
  receivableDueDay?: number;
  receivableAmount?: number;
  modifierTags: LocalizedText[];
  summaryTags: string[];
}

export type StaffingMode = 'lean' | 'standard' | 'premium';

export interface DailyDecision {
  adr: number;
  otaQuota: number;
  acceptGroup: boolean;
  staffMode?: StaffingMode;
}

export interface RatingReason {
  label: string;
  labelI18n?: LocalizedText;
  delta: number;
}

export type ExpansionActionId = 'expand_rooms' | 'renovate_rooms';

export type MemberAppTier = 'none' | 'v1_lite' | 'v2_native';

export interface MemberAppState {
  tier: MemberAppTier;
  devInProgress: {
    targetTier: 'v1_lite' | 'v2_native';
    daysLeft: number;
  } | null;
  pendingInitialMembers: number;
}

export interface LockedStrategy {
  roomPrice: number;
  otaShareRatio: number;
  staffMode: StaffingMode;
}

export interface AutoSkipSummary {
  daysSkipped: number;
  startDay: number;
  endDay: number;
  totalNetCashChange: number;
  totalOperatingProfit: number;
  ratingDelta: number;
  facilityDelta: number;
  memberDelta: number;
  alerts: LocalizedText[];
}

export type AutoCircuitBreakerReason =
  | 'low_cash_buffer'
  | 'consecutive_loss_3d'
  | 'low_rating'
  | 'low_facility'
  | 'big_market_day'
  | 'member_app_launched';

export interface AutoCircuitBreakerAlert {
  reason: AutoCircuitBreakerReason;
  day: number;
  message: LocalizedText;
}

export interface DailyAuditResult {
  day: number;
  quarter: number;
  inflationMultiplier: number;
  conditionId: MarketConditionId;
  weather: WeatherId;
  marketFairPrice: number;
  adr: number;
  otaQuota: number;
  effectiveOtaCommissionRate: number;
  staffMode: StaffingMode;
  staffCostDelta: number;
  totalRooms: number;
  availableRooms: number;
  groupSold: number;
  groupRevenue: number;
  otaSold: number;
  otaRevenue: number;
  memberSold: number;
  memberRevenue: number;
  walkinSold: number;
  walkinRevenue: number;
  clearanceSold: number;
  clearanceRevenue: number;
  roomsSold: number;
  occ: number;
  revenue: number;
  commission: number;
  commissionSavedByMembers: number;
  restaurantProfit: number;
  fnbRevenue: number;
  fnbCost: number;
  fnbSpoilageLoss: number;
  fnbNetProfit: number;
  trevPAR: number;
  branchProfit: number;
  ancillaryProfit: number;
  amenityRevenue: number;
  spaRevenue: number;
  publicPassRevenue: number;
  grossRevenue: number;
  turnoverRent: number;
  ffeReserve: number;
  engineeringFee: number;
  memberAppItOpex: number;
  crmMaintenanceCost: number;
  memberPerkCost: number;
  memberPerkUnitCost: number;
  amenityOpex: number;
  pointsFreeRooms: number;
  pointsRedemptionLostRevenue: number;
  renovationClosedRooms: number;
  otaWeightBefore: number;
  otaWeightAfter: number;
  otaWeightDelta: number;
  otaExposureMult: number;
  otaGoldContractPenalty: number;
  starDecayPenalty: number;
  memberCashflowFrozen: boolean;
  otaCommitmentPenalty: number;
  vc: number;
  fc: number;
  operatingProfit: number;
  eventCashDelta: number;
  receivableCollectedAmount: number;
  deferredBillPaidAmount: number;
  loanRepaidAmount: number;
  netCashChange: number;
  endingCash: number;
  revPAR: number;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  otaScoreAfter: number;
  facilityConditionBefore: number;
  facilityConditionAfter: number;
  ratingBreakdown: RatingReason[];
  memberPoolBefore: number;
  memberPoolAfter: number;
  memberPoolDelta: number;
  memberTurnedAway: number;
  coachingTip?: string;
  coachingTipI18n?: LocalizedText;
  eventResolution?: EventResolution;
}

export interface GameState {
  seed: number;
  scenarioId: ScenarioId;
  personaId: PersonaId;
  difficulty: Difficulty;
  rngState: number;
  phase: Phase;
  day: number;
  quarter: number;
  isEndless: boolean;
  inflationMultiplier: number;
  billInflationMultiplier: number;
  startingCash: number;
  baseTotalRooms: number;
  baseVcPerRoom: number;
  baseFcPerDay: number;
  baseBillDayAmount: number;
  baseOtaCommissionRate: number;
  hotelName: string;
  cash: number;
  ownerValuation: number;
  quarterlyNetProfit: number;
  quarterlyCapExSpent: number;
  starRepositioningPaidCapEx: number;
  amenityPoolCapExPaid: number;
  boardTrust: number;
  maxBoardTrust: number;
  consecutiveLossDays: number;
  brandRedlineDays: number;
  idleCashDays: number;
  hasStarRepositioning: boolean;
  hasAnnexAcquired: boolean;
  annexDebtRemaining: number;
  annexInstallmentsPaid: number;
  annexPeakDebt: number;
  rolling15dStats: Rolling15dStats;
  lastGopMargin: number | null;
  consecutiveHighGopChecks: number;
  consecutiveHighMemberShareDays: number;
  consecutiveTightropeDays: number;
  consecutiveZeroOtaDays: number;
  crisesSurvivedCount: number;
  activeEndlessTitles: EndlessTitleId[];
  pendingQuarterAudit: QuarterAuditReport | null;
  boardFireReason: BoardFireReason | null;
  rating: number;
  otaScore: number;
  otaRelation: number;
  otaWeight: number;
  lowOtaQuotaStreak: number;
  highQuotaZeroOtaSalesStreak: number;
  otaCpcBoostDaysLeft: number;
  otaCpcCooldownDays: number;
  otaGoldContractDaysLeft: number;
  otaGoldContractCooldownDays: number;
  facilityCondition: number;
  fairPrice: number;
  memberPool: number;
  memberPromoCooldown: number;
  memberPromoCountQuarter: number;
  memberRoomNightsAcc: number;
  daysSinceLastMemberPromo: number;
  extraRooms: number;
  renovationLevel: number;
  restaurantLevel: number;
  branchCount: number;
  fnbState: FnbState;
  branches: BranchInstance[];
  pendingBranchDisposalId: string | null;
  memberAppState: MemberAppState;
  memberAppJustLaunchedDay: number;
  autoOperateEnabled: boolean;
  autoStopOnBigMarket: boolean;
  lockedStrategy: LockedStrategy | null;
  lastAutoSkipSummary: AutoSkipSummary | null;
  autoCircuitBreakerAlert: AutoCircuitBreakerAlert | null;
  otaThrottleImmunityLeft: number;
  schedule: DaySchedule[];
  ownedUpgrades: UpgradeId[];
  upgradedRoomCounts: Partial<Record<RoomUpgradeId, number>>;
  renovationDowntimeQueue: RenovationDowntimeItem[];
  amenities: AmenitiesState;
  activeBuffs: ActiveBuff[];
  activeModifiers: ActiveModifier[];
  accountsReceivable: ReceivableItem[];
  deferredBills: DeferredBill[];
  pendingQuarterBriefing: QuarterBriefing | null;
  activeMacroCycleId: string | null;
  lastMacroCycleId: string | null;
  activePolicyCardId: string | null;
  policyCardOptions: string[];
  memberCashflowFreezeDaysLeft: number;
  usedMilestoneIdsThisQuarter: string[];
  deferredCashQueue: DeferredCashItem[];
  otaQuotaCommitment: OtaQuotaCommitment | null;
  morningAlerts: LocalizedText[];
  bridgeLoan: BridgeLoan | null;
  usedEventIds: string[];
  currentDecision: DailyDecision;
  currentEvent: GameEvent | null;
  lastEventResolution: EventResolution | null;
  lastAudit: DailyAuditResult | null;
  history: DailyAuditResult[];
  marketingUsedToday: MarketingActionId | null;
  repliedReviewIndices: number[];
  maintenanceUsedToday: boolean;
  forecastUnlockedUntilDay: number;
  forecastRadarCooldownUntilDay: number;
  revivalUsed: boolean;
  pendingBankruptcy: boolean;
  adsWatchedCount: number;
  totalCommissionPaid: number;
  totalCommissionSaved: number;
}

export type FinalGrade = 'S' | 'A' | 'B' | 'C' | 'D' | 'BANKRUPT';

export interface FinalReportData {
  grade: FinalGrade;
  title: string;
  titleI18n: LocalizedText;
  subtitle: string;
  subtitleI18n: LocalizedText;
  isVictory: boolean;
  isEndless: boolean;
  quarter: number;
  daysSurvived: number;
  endingCash: number;
  ownerValuation: number;
  assetValuation: number;
  totalWealth: number;
  boardFireReason: BoardFireReason | null;
  activeEndlessTitles: EndlessTitleId[];
  totalRooms: number;
  renovationLevel: number;
  restaurantLevel: number;
  branchCount: number;
  totalOperatingProfit: number;
  totalNetProfit: number;
  avgOcc: number;
  avgRevPAR: number;
  peakRevPAR: number;
  peakRevPARDay: number;
  totalCommissionPaid: number;
  totalCommissionSaved: number;
  endingRating: number;
  endingMemberPool: number;
  ownedUpgradesCount: number;
  adsWatchedCount: number;
  insights: string[];
  insightsI18n: LocalizedText[];
  score: number;
}

export interface HallOfFameRecord {
  id: string;
  dateISO: string;
  hotelName?: string;
  scenarioId?: ScenarioId;
  personaId?: PersonaId;
  difficulty?: Difficulty;
  isEndless?: boolean;
  quarter?: number;
  grade: FinalGrade;
  title: string;
  daysSurvived: number;
  endingCash: number;
  ownerValuation?: number;
  avgRevPAR: number;
  score: number;
  totalWealth?: number;
  totalRooms?: number;
  branchCount?: number;
}
