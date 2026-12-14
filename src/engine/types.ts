export type Difficulty = 'easy' | 'normal' | 'hard';

export type Phase =
  | 'title'
  | 'morning'
  | 'decision'
  | 'event'
  | 'audit'
  | 'gameover'
  | 'victory';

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
  shortTag: string;
  weatherIcon: string;
  briefing: string;
  demandMult: number;
  priceMult: number;
  upElasticity: number;
  downElasticity: number;
  gougeThreshold: number;
}

export interface GroupOffer {
  id: string;
  clientName: string;
  description: string;
  rooms: number;
  pricePerRoom: number;
  discountNote: string;
}

export type MilestoneId = 'day10_inspection' | 'day15_rent' | 'day25_festival';

export interface DaySchedule {
  day: number;
  weekdayIndex: number; // 0 = Mon ... 6 = Sun
  weekdayLabel: string;
  isWeekend: boolean;
  conditionId: MarketConditionId;
  milestoneId?: MilestoneId;
  groupOffer?: GroupOffer;
  morningHeadline: string;
}

export interface ActiveBuff {
  id: string;
  label: string;
  description: string;
  remainingDays: number;
  demandMultMod?: number; // e.g. +0.25 => * 1.25
  memberDemandMultMod?: number; // e.g. +0.40 => * 1.40
  vcDelta?: number; // e.g. -5
  fcDelta?: number; // e.g. +1000
  fairPriceMod?: number; // temporary fair price offset
  otaCommissionDelta?: number; // e.g. -0.02 or +0.02
  otaTrafficMult?: number; // e.g. 0.5
  unavailableRooms?: number; // e.g. 8
  lockedAdrDiscount?: number; // e.g. 0.25 (max ADR capped or forced discount)
  conversionRateBonus?: number; // e.g. +0.25 OTA -> member conversion
}

export interface BridgeLoan {
  principal: number;
  repayAmount: number;
  dueDay: number;
}

export type UpgradeId =
  | 'mattress'
  | 'smart_laundry'
  | 'lobby_coffee'
  | 'soundproofing'
  | 'vip_lounge'
  | 'direct_miniapp';

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  cost: number;
  tag: string;
  description: string;
  effectSummary: string;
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
  cost: number;
  tag: string;
  description: string;
  effectSummary: string;
}

export type EventCategory = 'crisis' | 'opportunity' | 'competitor' | 'milestone';

export type AdPlacement = 'forecast_radar' | 'event_rescue' | 'bankruptcy_revival';

export interface EventEffectSpec {
  cashDelta?: number;
  cashDeltaAdrMultiplier?: number; // e.g. -1 => deduct 1x today's ADR
  ratingDelta?: number;
  fairPricePermanentDelta?: number;
  memberPoolDelta?: number;
  unavailableRoomsToday?: number;
  freeRoomCountToday?: number;
  extraFcToday?: number;
  extraVcToday?: number;
  otaTrafficMultToday?: number;
  demandMultToday?: number;
  otaCommissionDeltaToday?: number;
  grantBuff?: ActiveBuff;
  setNextDayCondition?: MarketConditionId;
  nextDayBuff?: ActiveBuff;
  probabilityBranch?: {
    chance: number; // probability of triggering the risk branch (0..1)
    triggeredText: string;
    safeText: string;
    triggeredEffects: Omit<EventEffectSpec, 'probabilityBranch'>;
  };
}

export interface EventChoice {
  id: string;
  label: string;
  tag: string;
  previewSummary: string;
  requiresAd?: boolean;
  adPlacement?: AdPlacement;
  outcomeText: string;
  effects: EventEffectSpec;
}

export interface GameEvent {
  id: string;
  title: string;
  category: EventCategory;
  story: string;
  milestoneId?: MilestoneId;
  isEligible?: (state: GameState) => boolean;
  choices: EventChoice[];
}

export interface EventResolution {
  eventId: string;
  eventTitle: string;
  choiceId: string;
  choiceLabel: string;
  usedAd: boolean;
  outcomeText: string;
  probabilityTriggered?: boolean;
  cashDelta: number;
  ratingDelta: number;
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
  delta: number;
}

export type ExpansionActionId =
  | 'expand_rooms'
  | 'renovate_rooms'
  | 'upgrade_restaurant'
  | 'open_branch';

export interface DailyAuditResult {
  day: number;
  conditionId: MarketConditionId;
  marketFairPrice: number;
  adr: number;
  otaQuota: number;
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
  roomsSold: number;
  occ: number;
  revenue: number;
  commission: number;
  commissionSavedByMembers: number;
  restaurantProfit: number;
  branchProfit: number;
  vc: number;
  fc: number;
  operatingProfit: number;
  eventCashDelta: number;
  loanRepaidAmount: number;
  netCashChange: number;
  endingCash: number;
  revPAR: number;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  ratingBreakdown: RatingReason[];
  memberPoolBefore: number;
  memberPoolAfter: number;
  memberPoolDelta: number;
  memberTurnedAway: number;
  coachingTip?: string;
  eventResolution?: EventResolution;
}

export interface GameState {
  seed: number;
  difficulty?: Difficulty;
  rngState: number;
  phase: Phase;
  day: number;
  cash: number;
  rating: number;
  fairPrice: number;
  memberPool: number;
  extraRooms: number;
  renovationLevel: number;
  restaurantLevel: number;
  branchCount: number;
  schedule: DaySchedule[];
  ownedUpgrades: UpgradeId[];
  activeBuffs: ActiveBuff[];
  bridgeLoan: BridgeLoan | null;
  usedEventIds: string[];
  currentDecision: DailyDecision;
  currentEvent: GameEvent | null;
  lastEventResolution: EventResolution | null;
  lastAudit: DailyAuditResult | null;
  history: DailyAuditResult[];
  marketingUsedToday: MarketingActionId | null;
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
  subtitle: string;
  isVictory: boolean;
  daysSurvived: number;
  endingCash: number;
  assetValuation: number;
  totalWealth: number;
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
  score: number;
}

export interface HallOfFameRecord {
  id: string;
  dateISO: string;
  grade: FinalGrade;
  title: string;
  daysSurvived: number;
  endingCash: number;
  avgRevPAR: number;
  score: number;
  totalWealth?: number;
  totalRooms?: number;
  branchCount?: number;
}
