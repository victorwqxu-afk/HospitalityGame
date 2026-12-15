// src/data/endlessV1.ts

export interface LocalizedText {
  zh: string;
  en: string;
}

// ============================================================================
// 1. 宏观季度周期（每 30 天抽取 1 个，连续两季不重复）
// ============================================================================
export interface MacroCycleModifiers {
  priceElasticityDelta?: number;       // 修正价格弹性 k（正数更怕涨价，负数更耐高价）
  baseDemandDelta?: number;            // 修正基础需求（如 +0.35）
  otaCommissionCap?: number;           // OTA 佣金封顶（如 0.10 表示最高 10%）
  otaTrafficMultiplier?: number;       // OTA 流量倍率
  directDemandMultiplier?: number;     // 自有私域/散客流量倍率
  memberConversionMultiplier?: number; // 私域转化率倍率
  facilityDecayMultiplier?: number;    // 设施折旧倍率
  reputationPenaltyMultiplier?: number;// 差评扣分倍率
  lowPriceBonusThreshold?: number;     // 低于公允价该比例时（如 0.85）额外获得需求加成
  lowPriceBonusDemand?: number;
  minConditionForBonus?: number;       // 达标门槛（如免签潮需设施新旧度 ≥ 70 才吃满红利）
  // 分阶段效果（专用于“资本烧钱入侵”：前 20 天承压，后 10 天吃独食）
  phasedDemand?: {
    phase1EndDayInQuarter: number;     // 季度内第 1~20 天
    phase1DemandMultiplier: number;
    phase2DemandMultiplier: number;    // 季度内第 21~30 天
    phase2ElasticityDelta: number;
  };
}

export interface MacroCycle {
  id: string;
  title: LocalizedText;
  badge: LocalizedText;                // 顶部 HUD 胶囊短标签
  description: LocalizedText;
  ruleSummary: LocalizedText;          // 换季播报页展示的清晰规则提示
  modifiers: MacroCycleModifiers;
}

export const MACRO_CYCLES: MacroCycle[] = [
  {
    id: 'corp_winter',
    title: { zh: '商旅寒冬 · 差标砍半', en: 'Corporate Winter' },
    badge: { zh: '商旅寒冬', en: 'Corp Winter' },
    description: {
      zh: '大厂集体降本增效，高价商旅客对房价极度敏感，但性价比房源与长住客需求反而走高。',
      en: 'Corporations slashed travel budgets. High rates face stiff resistance, while value pricing wins volume.',
    },
    ruleSummary: {
      zh: '涨价客流衰减大幅加剧；定价低于公允价 85% 时获得额外入住率加成。',
      en: 'Steeper price elasticity; pricing below 85% of fair price grants bonus occupancy.',
    },
    modifiers: {
      priceElasticityDelta: 0.9,
      baseDemandDelta: -0.1,
      lowPriceBonusThreshold: 0.85,
      lowPriceBonusDemand: 0.25,
    },
  },
  {
    id: 'visa_free_boom',
    title: { zh: '免签入境潮 · 国际客涌入', en: 'Visa-Free Inbound Boom' },
    badge: { zh: '入境红利', en: 'Inbound Boom' },
    description: {
      zh: '免签政策引爆海外散客潮！国际住客对高价容忍度高且不看国内平台，但极度挑剔硬件维护品质。',
      en: 'Visa-free travel brings high-paying foreign walk-ins who ignore domestic OTAs—if your facilities stay sharp.',
    },
    ruleSummary: {
      zh: '高价耐受度提升、私域/散客客流 +40%（需设施新旧度不低于 70% 才能吃满红利）。',
      en: 'Higher price tolerance & +40% direct/walk-in demand (requires facility condition ≥ 70%).',
    },
    modifiers: {
      priceElasticityDelta: -0.6,
      directDemandMultiplier: 1.4,
      reputationPenaltyMultiplier: 0.75,
      minConditionForBonus: 70,
    },
  },
  {
    id: 'vc_price_war',
    title: { zh: '资本烧钱入侵 · 街区大乱斗', en: 'VC-Backed Price War' },
    badge: { zh: '资本乱斗', en: 'VC Price War' },
    description: {
      zh: '一家拿了融资的新锐连锁在对面开业，前 20 天疯狂 5 折补贴抢客！熬死它，最后 10 天整条街都是你的。',
      en: 'A VC-funded rival opens across the street with 50% subsidies for 20 days. Outlast them to feast on days 21–30.',
    },
    ruleSummary: {
      zh: '季度前 20 天总需求降至 72%；第 21 天起竞品资金链断裂退场，总需求暴涨至 155%！',
      en: 'Quarter days 1–20: 72% demand. Days 21–30: rival collapses, demand surges to 155%!',
    },
    modifiers: {
      phasedDemand: {
        phase1EndDayInQuarter: 20,
        phase1DemandMultiplier: 0.72,
        phase2DemandMultiplier: 1.55,
        phase2ElasticityDelta: -0.5,
      },
    },
  },
  {
    id: 'antitrust_ota',
    title: { zh: '平台反垄断整顿', en: 'OTA Antitrust Crackdown' },
    badge: { zh: '平台整顿', en: 'OTA Antitrust' },
    description: {
      zh: '监管重拳出击，本季度 OTA 佣金强制封顶 10%；但平台顺势砍掉流量补贴，自然曝光腰斩。',
      en: 'Regulators cap OTA commission at 10%, so platforms slash traffic subsidies in retaliation.',
    },
    ruleSummary: {
      zh: 'OTA 抽佣封顶 10%、私域转化率 +60%；但 OTA 自然流量降至 55%。',
      en: 'OTA fee capped at 10% & +60% member conversion, but OTA traffic drops to 55%.',
    },
    modifiers: {
      otaCommissionCap: 0.1,
      otaTrafficMultiplier: 0.55,
      memberConversionMultiplier: 1.6,
    },
  },
  {
    id: 'viral_city_boom',
    title: { zh: '网红城市爆火 · 泼天富贵', en: 'Viral City Boom' },
    badge: { zh: '全城爆火', en: 'Viral Boom' },
    description: {
      zh: '本市突然成为全网顶流打卡地，游客蜂拥而至！但高频满房让设施损耗翻倍，任何失误都会被放大。',
      en: 'Your city goes mega-viral! Massive demand floods in, but rooms wear down fast and bad reviews hurt badly.',
    },
    ruleSummary: {
      zh: '基础需求大幅 +35%；但设施损耗速度 1.8x，且差评口碑打击加重至 1.6x。',
      en: 'Base demand +35%, but 1.8x facility decay and 1.6x bad-review penalty.',
    },
    modifiers: {
      baseDemandDelta: 0.35,
      facilityDecayMultiplier: 1.8,
      reputationPenaltyMultiplier: 1.6,
    },
  },
];

// ============================================================================
// 2. 季度肉鸽策略卡（换季时随机抽 3 选 1，持续 30 天）
// ============================================================================
export interface PolicyCardEffects {
  instantCash?: number;
  memberCashflowFreezeDays?: number;   // 未来 N 天自有会员入住不产生现金（储值卡已预收）
  ancillaryRevenuePerRoom?: number;    // 每售出 1 间房额外产生的副业/推销净利
  dailyReputationDrift?: number;       // 每日自然口碑微调
  fcMultiplier?: number;               // 日固定成本倍率（如 0.75）
  vcDeltaPerRoom?: number;             // 单房变动成本增减
  pFairBonus?: number;                 // 本季度临时公允价加成
  otaTrafficMultiplier?: number;
  otaCommissionDelta?: number;
  memberConversionMultiplier?: number;
  reputationPenaltyMultiplier?: number;
  // 午夜尾房甩卖：夜审时未售出的空房按比例折价清仓
  midnightClearance?: {
    sellRatio: number;                 // 清出空房的比例（如 0.5）
    priceRatioOfFair: number;          // 按公允价的几折甩卖（如 0.55）
  };
}

export interface QuarterlyPolicyCard {
  id: string;
  title: LocalizedText;
  proTag: LocalizedText;
  conTag: LocalizedText;
  description: LocalizedText;
  effects: PolicyCardEffects;
}

export const QUARTERLY_POLICY_CARDS: QuarterlyPolicyCard[] = [
  {
    id: 'prepaid_cards',
    title: { zh: '会员储值卡预售', en: 'Prepaid Member Cards' },
    proTag: { zh: '立刻入账 ¥35,000 现金', en: 'Instant +¥35,000 Cash' },
    conTag: { zh: '前 20 天会员入住 0 现金收入', en: '0 Member Cash for 20 Days' },
    description: {
      zh: '推出“充一万送两千”年卡，瞬间回笼大笔现金救命；但未来 20 天老客刷卡住店不再产生新现金流，成本照扣。',
      en: 'Sell discounted annual passes for massive upfront cash, but member stays yield ¥0 new cash for 20 days.',
    },
    effects: {
      instantCash: 35000,
      memberCashflowFreezeDays: 20,
    },
  },
  {
    id: 'wolf_culture',
    title: { zh: '全员狼性绩效推销', en: 'Aggressive Upsell KPI' },
    proTag: { zh: '每间售出房额外净赚 ¥40', en: '+¥40 Ancillary Profit / Room' },
    conTag: { zh: '住客反感，每日口碑缓慢下滑', en: 'Daily Reputation Drift -0.02' },
    description: {
      zh: '要求前台逢人就推销升房、早餐和红酒，单房赚钱能力飙升，但不少客人觉得像进了理发店办卡。',
      en: 'Force staff to upsell upgrades and wine to every guest. Profits jump, but guests feel pressured.',
    },
    effects: {
      ancillaryRevenuePerRoom: 40,
      dailyReputationDrift: -0.02,
    },
  },
  {
    id: 'self_checkin_kiosk',
    title: { zh: '极简无人自助化', en: 'Unmanned Self Check-In' },
    proTag: { zh: '每日固定成本直降 25%', en: '-25% Daily Fixed Cost' },
    conTag: { zh: '缺少人情味，差评打击加重 35%', en: '+35% Bad Review Penalty' },
    description: {
      zh: '裁撤夜班前台换上刷脸自助机，固定开销大幅瘦身；但遇到突发问题没人及时兜底，客诉杀伤力飙升。',
      en: 'Replace desk shifts with kiosks to slash payroll, but unresolved issues trigger harsher reviews.',
    },
    effects: {
      fcMultiplier: 0.75,
      reputationPenaltyMultiplier: 1.35,
    },
  },
  {
    id: 'luxury_butler',
    title: { zh: '轻奢管家体验升级', en: 'Boutique Butler Service' },
    proTag: { zh: '本季公允价 +¥85，折旧放缓', en: '+¥85 Fair Price & Slower Decay' },
    conTag: { zh: '单房变动成本 +¥35', en: '+¥35 Variable Cost / Room' },
    description: {
      zh: '标配进口洗护、手冲咖啡与夜床甜点，直接抬升酒店定价天花板，但每卖出 1 间房的物料开销也水涨船高。',
      en: 'Add artisan coffee and luxury toiletries to lift your pricing ceiling at higher per-room supply cost.',
    },
    effects: {
      pFairBonus: 85,
      vcDeltaPerRoom: 35,
    },
  },
  {
    id: 'ota_all_in',
    title: { zh: '平台深度流量包', en: 'OTA Traffic Booster' },
    proTag: { zh: 'OTA 渠道客流暴增 45%', en: '+45% OTA Demand' },
    conTag: { zh: '佣金 +4%，私域转化大跌', en: '+4% Fee, Weak Direct Growth' },
    description: {
      zh: '把首页推荐位拉满，淡季也能轻松冲入住率；代价是被平台吸走更多抽成，且几乎留不住自有老客。',
      en: 'Max out OTA visibility to fill rooms effortlessly, trading higher fees and stalled direct membership.',
    },
    effects: {
      otaTrafficMultiplier: 1.45,
      otaCommissionDelta: 0.04,
      memberConversionMultiplier: 0.35,
    },
  },
  {
    id: 'midnight_clearance',
    title: { zh: '午夜尾房盲盒甩卖', en: 'Midnight Flash Clearance' },
    proTag: { zh: '每日清仓 50% 空房回血', en: 'Clears 50% Unsold Rooms' },
    conTag: { zh: '拉低品牌调性，差评风险上升', en: 'Brand Dilution & Higher Complaints' },
    description: {
      zh: '每晚 10 点将没卖完的房间以公允价 5.5 折挂出“特价盲盒”，大幅减少空置浪费，但容易招来挑剔的低价客。',
      en: 'Dump half your unsold rooms at 55% fair price after 10 PM—steady cashflow at the cost of brand prestige.',
    },
    effects: {
      midnightClearance: {
        sellRatio: 0.5,
        priceRatioOfFair: 0.55,
      },
      reputationPenaltyMultiplier: 1.3,
    },
  },
];

// ============================================================================
// 3. 4 类动态节点大考事件（替代无限模式第 10、20 天的重复交租日）
// ============================================================================
export interface MilestoneEffect {
  cash?: number;
  reputation?: number;
  otaScore?: number;
  otaRelation?: number;
  pFairDelta?: number;
  facilityCondition?: number;
  tempOtaCommissionDelta?: { delta: number; durationDays: number };
  tempFcDelta?: { amount: number; durationDays: number };
  tempClosedRooms?: { rooms: number; durationDays: number };
  deferredCashChange?: { amount: number; dueInDays: number }; // 正为回款，负为到期还款（如过桥贷）
  otaQuotaCommitment?: { minOtaRatio: number; durationDays: number; penaltyCash: number };
}

export interface MilestoneOutcomeBranch {
  outcomeText: LocalizedText;
  effect: MilestoneEffect;
}

export interface MilestoneChoice {
  id: string;
  label: LocalizedText;
  riskHint: LocalizedText;
  // 可选：基于状态的条件检定（如飞检检查 facilityCondition >= 75）
  conditionCheck?: {
    metric: 'facilityCondition' | 'reputation' | 'cash';
    minThreshold: number;
    onPass: MilestoneOutcomeBranch;
    onFail: MilestoneOutcomeBranch;
  };
  // 可选：纯概率赌博分支（无 conditionCheck 时生效）
  probabilisticCheck?: {
    successChance: number;             // 0~1，使用游戏 RNG 检定
    onSuccess: MilestoneOutcomeBranch;
    onFail: MilestoneOutcomeBranch;
  };
  // 确定性结果（前两者都不存在时生效）
  guaranteed?: MilestoneOutcomeBranch;
}

export interface EndlessMilestoneEvent {
  id: 'ota_renewal' | 'surprise_inspection' | 'headhunter_poach' | 'bank_stress_test';
  categoryBadge: LocalizedText;
  title: LocalizedText;
  description: LocalizedText;
  choices: MilestoneChoice[];
}

export const ENDLESS_MILESTONE_EVENTS: EndlessMilestoneEvent[] = [
  {
    id: 'ota_renewal',
    categoryBadge: { zh: '季度大考 · 渠道博弈', en: 'Quarterly Exam · OTA Talks' },
    title: { zh: '【谈判桌】OTA 季度框架续约日', en: '[Negotiation] Quarterly OTA Contract Renewal' },
    description: {
      zh: 'OTA 区域总监带着新季度合约上门了：想拿到更低抽佣？必须签下“房源保底对赌协议”。',
      en: 'The OTA regional director arrives with a new contract: want lower commissions? Commit to a strict room-share quota.',
    },
    choices: [
      {
        id: 'ota_sign_quota',
        label: { zh: '签下房源保底对赌，换取佣金大降', en: 'Sign Quota Guarantee for Lower Fees' },
        riskHint: { zh: '【未来 15 天佣金直降 · 须维持高 OTA 配额，违约将赔巨款】', en: '[Lower fees for 15 days · Heavy penalty if OTA quota breached]' },
        guaranteed: {
          outcomeText: {
            zh: '合约签定！抽佣瞬间顺眼了不少，但小陈在白板上画了个大红圈提醒你：未来半个月千万别手抖关了 OTA。',
            en: 'Signed! Commissions dropped nicely, but Chen circles the quota warning in red on your whiteboard.',
          },
          effect: {
            otaRelation: 15,
            tempOtaCommissionDelta: { delta: -0.04, durationDays: 15 },
            otaQuotaCommitment: { minOtaRatio: 0.6, durationDays: 15, penaltyCash: 8000 },
          },
        },
      },
      {
        id: 'ota_refuse_quota',
        label: { zh: '拒绝捆绑，宁可多交点佣金保自由', en: 'Refuse Lock-In, Pay Standard Surcharge' },
        riskHint: { zh: '【保留 100% 控房自由 · 短期佣金小幅上浮且平台不太开心】', en: '[Full pricing freedom · Higher short-term fee & cooler OTA ties]' },
        guaranteed: {
          outcomeText: {
            zh: '总监礼貌地收起合同，顺手把你的佣金往上调了一档。至少你保住了旺季随时切私域的主动权。',
            en: 'The director shrugs and bumps your rate up a notch. At least you still own your inventory.',
          },
          effect: {
            otaRelation: -10,
            tempOtaCommissionDelta: { delta: 0.03, durationDays: 15 },
          },
        },
      },
      {
        id: 'ota_pay_promo',
        label: { zh: '直接花钱买断“季度特惠费率卡”', en: 'Pay Upfront Fee for Preferred Rate' },
        riskHint: { zh: '【支出一次性现金 · 无捆绑享受低佣金与关系加成】', en: '[Upfront cash cost · Clean discount with zero strings attached]' },
        guaranteed: {
          outcomeText: {
            zh: '钞能力让谈判只用了三分钟。总监笑容满面地把 VIP 费率给你批了下来。',
            en: 'Upfront cash wrapped up the meeting in 3 minutes flat. VIP commission rate unlocked.',
          },
          effect: {
            cash: -5500,
            otaRelation: 20,
            tempOtaCommissionDelta: { delta: -0.03, durationDays: 20 },
          },
        },
      },
    ],
  },

  {
    id: 'surprise_inspection',
    categoryBadge: { zh: '季度大考 · 合规飞检', en: 'Quarterly Exam · Surprise Audit' },
    title: { zh: '【突击飞检】消防与卫生联合暗访', en: '[Surprise Audit] Fire & Hygiene Inspection' },
    description: {
      zh: '业内群突然炸锅：联合检查组已经在隔壁街道逐家敲门了，下午大概率轮到你家！看看你现在的设施维护状态，决定怎么应对？',
      en: 'Inspectors are sweeping the block and heading your way this afternoon! Check your facility condition and decide fast.',
    },
    choices: [
      {
        id: 'insp_face_it',
        label: { zh: '底气十足，直接开门迎接检查！', en: 'Welcome Inspectors Confidently' },
        riskHint: { zh: '【零花费 · 设施维护达标将获满分表彰，不达标则面临重罚停业】', en: '[Zero cost · Pass if facility is well-maintained; heavy fine & shutdown if poor]' },
        conditionCheck: {
          metric: 'facilityCondition',
          minThreshold: 75,
          onPass: {
            outcomeText: {
              zh: '检查组连床底和消防栓都挑不出毛病！当场授予你“街区示范酒店”流动红旗，口碑与溢价双双起飞！',
              en: 'Spotless from baseboards to fire hoses! You earned the "Model Hotel" award—reputation and value soar.',
            },
            effect: { reputation: 0.35, pFairDelta: 30, otaScore: 0.2 },
          },
          onFail: {
            outcomeText: {
              zh: '完了！老化的线路和泛黄的角落被当场拍了照，喜提大额罚单外加封房整改两天！',
              en: 'Busted! Worn fixtures got photographed on the spot—heavy fine plus a 2-day partial shutdown.',
            },
            effect: { cash: -6500, reputation: -0.35, tempClosedRooms: { rooms: 8, durationDays: 2 } },
          },
        },
      },
      {
        id: 'insp_emergency_fix',
        label: { zh: '立刻花重金找工程队突击抢修大扫除', en: 'Hire Emergency Crew for Rapid Overhaul' },
        riskHint: { zh: '【破财消灾 · 稳妥过检并顺手拉高设施新旧度】', en: '[Spend cash now · Guaranteed pass + facility boost]' },
        guaranteed: {
          outcomeText: {
            zh: '临时叫来的抢修队赶在检查组进门前 10 分钟刷完了最后一块踢脚线，有惊无险安全过关！',
            en: 'The emergency crew finished painting 10 minutes before inspectors walked in. Safe and spotless!',
          },
          effect: { cash: -4800, facilityCondition: 14, reputation: 0.1 },
        },
      },
    ],
  },

  {
    id: 'headhunter_poach',
    categoryBadge: { zh: '季度大考 · 人才攻防', en: 'Quarterly Exam · Talent War' },
    title: { zh: '【挖角危机】竞品高薪撬你核心骨干', en: '[Poaching Alert] Rival Tries to Steal Key Staff' },
    description: {
      zh: '隔壁新开的五星级酒店给你的核心运营团队开出了涨薪 40% 的挖角 Offer，骨干们正拿着辞职信在你办公室门口徘徊。',
      en: 'A rival hotel offered your core operations team a 40% raise. Resignation letters are hovering outside your door.',
    },
    choices: [
      {
        id: 'poach_raise',
        label: { zh: '咬牙涨薪留人，顺便发团建红包', en: 'Match Salary & Hand Out Retention Bonus' },
        riskHint: { zh: '【抬高未来半月人力开销 · 稳住军心并微幅提升口碑】', en: '[Higher payroll for 15 days · Keeps team loyal & boosts service]' },
        guaranteed: {
          outcomeText: {
            zh: '看着到账的留任奖金，大伙默默撕掉了辞职信。小陈嘀咕了一句：“老板，我刚才也差点收到猎头微信……”',
            en: 'Bonuses landed, resignation letters shredded. Chen mutters: "Boss, my phone was ringing too..."',
          },
          effect: { cash: -2500, tempFcDelta: { amount: 450, durationDays: 15 }, reputation: 0.15 },
        },
      },
      {
        id: 'poach_equity',
        label: { zh: '召开激情动员会，画一张“年底分红大饼”', en: 'Give Passionate Speech & Promise Year-End Equity' },
        riskHint: { zh: '【零成本博弈 · 一半概率靠情怀留住，失败则骨干集体跑路影响售房】', en: '[Zero cost gamble · 50% charm them, 50% walkout hits capacity]' },
        probabilisticCheck: {
          successChance: 0.5,
          onSuccess: {
            outcomeText: {
              zh: '你声情并茂的创业演讲居然真的把大家感动了！全员表态陪你干翻整条街，一分钱没多花！',
              en: 'Your founder speech actually worked! The team rallied behind your vision without costing a dime.',
            },
            effect: { reputation: 0.1 },
          },
          onFail: {
            outcomeText: {
              zh: '大饼太干噎着人了，核心骨干连夜提桶跑路！人手严重短缺导致未来 3 天大量房间来不及打扫。',
              en: 'Nobody bought the pitch. Half the team walked out, leaving rooms uncleaned for 3 days.',
            },
            effect: { reputation: -0.25, tempClosedRooms: { rooms: 7, durationDays: 3 } },
          },
        },
      },
      {
        id: 'poach_replace',
        label: { zh: '好聚好散，立刻花钱走猎头补招新人', en: 'Let Them Go & Pay Agency for Fast Replacements' },
        riskHint: { zh: '【支付招聘费并承受 1 天磨合阵痛 · 不增加长期固定日薪】', en: '[One-time hiring fee + 1-day hiccup · Keeps daily payroll flat]' },
        guaranteed: {
          outcomeText: {
            zh: '铁打的酒店流水的兵。虽然交接那天手忙脚乱出了一点小差错，但好在没把日薪成本锁死在高位。',
            en: 'New hires arrived fast. One chaotic handover day, but your recurring payroll stayed lean.',
          },
          effect: { cash: -3600, tempClosedRooms: { rooms: 4, durationDays: 1 } },
        },
      },
    ],
  },

  {
    id: 'bank_stress_test',
    categoryBadge: { zh: '季度大考 · 资金压力', en: 'Quarterly Exam · Cashflow Test' },
    title: { zh: '【财税与授信】季度综合税费与银行抽检', en: '[Finance Test] Quarterly Tax & Credit Review' },
    description: {
      zh: '季度税费、物业能耗差额与银行授信复审撞在了同一天。账上现金充裕可以直接清账拿高信用；手头紧也可以借一笔短期过桥贷周转。',
      en: 'Quarterly taxes, utility adjustments, and bank credit review hit on the same day. Pay clean or tap a short-term bridge loan.',
    },
    choices: [
      {
        id: 'bank_pay_full',
        label: { zh: '全额按期清账，刷满银行与商业信用', en: 'Pay in Full on Time' },
        riskHint: { zh: '【立刻扣除一笔税费账单 · 换取高信用口碑，无后续负债】', en: '[Pay quarterly bill immediately · Reputation boost, zero debt]' },
        guaranteed: {
          outcomeText: {
            zh: '干脆利落打款结清！银行客户经理当场把你评为“优质商户”，还给你介绍了几个企业客户。',
            en: 'Paid cleanly on time! Your bank manager upgraded you to VIP Tier and referred local corporate clients.',
          },
          effect: { cash: -7500, reputation: 0.2 },
        },
      },
      {
        id: 'bank_bridge_loan',
        label: { zh: '申请“15 天商业过桥贷”先拿一笔现金流', en: 'Take 15-Day Bridge Loan for Liquidity' },
        riskHint: { zh: '【立刻进账大笔应急现金 · 15 天后连本带息强制划扣，高利息】', en: '[Instant liquidity boost · Auto-deducted with steep interest in 15 days]' },
        guaranteed: {
          outcomeText: {
            zh: '应急资金秒到账，眼前危机瞬间解除。小陈在日历 15 天后贴了张骷髅头便利贴：“老板，那天必须留够还款！”',
            en: 'Emergency cash hit the account instantly. Chen sticks a skull note 15 days ahead: "DO NOT MISS THIS."',
          },
          effect: {
            cash: 18000,
            deferredCashChange: { amount: -21500, dueInDays: 15 },
          },
        },
      },
      {
        id: 'bank_austerity',
        label: { zh: '申请分期缓缴 + 启动 5 天极简节能模式', en: 'Request Installment + 5-Day Energy Austerity' },
        riskHint: { zh: '【大幅减轻眼前支出压力 · 未来 5 天空调限温略有损住客体验】', en: '[Minimal upfront hit · 5 days of strict austerity slightly hurts reviews]' },
        guaranteed: {
          outcomeText: {
            zh: '公共区域调暗了一半灯光、电梯停了一台，硬生生把现金流扛了下来，但有客人吐槽大堂像鬼屋。',
            en: 'Dimmed lobby lights and a shut elevator saved cashflow, though guests joked the lobby felt haunted.',
          },
          effect: {
            cash: -2500,
            deferredCashChange: { amount: -5500, dueInDays: 10 },
            reputation: -0.15,
          },
        },
      },
    ],
  },
];