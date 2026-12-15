// src/data/scenarios.ts

export interface LocalizedText {
  zh: string;
  en: string;
}

export type ScenarioId = 'old_town' | 'cbd_flagship' | 'coastal_resort' | 'viral_boutique';

export interface DemandCurveConfig {
  weekdayMultiplier: number;        // 工作日基础需求乘数
  weekendMultiplier: number;        // 周末基础需求乘数
  rainMultiplier: number;           // 普通雨天乘数
  extremeWeatherMultiplier: number; // 极端天气（暴雨/台风）乘数
  peakEventMultiplier: number;      // 周边大事件（演唱会/峰会/节假日）乘数
  weatherProbabilities: {           // 每日天气生成权重（总和为 1）
    sunny: number;
    cloudy: number;
    rain: number;
    extreme: number;                // 暴雨或台风
  };
}

export interface ScenarioEventEffect {
  cash?: number;
  reputation?: number;
  otaScore?: number;
  otaRelation?: number;
  pFairDelta?: number;
  facilityCondition?: number;
  memberPoolDelta?: number;
  demandMultiplier?: {
    value: number;
    durationDays: number;
  };
  accountsReceivable?: {
    amount: number;
    dueInDays: number;
  };
  tempClosedRooms?: {               // 临时封房（如爆水管、淡季关楼层省电）
    rooms: number;
    durationDays: number;
  };
  tempFcDelta?: {                   // 临时日固定成本增减（负数代表省成本）
    amount: number;
    durationDays: number;
  };
}

export interface ScenarioEventChoice {
  id: string;
  label: LocalizedText;
  riskHint: LocalizedText;          // UI 展示给玩家的半透明方向提示（隐藏具体数字）
  outcomeText: LocalizedText;       // 玩家点击后弹出的黑色幽默结算文案
  effect: ScenarioEventEffect;      // 引擎实际执行的精确数值
}

export interface ScenarioEvent {
  id: string;
  scenarioId: ScenarioId;
  minDay?: number;                  // 最早触发天数，防止开局暴毙
  title: LocalizedText;
  description: LocalizedText;
  choices: ScenarioEventChoice[];
}

export interface ScenarioConfig {
  id: ScenarioId;
  name: LocalizedText;
  tagline: LocalizedText;
  difficultyStars: 1 | 2 | 3 | 4;
  unlockRequirement?: LocalizedText;
  // 核心基础数值
  totalRooms: number;
  initialCash: number;
  initialFairPrice: number;         // 初始市场公允价 P_fair
  variableCostPerRoom: number;      // 单间售出变动成本 VC
  dailyFixedCost: number;           // 每日固定成本 FC
  billDayAmount: number;            // 第 10 / 20 天刚性账单金额
  otaCommissionRate: number;        // 初始 OTA 抽佣比例
  // 初始状态与系数
  initialReputation: number;        // 初始口碑 (1.0 - 5.0)
  initialOtaScore: number;          // 初始 OTA 评分 (1.0 - 5.0)
  initialMemberPool: number;        // 初始自有会员池
  priceElasticity: number;          // 价格弹性指数 k：exp(-k * (ADR - P_fair) / P_fair)
  reputationSensitivity: number;    // 口碑敏感度倍率（越高则差评扣分和客流打击越狠）
  facilityDecayMultiplier: number;  // 设施折旧倍率（海滨潮湿环境更高）
  demandCurve: DemandCurveConfig;
  exclusiveEvents: ScenarioEvent[];
}

export const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  // ============================================================================
  // 剧本 1：老城翻新店（默认基准线）
  // ============================================================================
  old_town: {
    id: 'old_town',
    name: { zh: '老城翻新店', en: 'Old Town Renovation' },
    tagline: {
      zh: '30间房的破产烂摊子，先活过物业账单，再养私域反杀平台。',
      en: 'A 30-room fixer-upper on the brink. Survive rent, build direct bookings, ditch OTA.',
    },
    difficultyStars: 2,
    totalRooms: 30,
    initialCash: 15000,
    initialFairPrice: 300,
    variableCostPerRoom: 45,
    dailyFixedCost: 3200,
    billDayAmount: 6000,
    otaCommissionRate: 0.18,
    initialReputation: 3.6,
    initialOtaScore: 3.8,
    initialMemberPool: 15,
    priceElasticity: 2.5,
    reputationSensitivity: 1.0,
    facilityDecayMultiplier: 1.1,
    demandCurve: {
      weekdayMultiplier: 0.85,
      weekendMultiplier: 1.25,
      rainMultiplier: 0.75,
      extremeWeatherMultiplier: 0.55,
      peakEventMultiplier: 1.75,
      weatherProbabilities: { sunny: 0.45, cloudy: 0.30, rain: 0.20, extreme: 0.05 },
    },
    exclusiveEvents: [
      {
        id: 'ot_pipe_burst',
        scenarioId: 'old_town',
        minDay: 4,
        title: { zh: '【老楼暗雷】三楼总水管半夜爆裂', en: '[Old Building Curse] Midnight Pipe Burst' },
        description: {
          zh: '凌晨两点，三楼走廊秒变威尼斯水城。水电工睡眼惺忪地报价：要么打个胶临时堵上凑合卖房，要么彻底停水换管子。',
          en: 'At 2 AM, the 3rd floor turns into Venice. The plumber offers a duct-tape patch or a full pipe replacement.',
        },
        choices: [
          {
            id: 'ot_pipe_full',
            label: { zh: '封停三楼，花钱彻底换新管', en: 'Close Floor & Replace Pipes' },
            riskHint: { zh: '【支出大笔维修费并短期少卖房 · 彻底提升硬件新旧度】', en: '[High cost & fewer rooms short-term · Major facility boost]' },
            outcomeText: {
              zh: '虽然少卖了几天房肉疼得要命，但换完管子后连洗澡水压都稳了，保洁阿姨再也不用半夜舀水了。',
              en: 'Closing rooms hurt, but water pressure is rock-solid now and housekeeping stopped crying.',
            },
            effect: { cash: -3500, facilityCondition: 12, tempClosedRooms: { rooms: 6, durationDays: 2 } },
          },
          {
            id: 'ot_pipe_patch',
            label: { zh: '打胶凑合堵上，天亮照常卖房', en: 'Quick Patch & Keep Selling' },
            riskHint: { zh: '【几乎不花钱保住满房 · 极易引发潮湿霉味差评】', en: '[Save cash & rooms · High risk of dampness complaints]' },
            outcomeText: {
              zh: '水暂时止住了，但三楼弥漫着一股浓郁的地下室风味，退房客人纷纷在评论区问你是不是在养蘑菇。',
              en: 'The leak stopped, but the 3rd floor smells like a swamp. Guests ask if you farm mushrooms.',
            },
            effect: { cash: -400, reputation: -0.35, otaScore: -0.25, facilityCondition: -8 },
          },
        ],
      },
      {
        id: 'ot_construction',
        scenarioId: 'old_town',
        minDay: 8,
        title: { zh: '【街区阵痛】门前老街突击修路', en: '[Street Chaos] Sudden Roadwork Outside' },
        description: {
          zh: '早上七点，挖掘机准时在酒店大门正前方奏响交响乐，整条街尘土飞扬，刚住下的客人冲到前台质问你为什么不提前告知。',
          en: 'Jackhammers start a 7 AM symphony right outside your lobby. Angry guests storm the front desk.',
        },
        choices: [
          {
            id: 'ot_const_gift',
            label: { zh: '全员派发降噪耳塞 + 免费早餐券安抚', en: 'Hand Out Earplugs & Free Breakfast' },
            riskHint: { zh: '【额外破费安抚客群 · 稳住口碑甚至圈一波好感】', en: '[Spend cash on goodwill · Protect reputation]' },
            outcomeText: {
              zh: '客人戴上耳塞啃着热包子，气消了一大半，还有人发朋友圈夸你“危机公关挺实在”。',
              en: 'Earplugs and warm buns worked wonders. Some guests even praised your honest crisis handling.',
            },
            effect: { cash: -1600, reputation: 0.15, demandMultiplier: { value: 0.88, durationDays: 3 } },
          },
          {
            id: 'ot_const_cut',
            label: { zh: '顺势降价甩卖，主打“不介意吵的来”', en: 'Slash Rates for Heavy Sleepers' },
            riskHint: { zh: '【省去公关成本 · 未来几天自然客流与评分双受损】', en: '[Zero upfront cost · Lower demand & score for days]' },
            outcomeText: {
              zh: '你省下了公关费，但评论区清一色写着“早上七点免费人工叫醒服务，震得床都在抖”。',
              en: 'You saved money, but reviews now call your hotel "a free 7 AM earthquake wake-up call."',
            },
            effect: { reputation: -0.25, otaScore: -0.2, demandMultiplier: { value: 0.72, durationDays: 3 } },
          },
        ],
      },
      {
        id: 'ot_indie_film',
        scenarioId: 'old_town',
        minDay: 14,
        title: { zh: '【意外之喜】文艺电影剧组看中大堂', en: '[Surprise] Indie Film Crew Wants Your Lobby' },
        description: {
          zh: '一位留着长发的独立导演说你家老城大堂极具“落魄年代感”，想包场拍两天戏。你可以直接收场地费，或者赌电影上映带火打卡。',
          en: 'An artsy director loves your "faded vintage" lobby and wants to film for 2 days. Take guaranteed location cash now, or bet on viral movie fame?',
        },
        choices: [
          {
            id: 'ot_film_cash',
            label: { zh: '先收场地费要紧，封停部分客房配合拍摄', en: 'Take Location Fee & Block Rooms' },
            riskHint: { zh: '【落袋大笔现金补贴 · 短期减少部分可售房量】', en: '[Guaranteed cash inflow · Fewer sellable rooms short-term]' },
            outcomeText: {
              zh: '剧组包下两层取景还留了一箱道具，实打实的场地费直接稳住了本周现金流。',
              en: 'The crew paid promptly and transformed two floors into a set, stabilizing your cash reserve.',
            },
            effect: { cash: 4200, tempClosedRooms: { rooms: 5, durationDays: 2 } },
          },
          {
            id: 'ot_film_promo',
            label: { zh: '免收场地费，换取片尾鸣谢与联名打卡角', en: 'Waive Fee for Credits & Viral Set' },
            riskHint: { zh: '【前期小额配合布置 · 显著拉升口碑、客流与回头客】', en: '[Small prep cost · Boosts reputation, demand & member pool]' },
            outcomeText: {
              zh: '预告片一出，“文艺废墟大堂”成了同城打卡地，无数年轻人专程来拍照住店！',
              en: 'Once the teaser dropped, your vintage lobby went viral and young travelers booked out the week!',
            },
            effect: { cash: -500, reputation: 0.2, memberPoolDelta: 12, demandMultiplier: { value: 1.22, durationDays: 4 }, tempClosedRooms: { rooms: 4, durationDays: 2 } },
          },
        ],
      },
    ],
  },

  // ============================================================================
  // 剧本 2：CBD 商务旗舰店
  // ============================================================================
  cbd_flagship: {
    id: 'cbd_flagship',
    name: { zh: 'CBD 商务旗舰店', en: 'CBD Business Flagship' },
    tagline: {
      zh: '45间高配商旅标杆，高房租压力下用工作日溢价与大客户应收账款滚雪球。',
      en: '45-room corporate powerhouse. Balance steep fixed costs with weekday rate premiums.',
    },
    difficultyStars: 3,
    unlockRequirement: {
      zh: '通关「老城翻新店」解锁',
      en: 'Clear Old Town Renovation to unlock',
    },
    totalRooms: 45,
    initialCash: 28000,
    initialFairPrice: 480,
    variableCostPerRoom: 65,
    dailyFixedCost: 7800,
    billDayAmount: 14000,
    otaCommissionRate: 0.20,
    initialReputation: 3.8,
    initialOtaScore: 4.0,
    initialMemberPool: 24,
    priceElasticity: 1.9,
    reputationSensitivity: 1.15,
    facilityDecayMultiplier: 0.9,
    demandCurve: {
      weekdayMultiplier: 1.18,
      weekendMultiplier: 0.72,
      rainMultiplier: 0.92,
      extremeWeatherMultiplier: 0.70,
      peakEventMultiplier: 1.65,
      weatherProbabilities: { sunny: 0.48, cloudy: 0.32, rain: 0.16, extreme: 0.04 },
    },
    exclusiveEvents: [
      {
        id: 'cbd_big_corp_ar',
        scenarioId: 'cbd_flagship',
        minDay: 5,
        title: { zh: '【大客户账期】跨国咨询团队包房挂账', en: '[Corporate AR] Consulting Team Requests Net Terms' },
        description: {
          zh: '一家知名跨国咨询公司突发区域培训，看中你的行政楼层，但要求先入住、七天后再走对公转账结算。',
          en: 'A global consultancy wants an entire executive floor for training, asking for net-7 corporate billing instead of upfront payment.',
        },
        choices: [
          {
            id: 'cbd_ar_accept',
            label: { zh: '签下企业挂账协议，预留行政楼层', en: 'Sign Corporate Credit & Reserve Floor' },
            riskHint: { zh: '【短期少卖散客且无即时现金 · 七天后回款大额应收账款并吸纳会员】', en: '[Fewer rooms now & delayed cash · Big receivable in 7 days + new members]' },
            outcomeText: {
              zh: '咨询顾问们穿着西装鱼贯而入，前台发票开得飞起，只等下周财务对公回款落地。',
              en: 'Consultants filled the executive wing. Invoices are filed—now watch for that wire transfer next week.',
            },
            effect: {
              tempClosedRooms: { rooms: 8, durationDays: 2 },
              accountsReceivable: { amount: 9500, dueInDays: 7 },
              memberPoolDelta: 10,
              reputation: 0.1,
            },
          },
          {
            id: 'cbd_ar_reject',
            label: { zh: '坚持现结原则，婉拒超长账期', en: 'Insist on Upfront Payment & Decline' },
            riskHint: { zh: '【保住即期房源与零坏账风险 · 错失大单但微幅稳住口碑】', en: '[Zero credit risk & keep rooms open · No corporate bonus]' },
            outcomeText: {
              zh: '现金为王的时代你不赌账期，把行政房留给当日现结差旅高管。',
              en: 'Cash is king—you kept every room available for spot corporate bookings.',
            },
            effect: { reputation: 0.04 },
          },
        ],
      },
      {
        id: 'cbd_power_surcharge',
        scenarioId: 'cbd_flagship',
        minDay: 10,
        title: { zh: '【商业物业】写字楼中央空调峰电调价', en: '[Tower Notice] Peak HVAC Electricity Surcharge' },
        description: {
          zh: 'CBD 物业发出通知：本商圈高峰写字楼能耗飙升，近期若不加装智能分时控温，日均物业电费将临时跳涨。',
          en: 'Building management warns of a sharp peak-power surcharge unless you install smart zone thermostats immediately.',
        },
        choices: [
          {
            id: 'cbd_smart_thermostat',
            label: { zh: '立刻花钱采购智能分时控温模块', en: 'Install Smart Zone Thermostats' },
            riskHint: { zh: '【投入一笔改造费 · 未来数天日固定能耗成本显著下降并修缮硬件】', en: '[Upfront hardware cost · Lowers daily fixed cost & improves facility]' },
            outcomeText: {
              zh: '无人房间自动进入节能待机，月底工程部拿着电表账单笑开了花。',
              en: 'Empty rooms auto-dim HVAC seamlessly, slashing your daily utility overhead.',
            },
            effect: { cash: -2400, facilityCondition: 8, tempFcDelta: { amount: -900, durationDays: 5 } },
          },
          {
            id: 'cbd_eat_surcharge',
            label: { zh: '暂不改造，硬扛物业峰电加价', en: 'Skip Upgrade & Absorb Surcharge' },
            riskHint: { zh: '【今日不动用现金 · 未来数天每日固定开销大幅上浮】', en: '[No upfront spend · Higher daily fixed cost for several days]' },
            outcomeText: {
              zh: '保住了手头流动资金，但空调计费表每天转得像印钞机的反面。',
              en: 'You kept cash on hand, while the power meter spun faster than a ceiling fan.',
            },
            effect: { tempFcDelta: { amount: 1100, durationDays: 4 } },
          },
        ],
      },
      {
        id: 'cbd_exec_poach',
        scenarioId: 'cbd_flagship',
        minDay: 16,
        title: { zh: '【商圈暗战】邻街五星级酒店抢夺商旅协议客', en: '[CBD Rivalry] Luxury Neighbor Targets Your VIPs' },
        description: {
          zh: '街对面老牌五星级突然降维打击，推出“商旅含早专车接送”套餐，你的高频企业差旅客源开始松动。',
          en: 'The five-star tower across the street launched a bundled breakfast-plus-chauffeur rate to steal your regulars.',
        },
        choices: [
          {
            id: 'cbd_upgrade_lounge',
            label: { zh: '推出快速退房发票+行政简餐反击', en: 'Launch Express Invoice & Lounge Perk' },
            riskHint: { zh: '【花钱升级差旅服务 · 抬升公允房价、口碑与高黏性会员】', en: '[Service spend · Raises fair price, reputation & loyal members]' },
            outcomeText: {
              zh: '五秒出电子专票配现磨拿铁，金融街出差客群全留了下来！',
              en: 'Five-second e-invoices plus espresso won back the entire consulting crowd!',
            },
            effect: { cash: -2800, pFairDelta: 25, reputation: 0.16, memberPoolDelta: 12 },
          },
          {
            id: 'cbd_hold_margin',
            label: { zh: '不打服务消耗战，咬牙硬挺客流波动', en: 'Hold Fire & Weather Demand Dip' },
            riskHint: { zh: '【零现金支出 · 短期整体客流下滑且部分商旅会员流失】', en: '[Preserve cash · Short-term demand drop & slight member churn]' },
            outcomeText: {
              zh: '账面没有额外失血，但周末和下周初的商务预订明显冷清了些。',
              en: 'No extra spending hit the ledger, though corporate bookings dipped for a few days.',
            },
            effect: { memberPoolDelta: -5, demandMultiplier: { value: 0.85, durationDays: 3 } },
          },
        ],
      },
    ],
  },

  // ============================================================================
  // 剧本 3：海滨度假村
  // ============================================================================
  coastal_resort: {
    id: 'coastal_resort',
    name: { zh: '海滨度假村', en: 'Coastal Resort' },
    tagline: {
      zh: '36间海景度假房，平日冷清靠团单和周末爆赚，还得提防台风和海风腐蚀！',
      en: '36 oceanfront rooms. Ride huge weekend peaks while bracing for typhoons and salty wear.',
    },
    difficultyStars: 3,
    unlockRequirement: {
      zh: '任意剧本达成 B 级及以上解锁',
      en: 'Reach Grade B+ in any scenario',
    },
    totalRooms: 36,
    initialCash: 22000,
    initialFairPrice: 420,
    variableCostPerRoom: 55,
    dailyFixedCost: 4800,
    billDayAmount: 9500,
    otaCommissionRate: 0.18,
    initialReputation: 3.7,
    initialOtaScore: 3.9,
    initialMemberPool: 18,
    priceElasticity: 2.2,
    reputationSensitivity: 1.25,
    facilityDecayMultiplier: 1.65,
    demandCurve: {
      weekdayMultiplier: 0.68,
      weekendMultiplier: 1.55,
      rainMultiplier: 0.65,
      extremeWeatherMultiplier: 0.35,
      peakEventMultiplier: 1.95,
      weatherProbabilities: { sunny: 0.38, cloudy: 0.24, rain: 0.24, extreme: 0.14 },
    },
    exclusiveEvents: [
      {
        id: 'cr_typhoon_wing',
        scenarioId: 'coastal_resort',
        minDay: 5,
        title: { zh: '【台风预警】正面海景翼楼遭大风倒灌', en: '[Typhoon Alert] Storm Surge Hits Ocean Wing' },
        description: {
          zh: '气象台拉响橙色台风警报！一线海景翼楼玻璃受风压极大，你可以选择干脆关停该翼楼省电保安全，或重金加固硬撑营业。',
          en: 'An orange typhoon warning hits the coast! Close the exposed ocean wing to save utilities & stay safe, or reinforce it at high cost.',
        },
        choices: [
          {
            id: 'cr_close_wing_save',
            label: { zh: '关停一线海景翼楼避险，精简值守降本', en: 'Shut Ocean Wing & Cut Standby Costs' },
            riskHint: { zh: '【短期少卖较多房间 · 明显降低这几天的日固定开销并保护口碑】', en: '[Fewer rooms for days · Lowers daily fixed cost & keeps guests safe]' },
            outcomeText: {
              zh: '把住客集中安置在背风侧客房并关停大半能耗，狂风暴雨夜里反倒省下了一笔水电。',
              en: 'Consolidating guests in the leeward wing kept everyone safe and trimmed utility bills during the storm.',
            },
            effect: {
              tempClosedRooms: { rooms: 12, durationDays: 2 },
              tempFcDelta: { amount: -1400, durationDays: 2 },
              reputation: 0.08,
            },
          },
          {
            id: 'cr_reinforce_wing',
            label: { zh: '紧急调集沙袋与防风贴膜硬扛开房', en: 'Sandbag & Reinforce Every Ocean Room' },
            riskHint: { zh: '【付出重金抢险且设施轻微受损 · 保留全部在售海景房】', en: '[Steep storm-prep spend & wear · Keeps full room inventory open]' },
            outcomeText: {
              zh: '工程队顶着十级海风钉木板贴防爆膜，房间一间没关，但钱包和外墙都掉了层皮。',
              en: 'You kept every room open through howling winds, though both cash and exterior paint took a beating.',
            },
            effect: { cash: -2900, facilityCondition: -8 },
          },
        ],
      },
      {
        id: 'cr_salt_corrosion',
        scenarioId: 'coastal_resort',
        minDay: 11,
        title: { zh: '【海风侵蚀】阳台铁艺与户外空调机位生锈', en: '[Sea Salt Wear] Corroded Balconies & AC Units' },
        description: {
          zh: '长年高盐海风让部分海景阳台的金属护栏和空调外机严重氧化，不及时做防锈翻新很快就会影响度假观感。',
          en: 'Salty sea spray has rusted outdoor balconies and AC brackets. Guests are starting to notice.',
        },
        choices: [
          {
            id: 'cr_rust_treat',
            label: { zh: '全店外立面刷防盐漆并检修外机', en: 'Full Anti-Salt Refurbishment' },
            riskHint: { zh: '【支出修缮资金 · 显著恢复设施新旧度并抬高海景房公允价】', en: '[Repair cost · Restores facility condition & boosts fair room rate]' },
            outcomeText: {
              zh: '蓝白地中海防锈漆重新刷亮，拍照出片率瞬间回到巅峰状态！',
              en: 'Fresh coastal-blue anti-rust paint made the resort look magazine-ready again!',
            },
            effect: { cash: -2400, facilityCondition: 22, pFairDelta: 20, reputation: 0.08 },
          },
          {
            id: 'cr_delay_rust',
            label: { zh: '先拿绿植遮一遮，过阵子再修', en: 'Hide Rust With Potted Palms for Now' },
            riskHint: { zh: '【零资金支出 · 设施老化加剧且平台评分与口碑双双下滑】', en: '[No spend · Accelerates facility decay & hurts score/reputation]' },
            outcomeText: {
              zh: '盆栽挡住了栏杆，却挡不住空调外机半夜“咯吱咯吱”的抗议声。',
              en: 'Palms hid the rust, not the rattling AC units keeping light sleepers awake.',
            },
            effect: { facilityCondition: -14, reputation: -0.2, otaScore: -0.2 },
          },
        ],
      },
      {
        id: 'cr_sunset_wedding',
        scenarioId: 'coastal_resort',
        minDay: 17,
        title: { zh: '【海岛爆单】新人包场海景草坪办日落婚礼', en: '[Island Romance] Sunset Lawn Wedding Buyout' },
        description: {
          zh: '一对准新人相中了度假村的落日露台，开出丰厚场地费想包场办海滨仪式并预留部分亲友房。',
          en: 'An engaged couple offers a juicy venue buyout for your sunset lawn plus a block of family suites.',
        },
        choices: [
          {
            id: 'cr_host_wedding',
            label: { zh: '签下草坪婚礼包场，配合预留亲友房', en: 'Host Sunset Wedding & Block Rooms' },
            riskHint: { zh: '【收获大额场地现金并暴增口碑与新会员 · 短期少卖部分散客房】', en: '[Big venue fee, reputation & member boost · Fewer spot rooms temporarily]' },
            outcomeText: {
              zh: '海风晚霞配香槟塔美炸全场，宾客退房时顺手扫码注册了一大片会员！',
              en: 'Golden-hour champagne photos went everywhere, and half the wedding guests joined your loyalty club!',
            },
            effect: {
              cash: 5200,
              reputation: 0.18,
              memberPoolDelta: 14,
              tempClosedRooms: { rooms: 8, durationDays: 2 },
            },
          },
          {
            id: 'cr_skip_wedding',
            label: { zh: '担心吵到普通度假客，婉拒婚礼包场', en: 'Decline to Protect Quiet Resort Vibe' },
            riskHint: { zh: '【保住全部客房与安静口碑 · 错失一次性包场高额进账】', en: '[Keeps all rooms & quiet charm · Misses big buyout check]' },
            outcomeText: {
              zh: '海岸线恢复宁静，冲着放空来的常客给了个赞，只是财务有点心疼那笔场地费。',
              en: 'The shore stayed tranquil for regular guests, though finance sighed at the missed check.',
            },
            effect: { reputation: 0.06 },
          },
        ],
      },
    ],
  },

  // ============================================================================
  // 剧本 4：网红设计师民宿
  // ============================================================================
  viral_boutique: {
    id: 'viral_boutique',
    name: { zh: '网红设计师民宿', en: 'Viral Designer Boutique' },
    tagline: {
      zh: '20间高溢价爆款美学房，高客单高利润，但极度吃口碑——一次差评就会引发滑铁卢。',
      en: '20 high-margin design suites. Huge rate potential, but extreme reputation swings make every review critical.',
    },
    difficultyStars: 4,
    unlockRequirement: {
      zh: '任意剧本达成 A 级及以上解锁',
      en: 'Reach Grade A+ in any scenario',
    },
    totalRooms: 20,
    initialCash: 16000,
    initialFairPrice: 520,
    variableCostPerRoom: 60,
    dailyFixedCost: 3600,
    billDayAmount: 7500,
    otaCommissionRate: 0.16,
    initialReputation: 4.1,
    initialOtaScore: 4.2,
    initialMemberPool: 22,
    priceElasticity: 2.8,
    reputationSensitivity: 1.8,
    facilityDecayMultiplier: 1.35,
    demandCurve: {
      weekdayMultiplier: 0.78,
      weekendMultiplier: 1.48,
      rainMultiplier: 0.72,
      extremeWeatherMultiplier: 0.45,
      peakEventMultiplier: 1.90,
      weatherProbabilities: { sunny: 0.44, cloudy: 0.28, rain: 0.20, extreme: 0.08 },
    },
    exclusiveEvents: [
      {
        id: 'vb_photo_drama',
        scenarioId: 'viral_boutique',
        minDay: 4,
        title: { zh: '【打卡风波】大堂旋梯拍照队伍堵住入住走廊', en: '[Influencer Jam] Spiral Staircase Photo Queue' },
        description: {
          zh: '几十位没住店的旅拍团队扛着反光板堵在网红旋转楼梯口拍个不停，真正高价入住的客人拖着箱子根本过不去！',
          en: 'Non-staying photo crews packed your iconic spiral staircase, blocking paying guests with luggage.',
        },
        choices: [
          {
            id: 'vb_guests_only_hour',
            label: { zh: '划定“仅住客专属时段”清场维护体验', en: 'Enforce Resident-Only Photo Hours' },
            riskHint: { zh: '【花小钱立牌引导 · 明显稳住高净值住客口碑与忠诚会员】', en: '[Small signage cost · Protects paying-guest reputation & members]' },
            outcomeText: {
              zh: '住客终于能从容独享旋转楼梯大片，评论区一片“比景区清净高级多了”！',
              en: 'Paying guests loved having the staircase to themselves and raved about the exclusivity.',
            },
            effect: { cash: -600, reputation: 0.18, memberPoolDelta: 8 },
          },
          {
            id: 'vb_sell_photo_pass',
            label: { zh: '收起旅拍门票外快，允许排队入场', en: 'Charge Entry Tickets to Photo Crews' },
            riskHint: { zh: '【立刻赚一笔门票外快 · 极高概率引发住客愤怒差评拉垮评分】', en: '[Quick ticket cash · Severe risk of guest backlash & rating drop]' },
            outcomeText: {
              zh: '门票钱是收进了抽屉，但高价住客在点评里骂你是“挂着民宿招牌的影楼摄影棚”。',
              en: 'Ticket cash came in, but paying guests slammed you online for running a noisy photo studio.',
            },
            effect: { cash: 2200, reputation: -0.35, otaScore: -0.35 },
          },
        ],
      },
      {
        id: 'vb_copycat_alley',
        scenarioId: 'viral_boutique',
        minDay: 9,
        title: { zh: '【同质化内卷】隔壁新开“像素级山寨风”民宿', en: '[Copycat Alert] Knockoff Aesthetic Loft Opens Next Door' },
        description: {
          zh: '一条街外突然冒出一家几乎照抄你配色的网红民宿，还故意定低一档价格抢社交平台流量。',
          en: 'A copycat boutique opened around the corner mimicking your signature palette at lower rates.',
        },
        choices: [
          {
            id: 'vb_refresh_theme',
            label: { zh: '重金联动本地香氛与版画师换季布展', en: 'Launch Seasonal Art & Scent Collab' },
            riskHint: { zh: '【支出一笔策展费用 · 显著推高公允房价、硬件质感与自然需求】', en: '[Curating cost · Lifts fair price, facility aura & demand]' },
            outcomeText: {
              zh: '原创限定香氛和艺术快闪直接甩开山寨货两条街，老粉纷纷回来二刷！',
              en: 'Original art installations and signature scents left the copycat looking cheap.',
            },
            effect: {
              cash: -2400,
              pFairDelta: 35,
              facilityCondition: 12,
              demandMultiplier: { value: 1.2, durationDays: 4 },
            },
          },
          {
            id: 'vb_ignore_copycat',
            label: { zh: '懒得理会山寨，靠既有存量死扛', en: 'Ignore Knockoff & Hold Budget' },
            riskHint: { zh: '【无现金支出 · 短期客流分流且部分公允溢价承压】', en: '[Zero spend · Short-term traffic split & mild rate pressure]' },
            outcomeText: {
              zh: '虽然保住了资金，但刷到“平替版同款民宿”的帖子还是偷走了不少点击率。',
              en: 'Cash stayed untouched, though budget travelers got lured away by "dupe" posts.',
            },
            effect: { pFairDelta: -15, demandMultiplier: { value: 0.85, durationDays: 3 } },
          },
        ],
      },
      {
        id: 'vb_magazine_cover',
        scenarioId: 'viral_boutique',
        minDay: 15,
        title: { zh: '【出圈邀约】头部生活方式杂志邀请拍摄封面', en: '[Media Spotlight] Lifestyle Magazine Cover Shoot' },
        description: {
          zh: '全国一线家居设计杂志想借你两间最核心的顶层设计师套房拍秋季封面特辑，配合两天几乎零宣传费即可登刊。',
          en: 'A top design magazine wants two flagship lofts for a 2-day cover shoot—huge prestige if you can spare the rooms.',
        },
        choices: [
          {
            id: 'vb_accept_cover',
            label: { zh: '封停顶层套房配合摄制组打造大刊封面', en: 'Block Suites for Magazine Cover Shoot' },
            riskHint: { zh: '【短期锁住少数黄金房量 · 换取海量私域粉丝、口碑与高需求暴涨】', en: '[Blocks suites short-term · Massive member, rating & demand surge]' },
            outcomeText: {
              zh: '杂志上线当天官网预约通道直接挤爆，单价再涨一截照样满房！',
              en: 'When the issue dropped, direct bookings flooded in even after you raised rates!',
            },
            effect: {
              tempClosedRooms: { rooms: 4, durationDays: 2 },
              reputation: 0.22,
              pFairDelta: 30,
              memberPoolDelta: 20,
              demandMultiplier: { value: 1.32, durationDays: 5 },
            },
          },
          {
            id: 'vb_decline_cover',
            label: { zh: '旺季惜房如金，婉拒无偿借拍', en: 'Decline to Keep All Rooms Selling' },
            riskHint: { zh: '【确保今日满房营收 · 小幅收获小圈层直订新客】', en: '[Keeps all rooms selling · Modest direct-booking bump]' },
            outcomeText: {
              zh: '把房间踏实卖给了付现的客人，摄影师走前也顺手留了几张精品照片。',
              en: 'You kept every room earning cash while the scouts left a few glowing notes behind.',
            },
            effect: { memberPoolDelta: 4 },
          },
        ],
      },
    ],
  },
};

export const SCENARIO_LIST: ScenarioConfig[] = Object.values(SCENARIOS);
