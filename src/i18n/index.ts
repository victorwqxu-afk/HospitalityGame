import type { LocalizedText } from '../data/scenarios';

export type Language = 'zh' | 'en';

export function pickText(text: LocalizedText, lang: Language): string {
  return lang === 'en' ? text.en : text.zh;
}

export const UI_TEXT = {
  appTitle: { zh: '酒店大亨', en: 'Hotel Tycoon' },
  appSubtitle: { zh: '精品酒店经营模拟', en: 'Boutique Hotel Sim' },
  langSwitch: { zh: 'EN', en: '中文' },

  // Wizard Steps
  step1Short: { zh: '1 剧本', en: '1 Scenario' },
  step2Short: { zh: '2 店长', en: '2 Manager' },
  step3Short: { zh: '3 难度', en: '3 Difficulty' },
  step1Heading: { zh: '选择接手门店剧本', en: 'Choose Your Hotel Scenario' },
  step2Heading: { zh: '选择开局店长人设', en: 'Choose Your Manager Persona' },
  step3Heading: { zh: '选择经营难度并开业', en: 'Select Difficulty & Launch' },
  nextStep: { zh: '下一步 →', en: 'Next →' },
  prevStep: { zh: '← 上一步', en: '← Back' },
  launchHotel: { zh: '开业', en: 'Open Hotel' },
  continueSaved: { zh: '继续存档', en: 'Continue Save' },
  unlockAllTestOn: { zh: '全剧本测试：已开启', en: 'Test Unlock All: ON' },
  unlockAllTestOff: { zh: '一键解锁全剧本（测试）', en: 'Unlock All Scenarios (Test)' },
  lockedLabel: { zh: '未解锁', en: 'Locked' },
  unlockedLabel: { zh: '已解锁', en: 'Unlocked' },
  roomsUnit: { zh: '间房', en: 'Rooms' },
  dailyRentPrefix: { zh: '日租', en: 'Daily FC' },
  endlessBestPrefix: { zh: '无尽纪录', en: 'Endless Best' },
  daysUnit: { zh: '天', en: 'd' },
  metaBestGrade: { zh: '历史最高段位', en: 'Best Grade' },
  metaTitlesCount: { zh: '称号图鉴', en: 'Titles' },

  // Masthead
  quarterPill: { zh: 'Q', en: 'Q' },
  inflationShort: { zh: '租金通胀', en: 'Rent Inflation' },
  cashLabel: { zh: '现金', en: 'Cash' },
  ratingLabel: { zh: '口碑', en: 'Rating' },
  facilityLabel: { zh: '设施', en: 'Facility' },
  membersLabel: { zh: '会员', en: 'Members' },
  retireEndlessBtn: { zh: '主动退休', en: 'Retire' },
  cycleMilestone10: { zh: 'D10 账单', en: 'D10 Bill' },
  cycleMilestone20: { zh: 'D20 账单', en: 'D20 Bill' },
  cycleMilestone25: { zh: 'D25 旺季', en: 'D25 Peak' },

  // Weather
  weatherLabels: {
    sunny: { zh: '晴朗好天气', en: 'Sunny' },
    cloudy: { zh: '多云平稳', en: 'Cloudy' },
    rain: { zh: '阴雨降温', en: 'Rainy' },
    extreme: { zh: '暴雨/台风预警', en: 'Extreme Storm' },
  },

  // Operations Dock
  roomPriceLabel: { zh: '房价', en: 'Rate' },
  snapFairPrice: { zh: '参考价', en: 'Fair' },
  otaQuotaLabel: { zh: '平台放房', en: 'OTA Quota' },
  otaQuotaAllocated: { zh: '平台', en: 'OTA' },
  otaQuotaMembers: { zh: '留给直订与散客', en: 'Direct & Walk-in' },
  tycoonOtaNotice: {
    zh: '地产老炮特质：前 30 天禁用 OTA（仅靠自有会员、散客与协议团生存）',
    en: 'Real Estate Veteran Trait: OTA disabled Days 1–30 (Direct, Walk-in & Group only)',
  },
  presetAllOta: { zh: '全放平台', en: 'Max OTA' },
  presetBalanced: { zh: '留房给会员', en: 'Reserve Members' },
  presetPrivateOnly: { zh: '全留直订', en: 'Direct Only' },
  groupOfferTitle: { zh: '团单', en: 'Group' },
  groupDecline: { zh: '婉拒', en: 'Decline' },
  groupAccept: { zh: '接团', en: 'Accept' },
  staffingTitle: { zh: '排班', en: 'Staffing' },
  expectedOccupancyTitle: { zh: '预计入住', en: 'Expected Occ' },
  day1Tip: {
    zh: '💡 提示：调整房价和配额观察预计入住率变化，满意后开店迎客',
    en: '💡 Tip: Tune ADR and channel quota to see Expected Occupancy before opening',
  },
  openBusinessBtn: { zh: '开店营业', en: 'Open Tonight' },

  // Event & Result Phase
  eventChoicesAria: { zh: '事件应对选择', en: 'Event Choices' },
  eventOutcomeHeading: { zh: '处理结果', en: 'Outcome' },
  proceedToAuditBtn: { zh: '查看夜审', en: 'Night Audit' },
  immunityTriggeredBanner: {
    zh: '🛡️ 前 OTA 资深 BD 免死金牌生效：已自动抵消本次平台限流惩罚！',
    en: '🛡️ Ex-OTA BD Immunity Activated: Blocked the OTA traffic throttle penalty!',
  },

  // Audit Phase
  nightSummaryTitle: { zh: '第 {day} 夜', en: 'Night {day}' },
  revparLabel: { zh: 'RevPAR', en: 'RevPAR' },
  toggleLedgerShow: { zh: '财务明细', en: 'Ledger' },
  toggleLedgerHide: { zh: '收起明细', en: 'Hide Ledger' },
  nightReviewsTitle: { zh: '住客评价', en: 'Guest Reviews' },
  replyBtn: { zh: '回复拉好感', en: 'Reply' },
  repliedDone: { zh: '已暖心回复 ✓', en: 'Replied ✓' },
  maintenanceTitle: { zh: '工程养护', en: 'Maintenance' },
  maintenanceBtn: { zh: '日常维护', en: 'Maintain' },
  maintenanceDone: { zh: '今日已维护 ✓', en: 'Maintained ✓' },
  advanceDayBtn: { zh: '进入第 {day} 天', en: 'Day {day}' },
  day30FinishBtn: { zh: '第 30 夜收官 · 查看经营成绩单 →', en: 'Day 30 Complete · View Final Report →' },

  // Endless Quarter Briefing Modal
  quarterBriefingBadge: { zh: '无尽通胀模式 · 新季度来袭', en: 'Endless Inflation · New Quarter' },
  quarterBriefingTitle: {
    zh: 'Q{quarter} 新季度房东涨租与商圈升级',
    en: 'Q{quarter}: Landlord Rent Hike & District Rivals',
  },
  quarterBriefingBtn: { zh: '迎战新季度 →', en: 'Face the New Quarter →' },
  quarterOutlookTitle: { zh: 'Q{quarter} · 宏观风向', en: 'Q{quarter} · Macro Outlook' },
  quarterPolicyHeading: {
    zh: '季度董事会策略卡（三选一 · 持续 30 天）',
    en: 'Quarterly Board Policy Card (Pick 1 of 3 · Lasts 30 Days)',
  },
  quarterPolicyConfirm: { zh: '拍板执行并开启本季营业 →', en: 'Confirm Policy & Start Quarter →' },
  cycleExam10: { zh: 'D10 季度大考', en: 'D10 Exam' },
  cycleExam20: { zh: 'D20 季度大考', en: 'D20 Exam' },
  endlessExam10Short: { zh: 'D10 季度大考节点', en: 'D10 Quarterly Exam' },
  endlessExam20Short: { zh: 'D20 季度大考节点', en: 'D20 Quarterly Exam' },

  // Final Report
  victoryBadge: { zh: '30 天求生通关', en: '30-Day Victory' },
  endlessReportBadge: { zh: '无尽模式结算', en: 'Endless Mode Settlement' },
  bankruptBadge: { zh: '现金流断裂破产', en: 'Bankruptcy Settlement' },
  boardFiredBadge: { zh: '被董事会解雇', en: 'Dismissed by Board' },
  enterEndlessBtn: {
    zh: '🔥 继续掌舵（进入无尽通胀模式）→',
    en: '🔥 Stay at the Helm (Endless Inflation Mode) →',
  },
  restartSameBtn: { zh: '同配置重开一局', en: 'Replay Same Build' },
  backToWizardBtn: { zh: '返回三步开局页', en: 'Back to Setup Wizard' },

  // Endless V2: Financial Audit Modal, Board KPI HUD, Heavy Assets & Titles
  quarterAuditBadge: { zh: '季度收官审计 · 利润归集', en: 'Quarter-End Audit · Profit Sweep' },
  quarterAuditTitle: {
    zh: 'Q{quarter} 财务决算审计与集团利润归集',
    en: 'Q{quarter} Financial Audit & Group Distribution',
  },
  quarterAuditConfirmBtn: {
    zh: '确认财报并进入 Q{quarter} →',
    en: 'Confirm Audit & Enter Q{quarter} →',
  },
  ownerValuationLabel: { zh: '老板身价', en: 'Owner Val' },
  boardKpiShort: { zh: '董事会', en: 'Board' },
  starDecayUrgent: { zh: '商圈升级·急需换牌翻新', en: 'Upgrade Urgently Needed' },
  heavyAssetsTab: { zh: '重资产', en: 'Assets' },
  otaTerminatorNotice: {
    zh: 'OTA 终结者生效：全平台合作已断流，依靠自有私域(+12%)经营',
    en: 'OTA Terminator Active: Platforms cut off; private members +12% demand & fair rate',
  },
  endlessTitlesSection: { zh: '无尽战绩称号', en: 'Endless Mastery Titles' },

  // Phase 1: OTA Weight, Per-Key Room Renovations, Amenities & Member Limits
  otaWeightPrefix: { zh: '推流', en: 'Exposure' },
  otaWeightFrozenLabel: { zh: '冻结 50', en: 'Frozen 50' },
  otaCpcBtn: { zh: '📣 CPC竞价推流', en: '📣 CPC Boost' },
  otaCpcActiveBadge: { zh: 'CPC竞价保护中', en: 'CPC Boost Active' },
  otaGoldBtn: { zh: '🤝 签15天金牌协议', en: '🤝 15d Gold Contract' },
  otaGoldActiveBadge: { zh: '15天金牌协议中', en: 'Gold Contract Active' },
  roomUpgradesTab: { zh: '客房改造', en: 'Rooms' },
  amenitiesTab: { zh: '康体配套', en: 'Wellness' },
  memberPointsLabel: { zh: '积分免房进度', en: 'Points Progress' },
  memberPromoCooldownLabel: { zh: '推广冷却', en: 'Cooldown' },
  memberPromoQuotaLabel: { zh: '本季次数', en: 'Quarter Limit' },
  pointsFreeRoomsBadge: { zh: '🎁 积分免房兑换', en: '🎁 Points Free Rooms' },
  publicPassToggle: { zh: '对外售卖居民月卡', en: 'Public Monthly Pass' },

  // Phase 2: F&B, Chain Branches, POMEC, Member App R&D & Auto-Operate
  fnbTab: { zh: '西餐厅', en: 'Dining' },
  trevparLabel: { zh: 'TRevPAR', en: 'TRevPAR' },
  memberAppTitle: { zh: '自有会员体系 / App 研发', en: 'Direct Loyalty & App R&D' },
  memberAppBuildV1Btn: { zh: '研发会员 App', en: 'Build Loyalty App' },
  memberAppUpgradeV2Btn: { zh: '升级独立 App', en: 'Upgrade Native App' },
  memberAppLockedHint: {
    zh: '需先研发上线【基础会员小程序】后解锁直订留房与招募',
    en: 'Develop Lite Loyalty App first to unlock direct member allocations & promos',
  },
  autoOperateBtn: { zh: '⚡ 策略托管', en: '⚡ Auto-Operate' },
  autoOperateUnlockHint: { zh: '第 4 天起解锁策略托管', en: 'Unlocks Day 4' },
  autoStopBigMarketLabel: { zh: '大行情/台风自动暂停', en: 'Pause on Peak / Storm' },
  continueAutoOperateBtn: { zh: '继续托管营业 →', en: 'Continue Auto-Operate →' },
  pauseAutoOperateBtn: { zh: '暂停托管 · 调整策略', en: 'Pause · Adjust Strategy' },
  pomecBreakdownBtn: { zh: '资产拆解', en: 'Breakdown' },
  hotelNameLabel: { zh: '自定义酒店名称', en: 'Custom Hotel Name' },
  hotelNamePlaceholder: { zh: '栖梧公馆', en: 'Qiwu Mansion' },
  tapAchievementsBtn: { zh: 'TapTap 成就', en: 'Achievements' },
  tapCloudSavedToast: { zh: '☁️ 云端进度已同步', en: '☁️ Cloud save synced' },
} as const;
