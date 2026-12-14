import { getDifficultyConfig, DAY10_INSPECTION_FINE, DAY15_RENT_AMOUNT, MARKET_CONDITIONS, MAX_DAYS } from './constants';
import type { ResolvedDayEffects } from './economy';
import { EMPTY_RESOLVED_EFFECTS } from './economy';
import { nextFloat } from './rng';
import type {
  ActiveBuff,
  DailyDecision,
  EventChoice,
  EventEffectSpec,
  EventResolution,
  GameEvent,
  GameState,
  MarketConditionId,
} from './types';

function createMilestoneEvents(state: GameState): GameEvent | null {
  const schedule = state.schedule[state.day - 1];
  if (!schedule?.milestoneId) return null;

  if (schedule.milestoneId === 'day10_inspection') {
    const passed = (state.ownedUpgrades.length >= 1 || (state.renovationLevel ?? 0) >= 1 || (state.restaurantLevel ?? 0) >= 1) && state.rating >= 3.2;
    if (passed) {
      return {
        id: 'milestone_day10_pass',
        title: '【第10日 · 消防与布草合规检查过关】',
        category: 'milestone',
        milestoneId: 'day10_inspection',
        story:
          '消防与文旅联合检查组突击抽检客房烟感、布草间及疏散通道。幸亏你提前改造了设施且保持了体面口碑，检查组频频点头！',
        choices: [
          {
            id: 'badge',
            label: 'A. 申领“街道精品示范店”认证牌',
            tag: '口碑长虹',
            previewSummary: '口碑 +0.15★ · 回头客 +1.5 人',
            outcomeText: '金字招牌挂进大堂，周边写字楼行政秘书主动联系办企业卡。',
            effects: {
              ratingDelta: 0.15,
              memberPoolDelta: 1.5,
            },
          },
          {
            id: 'subsidy',
            label: 'B. 对接街道商务接待推荐名录',
            tag: '现金补贴',
            previewSummary: '现金 +¥800 · 口碑 +0.05★',
            outcomeText: '街道办当场拨付一笔小微文旅品质激励金，雪中送炭！',
            effects: {
              cashDelta: 800,
              ratingDelta: 0.05,
            },
          },
        ],
      };
    }

    return {
      id: 'milestone_day10_fail',
      title: '【第10日 · 消防与卫生合规大检查告急】',
      category: 'milestone',
      milestoneId: 'day10_inspection',
      story:
        '联合检查组发现门店未做任何硬件升级且口碑偏低，布草间堆放杂物并开出限期整改通知书！',
      choices: [
        {
          id: 'pay_fine',
          label: 'A. 认罚并连夜外包达标整改',
          tag: '破财消灾',
          previewSummary: `现金 -¥${DAY10_INSPECTION_FINE.toLocaleString()} · 守住口碑`,
          outcomeText: '交完罚款并连夜清理消防通道，好在未影响住客正常休息。',
          effects: {
            cashDelta: -DAY10_INSPECTION_FINE,
          },
        },
        {
          id: 'delay',
          label: 'B. 拖延复检只做表面整修',
          tag: '伤及口碑',
          previewSummary: '现金 -¥1,500 · 口碑 -0.25★',
          outcomeText: '虽然少掏了一半钱，但施工异味与乱象被住客拍上点评区。',
          effects: {
            cashDelta: -1500,
            ratingDelta: -0.25,
          },
        },
        {
          id: 'ad_rescue',
          label: 'C. 紧急聘请资深工程顾问无损过检',
          tag: '激励视频',
          previewSummary: '看广告免罚 · 现金 ¥0 · 口碑 +0.05★',
          requiresAd: true,
          adPlacement: 'event_rescue',
          outcomeText: '顾问团队两小时内重置动线与备品台账，复核顺利签字过关！',
          effects: {
            ratingDelta: 0.05,
          },
        },
      ],
    };
  }

  if (schedule.milestoneId === 'day15_rent') {
    return {
      id: 'milestone_day15_rent',
      title: '【第15日 · 半月物业租金与分期结算】',
      category: 'milestone',
      milestoneId: 'day15_rent',
      story:
        '半月大限已至！物业经理准点站在前台收银台前核对账单：本月上半月房租及空调设备分期合计 ¥8,000，今日夜审必须入账。',
      choices: [
        {
          id: 'pay_full',
          label: 'A. 账期不欠，全额结清 ¥8,000',
          tag: '履约减负',
          previewSummary: `现金 -¥${DAY15_RENT_AMOUNT.toLocaleString()} · 明日起3天房租与工资 -¥350/天`,
          outcomeText: '房东见你爽快履约，主动免去了下半月公共区域公摊加收费用。',
          effects: {
            cashDelta: -DAY15_RENT_AMOUNT,
            nextDayBuff: {
              id: 'landlord_goodwill',
              label: '房东减免公摊',
              description: '按时结清半月房租赢得信任，房租与工资降低',
              remainingDays: 3,
              fcDelta: -350,
            },
          },
        },
        {
          id: 'pay_partial',
          label: 'B. 现金紧绷，恳求先付 ¥5,200 展期',
          tag: '物业刁难',
          previewSummary: '现金 -¥5,200 · 未来3天单房成本 +¥8 · 口碑 -0.15★',
          outcomeText: '物业勉强同意分期，但立刻掐了货梯使用权，保洁与送货成本飙升。',
          effects: {
            cashDelta: -5200,
            ratingDelta: -0.15,
            nextDayBuff: {
              id: 'elevator_blocked',
              label: '物业停用货梯',
              description: '展期付租引发物业消极配合，人工搬运推高单房成本',
              remainingDays: 3,
              vcDelta: 8,
            },
          },
        },
      ],
    };
  }

  if (schedule.milestoneId === 'day25_festival') {
    return {
      id: 'milestone_day25_festival',
      title: '【第25日 · 城市音乐节超级黄金周开幕】',
      category: 'milestone',
      milestoneId: 'day25_festival',
      story:
        '连续四天的“城市音乐节”今夜揭幕！未来三天将有会展与顶流演唱会轮番轰炸，你的回头客和房间配额终于迎来检验成果的时刻。',
      choices: [
        {
          id: 'concierge_pack',
          label: 'A. 开通乐迷接驳专车与延迟退房包',
          tag: '放大溢价',
          previewSummary: '现金 -¥1,200 · 未来3天全店订房需求 +20% · 参考价临时 +¥35',
          outcomeText: '“演出散场专车接回酒店”在乐迷群刷屏，高品质高价房瞬间抢手！',
          effects: {
            cashDelta: -1200,
            grantBuff: {
              id: 'festival_shuttle',
              label: '音乐节乐迷专线',
              description: '接驳车服务加持，黄金周需求与参考房价双双提升',
              remainingDays: 3,
              demandMultMod: 0.2,
              fairPriceMod: 35,
            },
          },
        },
        {
          id: 'steady_hold',
          label: 'B. 保留现金，靠口碑与控房稳吃红利',
          tag: '稳健经营',
          previewSummary: '现金 ¥0 · 明日回头客需求 +20%',
          outcomeText: '不额外烧钱，把黄金周的宝贵房源稳稳留给高毛利直订客。',
          effects: {
            nextDayBuff: {
              id: 'festival_member_loyalty',
              label: '熟客黄金周回流',
              description: '老客户优先回流抢订黄金周房间',
              remainingDays: 2,
              memberDemandMultMod: 0.2,
            },
          },
        },
      ],
    };
  }

  return null;
}

export const DAILY_EVENTS: GameEvent[] = [
  // 1. 旺季超售危机 (User Spec #1)
  {
    id: 'oversell_crisis',
    title: '【旺季超售危机】',
    category: 'crisis',
    story:
      '订房平台系统同步延迟，今晚满房状态下竟又多卖了 3 间房！拖着行李箱的客人已经在大堂前台拍桌子要说法。',
    isEligible: (s) => {
      const cond = s.schedule[s.day - 1]?.conditionId;
      return cond === 'weekend' || cond === 'expo' || cond === 'concert' || s.day >= 4;
    },
    choices: [
      {
        id: 'comp_five_star',
        label: 'A. 豪气赔付升级隔壁五星酒店',
        tag: '花钱买碑',
        previewSummary: '现金 -¥1,800 · 口碑 +0.20★',
        outcomeText: '免费替客人安排隔壁五星套房并报销打车费，客人反手在平台发长文夸你格局大！',
        effects: { cashDelta: -1800, ratingDelta: 0.2 },
      },
      {
        id: 'hard_refund',
        label: 'B. 硬刚退款仅退原价房费',
        tag: '口碑暴跌',
        previewSummary: '现金 ¥0 · 口碑 -0.50★ · 明日 平台客流减半',
        outcomeText: '客人怒气冲冲离开并在社交平台直播挂店，平台算法随即对你降权处理。',
        effects: {
          ratingDelta: -0.5,
          nextDayBuff: {
            id: 'ota_throttle',
            label: '平台客流降权',
            description: '因强行退单投诉遭平台限流，明日 平台客流减半',
            remainingDays: 1,
            otaTrafficMult: 0.5,
          },
        },
      },
      {
        id: 'secret_room_ad',
        label: 'C. 启用总经理“神秘隐藏预留房”',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 口碑 +0.10★',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '总经理果断腾出备用样板套房并亲送欢迎果盘，超售危机化险为夷！',
        effects: { ratingDelta: 0.1 },
      },
    ],
  },

  // 2. 百万粉丝网红探店 (User Spec #2)
  {
    id: 'influencer_visit',
    title: '【百万粉丝网红探店】',
    category: 'opportunity',
    story:
      '一位自称“酒店测评天花板”的博主在前台摘下墨镜暗示：只要今晚免单升级套房，明天就给你发一条爆款推荐视频。',
    choices: [
      {
        id: 'accept_collab',
        label: 'A. 答应合作免除 1 间房费',
        tag: '赌爆款流',
        previewSummary: '今晚少售 1 间 · 70% 未来3天需求 +25% / 30% 遇到买粉假网红',
        outcomeText: '你安排了最好的采光房并送上欢迎卡，坐等明天笔记发酵。',
        effects: {
          freeRoomCountToday: 1,
          grantBuff: {
            id: 'influencer_boom',
            label: '爆款探店发酵中',
            description: '网红实拍笔记登上本地热门，未来3天全店订房需求 +25%',
            remainingDays: 3,
            demandMultMod: 0.25,
          },
          probabilityBranch: {
            chance: 0.3,
            safeText: '次日视频播放破十万！点赞收藏飙升，你的精品大堂成了打卡新地标！',
            triggeredText: '翻车了！一查后台对方全靠刷量买粉，白送一晚套房还嫌WiFi不够快，反手给了差评……',
            triggeredEffects: {
              ratingDelta: -0.1,
              grantBuff: undefined,
            },
          },
        },
      },
      {
        id: 'polite_refuse',
        label: 'B. 礼貌拒绝，坚持原价入住',
        tag: '守住原则',
        previewSummary: '现金 ¥0 · 40% 遭阴阳怪气差评 (-0.20★)',
        outcomeText: '你笑着表示小本经营不搞特殊化，对方微微皱眉刷卡上楼。',
        effects: {
          probabilityBranch: {
            chance: 0.4,
            safeText: '对方自知理亏按规矩住了一晚，还夸床品确实舒服，平安过关。',
            triggeredText: '小气博主次日发了一条“某网红风酒店服务生硬、性价比极低”的避雷帖，口碑 -0.20★。',
            triggeredEffects: {
              ratingDelta: -0.2,
            },
          },
        },
      },
    ],
  },

  // 3. 订房平台恶意差评敲诈 (User Spec #3)
  {
    id: 'ota_extortion',
    title: '【订房平台恶意差评敲诈】',
    category: 'crisis',
    story:
      '退房客人发来一张高糊局部照片，称床单上有根头发，暗示“全额退款就不在平台挂一星长评”。',
    choices: [
      {
        id: 'full_refund',
        label: 'A. 花钱消灾，全额退还房费',
        tag: '息事宁人',
        previewSummary: '退还 1 间今日房费 · 守住评分',
        outcomeText: '忍气吞声退回房费，对方收到钱秒撤草稿，虽保住评分但心里很憋屈。',
        effects: { cashDeltaAdrMultiplier: -1 },
      },
      {
        id: 'fight_with_cctv',
        label: 'B. 调监控硬刚，拒绝退款并申诉',
        tag: '护短提气',
        previewSummary: '现金 ¥0 · 口碑 -0.30★ · 未来3天单房成本 -¥5',
        outcomeText: '平台一星差评仍挂了一周，但保洁阿姨见你力挺员工感动不已，主动帮店里省耗材！',
        effects: {
          ratingDelta: -0.3,
          nextDayBuff: {
            id: 'staff_morale',
            label: '团队士气大振',
            description: '管理层力挺一线员工，未来3天单房耗材成本降低 ¥5',
            remainingDays: 3,
            vcDelta: -5,
          },
        },
      },
      {
        id: 'pr_removal_ad',
        label: 'C. 呼叫金牌公关收集铁证删评',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 口碑无损',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '公关团队比对布草紫外线验收记录与退房时间线，平台核实敲诈后直接屏蔽差评！',
        effects: {},
      },
    ],
  },

  // 4. 顶流演唱会临时加场 (User Spec #4)
  {
    id: 'concert_encore',
    title: '【顶流演唱会临时加场】',
    category: 'opportunity',
    story:
      '隔壁体育馆刚刚官宣明晚临时加开返场演唱会，全城房价瞬间暴涨！但店里保洁阿姨听说又要连轴转，趁机要求翻倍加班费。',
    isEligible: (s) => {
      const next = s.schedule[s.day]; // day is 1-indexed so schedule[day] is tomorrow
      return !!next && next.conditionId !== 'concert' && s.day < MAX_DAYS;
    },
    choices: [
      {
        id: 'pay_overtime',
        label: 'A. 给钱干活！爽快批复加班费',
        tag: '备战暴赚',
        previewSummary: '明日房租与工资 +¥1,000 · 明日升级为「顶流演唱会」',
        outcomeText: '重赏之下必有勇夫，保洁团队连夜囤足备品，明晚 30 间房全军出击！',
        effects: {
          setNextDayCondition: 'concert',
          nextDayBuff: {
            id: 'housekeeping_overtime',
            label: '双倍加班保洁',
            description: '明日全员冲刺演唱会满房，额外支付加班人工费 ¥1,000',
            remainingDays: 1,
            fcDelta: 1000,
          },
        },
      },
      {
        id: 'squeeze_staff',
        label: 'B. 画饼拒绝，强行压缩排班',
        tag: '产能折损',
        previewSummary: '明日变为「顶流演唱会」· 明日可售房 -8 间 · 口碑 -0.30★',
        outcomeText: '明天虽然歌迷挤破门槛，但8间脏房硬生生到半夜都没打扫出来，退房客人骂声一片。',
        effects: {
          ratingDelta: -0.3,
          setNextDayCondition: 'concert',
          nextDayBuff: {
            id: 'uncleaned_rooms',
            label: '客房清扫积压',
            description: '人手不足导致 8 间房无法及时翻台出售',
            remainingDays: 1,
            unavailableRooms: 8,
          },
        },
      },
    ],
  },

  // 5. 隔壁快捷酒店掀价格战 (User Spec #5)
  {
    id: 'competitor_price_war',
    title: '【隔壁快捷酒店掀价格战】',
    category: 'competitor',
    story:
      '马路对面的连锁快捷酒店突然挂出“全场 6 折住店送豆浆油条”大字横幅，你的线上转化率正在被疯狂分流。',
    choices: [
      {
        id: 'follow_cut',
        label: 'A. 咬牙跟进，未来2天被迫打 75 折',
        tag: '血拼流量',
        previewSummary: '未来2天挂牌上限锁定市场价 75% · 保住短期入住率',
        outcomeText: '你也挂出限时特惠横幅硬抢客源，虽然屋里住满了，但算完账发现毛利薄如纸。',
        effects: {
          nextDayBuff: {
            id: 'price_war_cap',
            label: '价格战限价',
            description: '被迫跟进同行降价，今日挂牌价上限锁定在参考房价的 75%',
            remainingDays: 2,
            lockedAdrDiscount: 0.25,
          },
        },
      },
      {
        id: 'differentiate',
        label: 'B. 差异化死守，采购伴手礼拉高格调',
        tag: '品牌突围',
        previewSummary: '现金 -¥1,200 · 参考房价永久 +¥20 · 口碑 +0.20★',
        outcomeText: '你给每间房配上定制挂耳咖啡与晚安香薰，“精品美学调性”反而吸引了厌倦廉价团的高净值客！',
        effects: {
          cashDelta: -1200,
          fairPricePermanentDelta: 20,
          ratingDelta: 0.2,
        },
      },
    ],
  },

  // 6
  {
    id: 'pipe_burst',
    title: '【三楼暖气管道凌晨渗水】',
    category: 'crisis',
    story: '凌晨两点，工程部微信狂震：三楼走廊吊顶滴水，若不处理水压就会波及整层配电箱。',
    choices: [
      {
        id: 'emergency_plumber',
        label: 'A. 重金请急修队连夜堵漏',
        tag: '保住产能',
        previewSummary: '现金 -¥1,100 · 今日仅停售 1 间房',
        outcomeText: '老师傅三小时抢通管道，除了渗水那间套房晾干之外，其余房间照常营业。',
        effects: { cashDelta: -1100, unavailableRoomsToday: 1 },
      },
      {
        id: 'shut_floor',
        label: 'B. 先关总阀，天亮等物业慢修',
        tag: '省钱亏房',
        previewSummary: '现金 ¥0 · 今日停售 5 间 · 口碑 -0.15★',
        outcomeText: '三楼半层被迫停水停售，早起洗漱水压不稳引来数条吐槽。',
        effects: { unavailableRoomsToday: 5, ratingDelta: -0.15 },
      },
      {
        id: 'warranty_ad',
        label: 'C. 调出工程质保合同免人工加急修',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 今日仅停售 1 间',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '翻出原施工方质保条款，施工队半小时到场免费抢修完毕！',
        effects: { unavailableRoomsToday: 1 },
      },
    ],
  },

  // 7
  {
    id: 'ota_commission_hike',
    title: '【订房平台经理推销“金牌流量包”】',
    category: 'competitor',
    story: '某程区域经理上门拜访，笑眯眯表示只要把佣金从 18% 调到 20%，就把你插进首页热搜前三名。',
    choices: [
      {
        id: 'buy_traffic',
        label: 'A. 接受加点换首页流量',
        tag: '买量冲单',
        previewSummary: '未来3天 平台抽成 +2% · 平台客流 +25%',
        outcomeText: '签完电子协议后台订单声立刻响个不停，只是看着抽成账单有点肉疼。',
        effects: {
          grantBuff: {
            id: 'ota_gold_pack',
            label: '平台推荐流量包',
            description: '首页热搜加权带来更多曝光，但 平台抽成率升至 20%',
            remainingDays: 3,
            otaCommissionDelta: 0.02,
            otaTrafficMult: 1.25,
          },
        },
      },
      {
        id: 'focus_private',
        label: 'B. 婉拒加佣，转攻前台扫码直订',
        tag: '去平台化',
        previewSummary: '未来2天 平台客流 -15% · 回头客转化率 +12%',
        outcomeText: '果断省下平台税！你要求前台把每一位离店客人都拉进直订会员群。',
        effects: {
          grantBuff: {
            id: 'ota_boycott_push',
            label: '去平台化直订冲刺',
            description: '遭平台轻微冷处理，但前台扫码把客人留成回头客效率大增',
            remainingDays: 2,
            otaTrafficMult: 0.85,
            conversionRateBonus: 0.12,
          },
        },
      },
    ],
  },

  // 8
  {
    id: 'ota_99_bug',
    title: '【新前台手抖把房挂成了 ¥99】',
    category: 'crisis',
    story: '夜班实习生误操作漏打一个零，半小时内被羊毛党抢走了 8 间“¥99 精选大床房”，正在打电话要求锁房！',
    choices: [
      {
        id: 'honor_bug',
        label: 'A. 咬牙认栽履约，顺便圈粉拉新',
        tag: '赔钱赚吆喝',
        previewSummary: '现金 -¥1,350 · 口碑 +0.25★ · 回头客 +1.5 人',
        outcomeText: '虽然血亏了一千多房费，但羊毛党们惊呼“良心精品店”，顺手帮你发了朋友圈！',
        effects: { cashDelta: -1350, ratingDelta: 0.25, memberPoolDelta: 1.5 },
      },
      {
        id: 'cancel_bug',
        label: 'B. 强制退单并每人赔 ¥60 补偿金',
        tag: '止损折中',
        previewSummary: '现金 -¥480 · 口碑 -0.25★',
        outcomeText: '保住了房源没亏到底，但部分羊毛党在社区刷屏骂“玩不起”。',
        effects: { cashDelta: -480, ratingDelta: -0.25 },
      },
      {
        id: 'bug_rollback_ad',
        label: 'C. 申诉后台错价熔断机制免责回滚',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 平台免责退单',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '提交操作日志触发平台异常价格保护，订单由平台赔付优惠券和平息！',
        effects: {},
      },
    ],
  },

  // 9
  {
    id: 'wedding_morning_chaos',
    title: '【接亲婚房走廊堵门敲锣】',
    category: 'crisis',
    story: '一位新郎官包了套房迎亲，二十多位亲友大清早在走廊撒花炮放音乐，隔壁几间商旅客人正疯狂按前台电话投诉！',
    choices: [
      {
        id: 'host_tea_corner',
        label: 'A. 迅速请去一楼阳光茶歇区并送喜糖',
        tag: '圆滑调度',
        previewSummary: '现金 -¥450 · 口碑 +0.18★ · 回头客 +1 人',
        outcomeText: '既给了新人面子又安抚了商旅客，新娘妈妈当场存了你微信说以后亲戚来都住这。',
        effects: { cashDelta: -450, ratingDelta: 0.18, memberPoolDelta: 1.0 },
      },
      {
        id: 'enforce_quiet',
        label: 'B. 严正要求全员静音禁止逗留走廊',
        tag: '照章办事',
        previewSummary: '现金 ¥0 · 无隔音改造则口碑 -0.15★（有隔音则无损）',
        outcomeText: '虽然及时控制了局面，但喜庆气氛被瞬间泼冷，伴郎团走时脸色不太好看。',
        effects: { ratingDelta: -0.15 },
      },
    ],
  },

  // 10
  {
    id: 'street_construction',
    title: '【市政连夜重铺门前沥青路面】',
    category: 'crisis',
    story: '晚上十点半，窗外突然开来三台压路机和风炮机！施工队拿着夜间施工许可证说至少要干到凌晨两点。',
    choices: [
      {
        id: 'earplugs_milk',
        label: 'A. 紧急外卖采购降噪耳塞+热晚安奶',
        tag: '服务补救',
        previewSummary: '现金 -¥550 · 有隔音改造反获 +0.10★（无隔音 -0.05★）',
        outcomeText: '管家逐房敲门致歉送热牛奶，住客大赞细节拉满！',
        effects: { cashDelta: -550, ratingDelta: -0.05 },
      },
      {
        id: 'ignore_noise',
        label: 'B. 事不关己，反正市政有批文',
        tag: '听天由命',
        previewSummary: '现金 ¥0 · 无隔音改造口碑 -0.25★（有隔音仅 -0.02★）',
        outcomeText: '整晚嗡嗡作响，早上退房区黑眼圈客人排成一排写差评。',
        effects: { ratingDelta: -0.25 },
      },
    ],
  },

  // 11
  {
    id: 'corporate_retainer',
    title: '【隔壁独角兽企业谈员工差旅月结】',
    category: 'opportunity',
    story: '旁边产业园的 HR 总监来喝咖啡，看好你的公馆调性，愿意把外地来访面试官和工程师优先放进你家。',
    choices: [
      {
        id: 'custom_welcome',
        label: 'A. 投入定制企业欢迎卡与专票绿色通道',
        tag: '长期留客',
        previewSummary: '现金 -¥1,000 · 参考房价永久 +¥15 · 回头客 +2.5 人',
        outcomeText: '签下年度协议框架！高净值商务常客源源不断沉淀进你的零佣金池子。',
        effects: {
          cashDelta: -1000,
          fairPricePermanentDelta: 15,
          memberPoolDelta: 2.5,
        },
      },
      {
        id: 'standard_desk',
        label: 'B. 不想折腾定制服务，维持散客招待',
        tag: '零投入',
        previewSummary: '现金 ¥0 · 回头客 +0.5 人 · 口碑 +0.05★',
        outcomeText: '只做了口头欢迎，对方礼貌留下了名片但下单意愿一般。',
        effects: { memberPoolDelta: 0.5, ratingDelta: 0.05 },
      },
    ],
  },

  // 12
  {
    id: 'airline_cancellation',
    title: '【大雾锁港，机场滞留上千名商旅客】',
    category: 'opportunity',
    story: '傍晚起大雾锁城，飞往北京和成都的晚班全数延误取消，周边航站楼旅客正在焦急抢房！',
    choices: [
      {
        id: 'shuttle_grab',
        label: 'A. 雇一辆 9 座商务车直奔航站楼接人',
        tag: '抢增量客',
        previewSummary: '现金 -¥850 · 今日全店订房需求 +30% · 回头客 +1 人',
        outcomeText: '挂着“栖梧公馆·暖心接驳”的牌子在到达口截胡了一整车优质商旅！',
        effects: { cashDelta: -850, demandMultToday: 1.3, memberPoolDelta: 1.0 },
      },
      {
        id: 'wait_online',
        label: 'B. 坐等线上平台自然外溢流量',
        tag: '保守收割',
        previewSummary: '现金 ¥0 · 今日全店订房需求 +12%',
        outcomeText: '不用花车费，也分到了几单半夜临时下的高价应急单。',
        effects: { demandMultToday: 1.12 },
      },
    ],
  },

  // 13
  {
    id: 'linen_vendor_hike',
    title: '【洗涤厂因环保涨价临时毁约】',
    category: 'crisis',
    story: '合作三年的洗涤厂老板发来加价通知：“药水涨了，每套床单四件套洗护费涨 8 块，爱洗不洗。”',
    choices: [
      {
        id: 'switch_vendor',
        label: 'A. 预付 ¥1,600 锁定备用大厂季度协议',
        tag: '买断降本',
        previewSummary: '现金 -¥1,600 · 未来5天单房耗材成本 -¥4/间',
        outcomeText: '趁机换掉不靠谱的供应商，新洗涤厂不仅更便宜，床单折痕还更平整！',
        effects: {
          cashDelta: -1600,
          grantBuff: {
            id: 'new_linen_contract',
            label: '大厂集采洗涤协议',
            description: '季度锁定优惠价，未来5天单房耗材成本减少 ¥4',
            remainingDays: 5,
            vcDelta: -4,
          },
        },
      },
      {
        id: 'swallow_hike',
        label: 'B. 现金紧张，先忍气接受临时涨价',
        tag: '成本上浮',
        previewSummary: '现金 ¥0 · 未来4天单房耗材成本 +¥8/间',
        outcomeText: '短期不花大钱，但接下来四天每卖一间房毛利都缩水了一块。',
        effects: {
          grantBuff: {
            id: 'linen_surcharge',
            label: '布草洗涤涨价',
            description: '供应链临时加价，未来4天单房耗材成本 +¥8',
            remainingDays: 4,
            vcDelta: 8,
          },
        },
      },
    ],
  },

  // 14
  {
    id: 'housekeeping_burnout',
    title: '【连续满房后保洁阿姨集体喊累】',
    category: 'crisis',
    story: '领班王姐拿着几份请假条来办公室：连续高周转让大家腰酸背痛，今天排班人手严重捉襟见肘。',
    choices: [
      {
        id: 'spa_bonus',
        label: 'A. 发当日暖心津贴+点外卖大餐慰问',
        tag: '稳军心',
        previewSummary: '今日房租与工资 +¥750 · 口碑 +0.12★',
        outcomeText: '一顿烧腊配鸡汤加上红包立刻满血复活，今天客房角落擦得一尘不染！',
        effects: { extraFcToday: 750, ratingDelta: 0.12 },
      },
      {
        id: 'cut_corners',
        label: 'B. 前台兼职顶班，先锁掉 3 间最难打扫的房',
        tag: '勉强应付',
        previewSummary: '现金 ¥0 · 今日停售 3 间 · 口碑 -0.12★',
        outcomeText: '虽然省了津贴，但兼职铺床效率不高，客人在大堂等房抱怨了几句。',
        effects: { unavailableRoomsToday: 3, ratingDelta: -0.12 },
      },
    ],
  },

  // 15
  {
    id: 'mystery_inspector',
    title: '【城市设计生活志编辑低调入住】',
    category: 'opportunity',
    story: '前台小妹悄悄告诉你：刚办完入住的 806 客人似乎是知名城市生活杂志的匿名选宿编辑！',
    choices: [
      {
        id: 'citywalk_map',
        label: 'A. 紧急定制手绘周边街区漫步指南',
        tag: '冲榜单',
        previewSummary: '现金 -¥400 · 75% 获专题推荐(口碑 +0.25★ & 参考价 +¥20)',
        outcomeText: '你将本街区老茶馆和独立书店手绘成小卡片放进夜床礼中。',
        effects: {
          cashDelta: -400,
          fairPricePermanentDelta: 20,
          ratingDelta: 0.25,
          probabilityBranch: {
            chance: 0.25,
            safeText: '杂志专栏点名夸赞“栖梧公馆把老洋房街区温度装进了房间”，基准溢价能力大涨！',
            triggeredText: '客人确实是设计编辑，但本月版面已满只给了一个礼貌五星好评，未能上专栏。',
            triggeredEffects: {
              fairPricePermanentDelta: 0,
              ratingDelta: 0.08,
            },
          },
        },
      },
      {
        id: 'keep_normal',
        label: 'B. 平常心对待，把基本功做好就行',
        tag: '佛系稳健',
        previewSummary: '现金 ¥0 · 口碑 +0.05★',
        outcomeText: '不刻意讨好反倒显得松弛自然，退房时对方留下了一句“床品很有质感”。',
        effects: { ratingDelta: 0.05 },
      },
    ],
  },

  // 16
  {
    id: 'gov_consumption_voucher',
    title: '【区文旅局开放“城市微度假”补贴券】',
    category: 'opportunity',
    story: '本地文旅消费券今早十点开抢！报名商户需要联合让利一小部分推广物料费，即可进入官方推荐名单。',
    choices: [
      {
        id: 'join_voucher',
        label: 'A. 报名成为官方核销门店并印制立牌',
        tag: '政策红利',
        previewSummary: '现金 -¥700 · 未来2天需求 +22% · 回头客 +1.5 人',
        outcomeText: '核销效率极高，政府倒贴了大部分差价，大批本地年轻人拎包来过周末！',
        effects: {
          cashDelta: -700,
          memberPoolDelta: 1.5,
          grantBuff: {
            id: 'gov_voucher_boost',
            label: '文旅消费券引流',
            description: '官方消费券核销窗口期，未来2天全店订房需求 +22%',
            remainingDays: 2,
            demandMultMod: 0.22,
          },
        },
      },
      {
        id: 'skip_paperwork',
        label: 'B. 嫌核销对账繁琐，放弃申报',
        tag: '错失风口',
        previewSummary: '现金 ¥0 · 今日需求略减 6%',
        outcomeText: '隔壁几家拿到补贴券的酒店纷纷满房，你只能默默守着原价散客。',
        effects: { demandMultToday: 0.94 },
      },
    ],
  },

  // 17
  {
    id: 'power_grid_maintenance',
    title: '【供电局通知片区夜间线路检修】',
    category: 'crisis',
    story: '突发公告：今晚凌晨 1 点至 4 点片区高压切换，大厦电梯与中央空调将暂停供电三小时！',
    choices: [
      {
        id: 'rent_generator',
        label: 'A. 租用静音移动电源车保障供电',
        tag: '硬扛保誉',
        previewSummary: '现金 -¥1,250 · 全店照常优雅运转',
        outcomeText: '客人在房里吹着空调完全不知道外面停了电，精品体验滴水不漏。',
        effects: { cashDelta: -1250 },
      },
      {
        id: 'candle_night',
        label: 'B. 顺水推舟搞“无网蜡烛冥想夜”',
        tag: '省电翻车',
        previewSummary: '省固定电费 ¥300 · 但半夜热醒投诉口碑 -0.22★',
        outcomeText: '前半夜看着挺文艺，凌晨两点空调停了热醒半层客人，差评接踵而至。',
        effects: { extraFcToday: -300, ratingDelta: -0.22 },
      },
    ],
  },

  // 18
  {
    id: 'guest_lost_watch',
    title: '【退房商务客惊呼遗失十万名表】',
    category: 'crisis',
    story: '刚刚赶去高铁站的 VIP 客人来电焦急称，一块价值十万的机械表不见了，怀疑落在浴室或被服务员顺走！',
    choices: [
      {
        id: 'all_hands_search',
        label: 'A. 总经理带队翻遍布草间并逐帧核查录像',
        tag: '负责立信',
        previewSummary: '明日加班补贴 +¥400 · 口碑 +0.20★ · 回头客 +1 人',
        outcomeText: '最终在床头柜暗缝里找回！客人感动得连连致歉并把表专程送锦旗回店。',
        effects: {
          ratingDelta: 0.2,
          memberPoolDelta: 1.0,
          nextDayBuff: {
            id: 'search_overtime',
            label: '协同排查补休',
            description: '调班排查耗费精力，明日额外支付代班补助 ¥400',
            remainingDays: 1,
            fcDelta: 400,
          },
        },
      },
      {
        id: 'cold_register',
        label: 'B. 仅登记失物表让客人自行报警走流程',
        tag: '推诿冷漠',
        previewSummary: '现金 ¥0 · 口碑 -0.25★',
        outcomeText: '虽符合规章却显得极其冷冰冰，客人在商界朋友圈连发三条吐槽避雷。',
        effects: { ratingDelta: -0.25 },
      },
      {
        id: 'smart_track_ad',
        label: 'C. 调取智能房控及布草称重系统秒定位',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 口碑 +0.25★ · 回头客 +1 人',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '15分钟火速在衣柜夹层锁定位置顺丰寄回，客人直接充了一年企业预存卡！',
        effects: { ratingDelta: 0.25, memberPoolDelta: 1.0 },
      },
    ],
  },

  // 19
  {
    id: 'coffee_machine_jam',
    title: '【大堂镇店咖啡机早高峰罢工】',
    category: 'crisis',
    story: '早上八点半，含早住客排队等着喝冰美式退房赶会议，进口半自动咖啡机锅炉突然报错死机！',
    choices: [
      {
        id: 'order_specialty',
        label: 'A. 立刻自掏腰包叫隔壁独立咖啡馆现送',
        tag: '救急不救穷',
        previewSummary: '现金 -¥550 · 口碑 +0.12★',
        outcomeText: '客人们端着隔壁知名买手店联名杯喝得眉开眼笑，反而觉得老板太实在。',
        effects: { cashDelta: -550, ratingDelta: 0.12 },
      },
      {
        id: 'instant_coffee',
        label: 'B. 摆出“设备维修中”立牌改供速溶咖啡',
        tag: '体验缩水',
        previewSummary: '现金 ¥0 · 口碑 -0.15★',
        outcomeText: '喝习惯手冲的精品客看到三合一速溶包纷纷摇头拍照，精致滤镜碎了一地。',
        effects: { ratingDelta: -0.15 },
      },
    ],
  },

  // 20
  {
    id: 'pet_friendly_request',
    title: '【精致养宠客想带柯基连住两晚】',
    category: 'opportunity',
    story: '一位带着胖柯基的小姐姐站在雨檐下问能不能破例入住，愿意额外支付一笔深度除毛消杀费。',
    choices: [
      {
        id: 'welcome_pet',
        label: 'A. 开放萌宠礼遇并加收消杀费',
        tag: '收钱担风险',
        previewSummary: '现金 +¥850 · 今日单房耗材成本 +¥8/间 · 50% 萌宠出圈 / 50% 邻房投诉',
        outcomeText: '柯基在大堂地毯打滚惹得前台小姐姐们直呼可爱。',
        effects: {
          cashDelta: 850,
          extraVcToday: 8,
          memberPoolDelta: 1.8,
          probabilityBranch: {
            chance: 0.5,
            safeText: '小狗乖巧不叫，小姐姐拍照发小红书带火了“宠物友好精品宿”标签，回头客 +1.8 人！',
            triggeredText: '凌晨走廊走过外卖员时柯基吠了十分钟，引发邻房差评 -0.15★（好在消杀费已落袋）。',
            triggeredEffects: {
              ratingDelta: -0.15,
              memberPoolDelta: 0.5,
            },
          },
        },
      },
      {
        id: 'decline_pet',
        label: 'B. 礼貌谢绝并帮联系隔壁宠物友好店',
        tag: '稳妥无忧',
        previewSummary: '现金 ¥0 · 口碑 +0.03★',
        outcomeText: '恪守全店防过敏标准，对方也感谢你的热心推荐。',
        effects: { ratingDelta: 0.03 },
      },
    ],
  },

  // 21
  {
    id: 'former_staff_poach',
    title: '【新开业对手高薪挖角前厅销冠】',
    category: 'crisis',
    story: '最擅长引导散客加微信的优秀前厅主管犹豫着递来辞呈——两条街外新开的连锁给了更高底薪。',
    choices: [
      {
        id: 'match_offer',
        label: 'A. 涨薪留人并增设回头客转化激励奖',
        tag: '重金留将',
        previewSummary: '未来5天房租与工资 +¥320/天 · 平台客人变回头客比例 +18%',
        outcomeText: '人才是最贵的资产！主管干劲十足，退房扫码加群率肉眼可见地暴涨。',
        effects: {
          grantBuff: {
            id: 'top_concierge_bonus',
            label: '金牌前厅冲刺中',
            description: '留任激励激活团队，未来5天 平台客人变回头客比例 +18%',
            remainingDays: 5,
            fcDelta: 320,
            conversionRateBonus: 0.18,
          },
        },
      },
      {
        id: 'let_go',
        label: 'B. 尊重选择，自己先顶几天班',
        tag: '省钱降效',
        previewSummary: '现金 ¥0 · 口碑 -0.10★ · 明日 平台客流 -10%',
        outcomeText: '交接期办理入住稍显手忙脚乱，几个老客户发现熟面孔不在有点失落。',
        effects: {
          ratingDelta: -0.1,
          nextDayBuff: {
            id: 'rookie_frontdesk',
            label: '前厅新人磨合期',
            description: '人手替补磨合，明日线上曝光与转化小幅下滑',
            remainingDays: 1,
            otaTrafficMult: 0.9,
          },
        },
      },
    ],
  },

  // 22
  {
    id: 'rain_roof_leak',
    title: '【顶层露台防水胶条老化开裂】',
    category: 'crisis',
    story: '工程检查发现顶楼几间景观大床房窗台边缘防水胶老化，不及时做密封遇大雨必渗水。',
    choices: [
      {
        id: 'seal_now',
        label: 'A. 趁晴天赶紧请专业高空防水队补胶',
        tag: '永久修缮',
        previewSummary: '现金 -¥1,350 · 参考房价永久 +¥10',
        outcomeText: '顺手把顶楼露台木地板一并打了蜡，高层景观房质感再上一个台阶！',
        effects: { cashDelta: -1350, fairPricePermanentDelta: 10 },
      },
      {
        id: 'bucket_patch',
        label: 'B. 先用透明胶带凑合，锁掉隐患房间',
        tag: '权宜之计',
        previewSummary: '现金 ¥0 · 今日停售 2 间 · 口碑 -0.12★',
        outcomeText: '省了维修费却白白浪费两间高价景观房库存，门窗还有股胶味。',
        effects: { unavailableRoomsToday: 2, ratingDelta: -0.12 },
      },
    ],
  },

  // 23
  {
    id: 'night_bar_noise',
    title: '【楼下精酿酒馆驻唱半夜太上头】',
    category: 'crisis',
    story: '隔壁刚开的小酒馆今晚吉他手越唱越嗨，低音炮顺着建筑立柱直往二楼客房传！',
    choices: [
      {
        id: 'gift_neighbor',
        label: 'A. 拎两箱精品水果找老板交朋友协商控音',
        tag: '和气生财',
        previewSummary: '现金 -¥400 · 口碑 +0.08★',
        outcomeText: '酒馆老板收下水果立刻调小了低音炮，还答应把散场微醺客人介绍来住店！',
        effects: { cashDelta: -400, ratingDelta: 0.08, memberPoolDelta: 0.5 },
      },
      {
        id: 'complain_hotline',
        label: 'B. 直接举报噪声扰民，不管住客体验',
        tag: '摩擦拖延',
        previewSummary: '现金 ¥0 · 无隔音改造今晚口碑 -0.14★（有隔音无损）',
        outcomeText: '虽然城管明天会上门，但今晚二楼低楼层还是被低音震得嗡嗡响。',
        effects: { ratingDelta: -0.14 },
      },
    ],
  },

  // 24
  {
    id: 'corporate_team_building',
    title: '【游戏创业团队临时借大堂开封闭复盘】',
    category: 'opportunity',
    story: '十几个年轻游戏策划在咖啡馆没找着插座，跑进你家精品大堂问能不能包场下午茶区开 4 小时闭门会。',
    choices: [
      {
        id: 'host_meeting',
        label: 'A. 腾出长桌配全插排+无限续杯美式',
        tag: '空间增收',
        previewSummary: '现金 +¥1,350 · 今日水电杂费 +¥200 · 口碑 +0.08★',
        outcomeText: '主创团队赞不绝口，散会时直接订走了几间夜房并全员扫码领了会员券！',
        effects: {
          cashDelta: 1350,
          extraFcToday: 200,
          ratingDelta: 0.08,
          memberPoolDelta: 0.8,
        },
      },
      {
        id: 'decline_meeting',
        label: 'B. 为保大堂安静礼貌婉拒包场',
        tag: '专注散客',
        previewSummary: '现金 ¥0 · 保持大堂安静氛围',
        outcomeText: '大堂恢复书香与爵士乐的宁静，几位老客人赞许地点了点头。',
        effects: {},
      },
    ],
  },

  // 25
  {
    id: 'review_brushing_agent',
    title: '【神秘“刷好评冲榜工作室”私信上门】',
    category: 'competitor',
    story:
      '某灰色渠道发来报价单：“老板，800 块钱安排 20 条带精修图的 5 星真实入住长评，直接把你评分推上商圈前三！”',
    choices: [
      {
        id: 'refuse_clean',
        label: 'A. 坚守商业底线，直接拉黑举报',
        tag: '清白经营',
        previewSummary: '现金 ¥0 · 口碑稳步沉淀 +0.06★',
        outcomeText: '靠真材实料赢得的好评才经得起复购检验，团队也记住了这份底气。',
        effects: { ratingDelta: 0.06 },
      },
      {
        id: 'buy_fake_reviews',
        label: 'B. 铤而走险花 ¥800 买刷单冲榜',
        tag: '高危走钢丝',
        previewSummary: '现金 -¥800 · 55% 评分虚涨 +0.25★ / 45% 遭平台风控严惩',
        outcomeText: '20 条美图评价一夜刷屏，但后台警报灯也随时可能亮起……',
        effects: {
          cashDelta: -800,
          ratingDelta: 0.25,
          probabilityBranch: {
            chance: 0.45,
            safeText: '水军伪装极其逼真竟然瞒过了风控模型，评分顺势跃升 +0.25★！',
            triggeredText: '惨遭平台反作弊算法抓包！伪评全删、口碑倒扣 -0.45★，未来3天 平台客流腰斩！',
            triggeredEffects: {
              ratingDelta: -0.45,
              grantBuff: {
                id: 'ota_penalty_box',
                label: '虚假交易风控惩罚',
                description: '刷单被平台风控识别，未来3天 平台客流减半',
                remainingDays: 3,
                otaTrafficMult: 0.5,
              },
            },
          },
        },
      },
    ],
  },

  // 26
  {
    id: 'vintage_photo_viral',
    title: '【电梯复古黄铜楼层牌火上本地热搜】',
    category: 'opportunity',
    story:
      '昨天一位复古穿搭博主随手拍了你家老洋房电梯间，配文“城市中心藏着王家卫电影感酒店”，点赞一上午破三万！',
    choices: [
      {
        id: 'photo_wall',
        label: 'A. 顺势在大堂摆设复古胶片机与打卡立牌',
        tag: '趁热放大',
        previewSummary: '现金 -¥650 · 未来3天需求 +22% · 回头客 +2 人',
        outcomeText: '周末打卡人群排队拍电梯，顺便喝咖啡办会员，回头客客流井喷！',
        effects: {
          cashDelta: -650,
          memberPoolDelta: 2.0,
          grantBuff: {
            id: 'viral_aesthetic_wave',
            label: '复古胶片出圈热潮',
            description: '城市摄影博主打卡热潮持续发酵，未来3天全店订房需求 +22%',
            remainingDays: 3,
            demandMultMod: 0.22,
          },
        },
      },
      {
        id: 'stay_cool',
        label: 'B. 保持克制高级感，顺其自然不刻意迎合',
        tag: '格调留白',
        previewSummary: '现金 ¥0 · 口碑 +0.10★ · 明日需求 +10%',
        outcomeText: '越是不迎合越显得有品位，高净值住客对这家隐秘公馆好感倍增。',
        effects: {
          ratingDelta: 0.1,
          nextDayBuff: {
            id: 'organic_buzz',
            label: '自然口碑余温',
            description: '热搜余温带来明日额外 10% 自然散客关注',
            remainingDays: 1,
            demandMultMod: 0.1,
          },
        },
      },
    ],
  },

  // 27
  {
    id: 'restaurant_food_critic',
    title: '【美食探店博主光临西餐厅】',
    category: 'opportunity',
    story:
      '本地坐拥百万粉丝的餐饮挑剔评委悄悄订座你家一楼西餐厅，大堂经理一眼认出了他！',
    isEligible: (s) => (s.restaurantLevel ?? 0) >= 1,
    choices: [
      {
        id: 'chef_tasting',
        label: 'A. 安排主厨招牌试菜礼遇并介绍住店套餐',
        tag: '借势破圈',
        previewSummary: '现金 -¥350 · 口碑 +0.14★ · 回头客 +2人 · 2天客流 +15%',
        outcomeText: '评委连发三条长赞“精品酒店里藏着宝藏西餐厅”，吃货住客慕名订房！',
        effects: {
          cashDelta: -350,
          ratingDelta: 0.14,
          memberPoolDelta: 2.0,
          grantBuff: {
            id: 'critic_foodie_buzz',
            label: '宝藏西餐厅口碑发酵',
            description: '美食推荐带动未来2天全店订房需求 +15%',
            remainingDays: 2,
            demandMultMod: 0.15,
          },
        },
      },
      {
        id: 'standard_service',
        label: 'B. 不搞特权正常服务，靠硬实力拿高分',
        tag: '稳赚餐费',
        previewSummary: '现金 +¥450 · 口碑 +0.04★',
        outcomeText: '评委按原价买单离开，对餐厅稳定的出品水平点头认可。',
        effects: {
          cashDelta: 450,
          ratingDelta: 0.04,
        },
      },
    ],
  },

  // 28
  {
    id: 'branch_corporate_contract',
    title: '【跨城企业签约连锁差旅协议】',
    category: 'opportunity',
    story:
      '看到栖梧公馆开出分店形成连锁规模，一家科技公司行政总监主动上门洽谈多城差旅直采储值！',
    isEligible: (s) => (s.branchCount ?? 0) >= 1,
    choices: [
      {
        id: 'sign_vip_alliance',
        label: 'A. 签约企业会员通道并打通总店分店权益',
        tag: '连锁留客',
        previewSummary: '现金 +¥1,200 · 回头客 +3人 · 口碑 +0.08★',
        outcomeText: '对方预存首批差旅款并让员工全部关注本店直订号，老客池大涨！',
        effects: {
          cashDelta: 1200,
          memberPoolDelta: 3.0,
          ratingDelta: 0.08,
        },
      },
      {
        id: 'voucher_pack',
        label: 'B. 直接一次性售出商旅住店礼券包',
        tag: '快速变现',
        previewSummary: '现金 +¥1,600 · 回头客 +1人',
        outcomeText: '现金快速落袋，资金流瞬间宽裕了不少。',
        effects: {
          cashDelta: 1600,
          memberPoolDelta: 1.0,
        },
      },
    ],
  },

  // 29
  {
    id: 'renovation_magazine_feature',
    title: '【城市设计杂志约拍重装精品房】',
    category: 'opportunity',
    story:
      '重装后的公馆颜值出圈，《城市建筑美学》编辑部想借用一间主力景观看房拍摄专栏大片！',
    isEligible: (s) => (s.renovationLevel ?? 0) >= 1,
    choices: [
      {
        id: 'host_photoshoot',
        label: 'A. 大方腾出 1 间房配合专业布光实拍',
        tag: '永久提价',
        previewSummary: '今日免单1间 · 参考房价永久 +¥15 · 口碑 +0.15★',
        outcomeText: '专题刊出后公馆直接跻身本地设计打卡名店，客人普遍愿意付更高房价！',
        effects: {
          freeRoomCountToday: 1,
          fairPricePermanentDelta: 15,
          ratingDelta: 0.15,
        },
      },
      {
        id: 'lobby_only_shoot',
        label: 'B. 仅提供大堂与官方图库供刊发',
        tag: '保住房量',
        previewSummary: '不占客房 · 口碑 +0.08★ · 明日需求 +15%',
        outcomeText: '编辑虽然觉得略可惜，但依然在文末附上了本店推荐链接。',
        effects: {
          ratingDelta: 0.08,
          nextDayBuff: {
            id: 'design_mag_traffic',
            label: '美学杂志曝光流量',
            description: '专题图文引流，明日订房需求 +15%',
            remainingDays: 1,
            demandMultMod: 0.15,
          },
        },
      },
    ],
  },

  // 30
  {
    id: 'housekeeping_peak_rush',
    title: '【连住退房高峰保洁人手吃紧】',
    category: 'crisis',
    story:
      '今天十几间连住客同时退房、换洗布草堆积如山，客房部领班急得满头大汗：“下午两点前肯定打扫不完！”',
    isEligible: (s) => s.day >= 6,
    choices: [
      {
        id: 'overtime_bonus',
        label: 'A. 立刻加发加班餐补激励全员突击抢房',
        tag: '花钱保房',
        previewSummary: '今日房租工资 +¥420 · 口碑 +0.06★',
        outcomeText: '全员干劲十足在两点前全部整理完毕，还顺手帮客人叠好了衣物。',
        effects: {
          extraFcToday: 420,
          ratingDelta: 0.06,
        },
      },
      {
        id: 'stall_turnover',
        label: 'B. 不加预算慢吞吞打扫，锁掉 4 间未完工客房',
        tag: '停售损誉',
        previewSummary: '现金 ¥0 · 今日少卖 4 间房 · 口碑 -0.14★',
        outcomeText: '好几位早到客人被迫在大堂干等一小时，点评区吐槽效率太慢。',
        effects: {
          unavailableRoomsToday: 4,
          ratingDelta: -0.14,
        },
      },
      {
        id: 'cloud_housekeepers_ad',
        label: 'C. 一键呼叫同城钟点保洁突击队支援',
        tag: '激励视频',
        previewSummary: '看广告破局 · 全部客房按时开售 · 口碑 +0.10★',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '专业外援 45 分钟清完所有房间，今晚打扫耗材反而更省！',
        effects: {
          ratingDelta: 0.1,
          extraVcToday: -6,
        },
      },
    ],
  },

  // ── 新增随机事件 ──
  {
    id: 'food_poisoning_rumor',
    title: '【网传“酒店早餐吃坏肚子”】',
    category: 'crisis',
    story: '一条没有证据的短视频在本地群里疯传，前台电话被打爆，好几位预订客人在问能不能退。',
    choices: [
      {
        id: 'open_kitchen',
        label: 'A. 开放后厨直播，请卫生局来检查',
        tag: '花钱自证',
        previewSummary: '现金 -¥1,200 · 口碑 +0.10★',
        outcomeText: '检查结果全优，直播间里网友反转点赞，客人反而更放心了。',
        effects: { cashDelta: -1200, ratingDelta: 0.1 },
      },
      {
        id: 'ignore_rumor',
        label: 'B. 不回应，等风头过去',
        tag: '硬扛',
        previewSummary: '口碑 -0.30★ · 明日客流 -15%',
        outcomeText: '谣言发酵了一整晚，不少客人悄悄取消了订单。',
        effects: { ratingDelta: -0.3, nextDayBuff: { id: 'rumor_hit', label: '谣言余波', description: '流言影响，明日订房需求 -15%', remainingDays: 1, demandMultMod: -0.15 } },
      },
      {
        id: 'influencer_clarify_ad',
        label: 'C. 请本地大V发视频澄清',
        tag: '激励视频',
        previewSummary: '看广告破局 · 口碑 ±0★ · 明日客流 +5%',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '大V实地探店并为你辟谣，评论区一片“冤枉好店”。',
        effects: { nextDayBuff: { id: 'clarified', label: '辟谣加成', description: '澄清后关注度上升，明日订房需求 +5%', remainingDays: 1, demandMultMod: 0.05 } },
      },
    ],
  },
  {
    id: 'power_outage',
    title: '【整栋楼突发停电】',
    category: 'crisis',
    story: '晚高峰时整栋楼跳闸，电梯停了，空调也停了，前台一片漆黑。',
    choices: [
      {
        id: 'rent_generator',
        label: 'A. 紧急租发电机',
        tag: '应急花钱',
        previewSummary: '现金 -¥1,500',
        outcomeText: '发电机轰鸣着救了场，客人们打着手电筒顺利入住。',
        effects: { cashDelta: -1500 },
      },
      {
        id: 'candle_night',
        label: 'B. 点蜡烛搞“烛光之夜”',
        tag: '化危为趣',
        previewSummary: '今日少卖 3 间 · 口碑 +0.05★',
        outcomeText: '你把停电变成了浪漫活动，客人拍照发了朋友圈。',
        effects: { unavailableRoomsToday: 3, ratingDelta: 0.05 },
      },
      {
        id: 'free_upgrade_wait',
        label: 'C. 道歉并赠送明日早餐券',
        tag: '赔礼收心',
        previewSummary: '现金 -¥600 · 口碑 -0.05★ · 老客 +0.5 人',
        outcomeText: '大家虽然抱怨，但对赠券还算满意。',
        effects: { cashDelta: -600, ratingDelta: -0.05, memberPoolDelta: 0.5 },
      },
    ],
  },
  {
    id: 'tour_group_walkin',
    title: '【旅游大巴临时靠港】',
    category: 'opportunity',
    story: '一辆满载 20 多位游客的大巴停在门口，导游问还有没有空房，要求价格再便宜点。',
    choices: [
      {
        id: 'take_tour',
        label: 'A. 打 8 折全接下',
        tag: '薄利多销',
        previewSummary: '今日订房需求 +25%',
        outcomeText: '虽然单价低了点，但前台忙得停不下来，房间一下子满了。',
        effects: { demandMultToday: 1.25 },
      },
      {
        id: 'upsell_tour',
        label: 'B. 原价接待并推荐早餐套餐',
        tag: '稳健赚钱',
        previewSummary: '今日需求 +8% · 现金 +¥600',
        outcomeText: '导游很给面子，团员也乐意加购早餐。',
        effects: { demandMultToday: 1.08, cashDelta: 600 },
      },
    ],
  },
  {
    id: 'chef_quits',
    title: '【后厨主管突然离职】',
    category: 'crisis',
    story: '早上七点，后厨主管发来一条微信：“老板，我不干了。”今天的早餐还没人做。',
    choices: [
      {
        id: 'hire_temp_chef',
        label: 'A. 高价请临时大厨救场',
        tag: '花钱稳住',
        previewSummary: '现金 -¥900',
        outcomeText: '临时大厨手艺不错，客人毫无察觉。',
        effects: { cashDelta: -900 },
      },
      {
        id: 'simple_breakfast',
        label: 'B. 只供应简餐',
        tag: '省钱',
        previewSummary: '口碑 -0.12★ · 耗材 -¥3/间（今日）',
        outcomeText: '客人对简餐不太满意，但成本确实降了。',
        effects: { ratingDelta: -0.12, extraVcToday: -3 },
      },
    ],
  },
  {
    id: 'bridal_booking',
    title: '【婚庆公司想包下一整层】',
    category: 'opportunity',
    story: '一家婚庆公司想为周末婚礼包下一层楼的客房，要求你给个价。',
    choices: [
      {
        id: 'bridal_deal',
        label: 'A. 接下包层并送婚房布置',
        tag: '赚大钱',
        previewSummary: '现金 +¥1,800 · 今日少卖 5 间 · 口碑 +0.10★',
        outcomeText: '新人们十分满意，现场还拍了一组你们酒店的照片。',
        effects: { cashDelta: 1800, unavailableRoomsToday: 5, ratingDelta: 0.1 },
      },
      {
        id: 'bridal_pass',
        label: 'B. 婉拒，保证散客体验',
        tag: '稳妥',
        previewSummary: '口碑 +0.03★',
        outcomeText: '你选择守住日常经营，常客们没有受到影响。',
        effects: { ratingDelta: 0.03 },
      },
    ],
  },
  {
    id: 'health_inspection_surprise',
    title: '【卫生局突击抽查】',
    category: 'crisis',
    story: '两位穿制服的检查员走进大堂，说要“随便看看”。',
    choices: [
      {
        id: 'open_all_rooms',
        label: 'A. 全程陪同、立刻整改',
        tag: '认真应对',
        previewSummary: '现金 -¥700 · 口碑 +0.08★',
        outcomeText: '检查员给出了一份“良好”评价，贴在了前台。',
        effects: { cashDelta: -700, ratingDelta: 0.08 },
      },
      {
        id: 'stall_inspection',
        label: 'B. 找借口拖延',
        tag: '冒险',
        previewSummary: '现金 -¥2,000 · 口碑 -0.10★',
        outcomeText: '拖延被看出来了，罚款单随后就到。',
        effects: { cashDelta: -2000, ratingDelta: -0.1 },
      },
    ],
  },
  {
    id: 'local_festival_bazaar',
    title: '【门口街道办起了夜市】',
    category: 'opportunity',
    story: '今晚酒店门口的街道办起夜市，人流量暴增。',
    choices: [
      {
        id: 'sell_snacks',
        label: 'A. 门口摆摊卖小吃',
        tag: '赚外快',
        previewSummary: '现金 +¥800 · 今日需求 +12%',
        outcomeText: '小吃摊生意红火，不少逛夜市的游客顺势问起了房价。',
        effects: { cashDelta: 800, demandMultToday: 1.12 },
      },
      {
        id: 'just_watch',
        label: 'B. 保持安静，关好大门',
        tag: '避开嘈杂',
        previewSummary: '口碑 +0.03★',
        outcomeText: '夜市虽然热闹，但你的住客睡得很安稳。',
        effects: { ratingDelta: 0.03 },
      },
    ],
  },
  {
    id: 'rival_poaches_staff',
    title: '【竞对酒店高薪挖走金牌管家】',
    category: 'competitor',
    story: '对面新开业的酒店开出翻倍薪水，你最得力的管家递上了辞职信。',
    choices: [
      {
        id: 'counter_raise',
        label: 'A. 加薪挽留',
        tag: '花钱留人',
        previewSummary: '现金 -¥1,000 · 未来 3 天订房需求 +6%',
        outcomeText: '管家决定留下，并在后面几天工作更卖力了。',
        effects: { cashDelta: -1000, grantBuff: { id: 'loyal_butler', label: '忠诚管家', description: '管家被挽留后更用心，未来3天订房需求 +6%', remainingDays: 3, demandMultMod: 0.06 } },
      },
      {
        id: 'let_go',
        label: 'B. 祝福他，另招新人',
        tag: '节省开支',
        previewSummary: '口碑 -0.10★ · 明日客流 -8%',
        outcomeText: '新人上手慢，客人感觉服务不如以前了。',
        effects: { ratingDelta: -0.1, nextDayBuff: { id: 'new_staff', label: '新人磨合', description: '新员工熟悉中，明日订房需求 -8%', remainingDays: 1, demandMultMod: -0.08 } },
      },
    ],
  },
  {
    id: 'lost_wallet',
    title: '【客人落下装满现金的钱包】',
    category: 'opportunity',
    story: '前台在沙发缝里发现一只鼓鼓的钱包，里面有证件和一沓现金。',
    choices: [
      {
        id: 'return_wallet',
        label: 'A. 联系失主原样归还',
        tag: '诚信经营',
        previewSummary: '口碑 +0.15★ · 老客 +1 人',
        outcomeText: '失主千恩万谢，还在点评里写了一篇暖心长评。',
        effects: { ratingDelta: 0.15, memberPoolDelta: 1.0 },
      },
      {
        id: 'tempt_keep',
        label: 'B. 登记后交给派出所',
        tag: '按规矩办',
        previewSummary: '口碑 +0.05★',
        outcomeText: '你按流程交给了警方，没出任何差错。',
        effects: { ratingDelta: 0.05 },
      },
    ],
  },
  {
    id: 'water_heater_failure',
    title: '【热水器集体罢工】',
    category: 'crisis',
    story: '早上七点，三个楼层的客人同时抱怨洗澡没有热水。',
    choices: [
      {
        id: 'urgent_repair',
        label: 'A. 立刻叫师傅上门抢修',
        tag: '快速修复',
        previewSummary: '现金 -¥1,100',
        outcomeText: '师傅半小时修好了，客人只是稍微等了一下。',
        effects: { cashDelta: -1100 },
      },
      {
        id: 'cold_shower_discount',
        label: 'B. 给所有客人打折补偿',
        tag: '损失利润',
        previewSummary: '现金 -¥500 · 口碑 -0.08★ · 耗材 +¥2/间',
        outcomeText: '客人们将就着洗了冷水澡，但都拿到了补偿券。',
        effects: { cashDelta: -500, ratingDelta: -0.08, extraVcToday: 2 },
      },
      {
        id: 'plumber_ad',
        label: 'C. 请平台推荐的师傅免费上门',
        tag: '激励视频',
        previewSummary: '看广告破局 · 现金 ¥0 · 口碑 +0.03★',
        requiresAd: true,
        adPlacement: 'event_rescue',
        outcomeText: '平台师傅火速到场，免费完成了维修。',
        effects: { ratingDelta: 0.03 },
      },
    ],
  },
];

const NOISE_EVENT_IDS = new Set([
  'wedding_morning_chaos',
  'street_construction',
  'night_bar_noise',
]);

export function pickDailyEvent(state: GameState): {
  event: GameEvent;
  rngState: number;
} {
  const milestoneEvent = createMilestoneEvents(state);
  if (milestoneEvent) {
    return { event: milestoneEvent, rngState: state.rngState };
  }

  const unusedEligible = DAILY_EVENTS.filter(
    (ev) => !state.usedEventIds.includes(ev.id) && (!ev.isEligible || ev.isEligible(state)),
  );

  const pool =
    unusedEligible.length > 0
      ? unusedEligible
      : DAILY_EVENTS.filter((ev) => !ev.isEligible || ev.isEligible(state));

  const diff = getDifficultyConfig(state.difficulty);
  const weightOf = (ev: GameEvent) =>
    ev.category === 'crisis' ? diff.badEventWeight : ev.category === 'opportunity' ? diff.goodEventWeight : 1;
  const total = pool.reduce((sum, ev) => sum + weightOf(ev), 0);
  const roll = nextFloat(state.rngState);
  let acc = roll.value * total;
  let chosen = pool[pool.length - 1];
  for (const ev of pool) {
    acc -= weightOf(ev);
    if (acc <= 0) {
      chosen = ev;
      break;
    }
  }
  return { event: chosen, rngState: roll.rngState };
}

function applySingleEffectSpec(
  _state: GameState,
  decision: DailyDecision,
  spec: Omit<EventEffectSpec, 'probabilityBranch'>,
  isNoiseEvent: boolean,
  hasSoundproofing: boolean,
): {
  dayEffects: ResolvedDayEffects;
  grantBuff?: ActiveBuff;
  nextDayBuff?: ActiveBuff;
  setNextDayCondition?: MarketConditionId;
} {
  const dayEffects: ResolvedDayEffects = { ...EMPTY_RESOLVED_EFFECTS };

  let cashDelta = spec.cashDelta ?? 0;
  if (spec.cashDeltaAdrMultiplier) {
    cashDelta += Math.round(decision.adr * spec.cashDeltaAdrMultiplier);
  }
  dayEffects.eventCashDelta = cashDelta;

  let ratingDelta = spec.ratingDelta ?? 0;
  if (isNoiseEvent && hasSoundproofing && ratingDelta < 0) {
    ratingDelta = 0.05; // soundproofing turns noise risk into proud quietness!
  }
  dayEffects.ratingDelta = ratingDelta;

  dayEffects.fairPricePermanentDelta = spec.fairPricePermanentDelta ?? 0;
  dayEffects.memberPoolDelta = spec.memberPoolDelta ?? 0;
  dayEffects.unavailableRoomsToday = spec.unavailableRoomsToday ?? 0;
  dayEffects.freeRoomCountToday = spec.freeRoomCountToday ?? 0;
  dayEffects.extraFcToday = spec.extraFcToday ?? 0;
  dayEffects.extraVcToday = spec.extraVcToday ?? 0;
  dayEffects.otaTrafficMultToday = spec.otaTrafficMultToday ?? 1;
  dayEffects.demandMultToday = spec.demandMultToday ?? 1;
  dayEffects.otaCommissionDeltaToday = spec.otaCommissionDeltaToday ?? 0;

  return {
    dayEffects,
    grantBuff: spec.grantBuff ? { ...spec.grantBuff } : undefined,
    nextDayBuff: spec.nextDayBuff ? { ...spec.nextDayBuff } : undefined,
    setNextDayCondition: spec.setNextDayCondition,
  };
}

export function resolveEventChoice(
  state: GameState,
  decision: DailyDecision,
  event: GameEvent,
  choice: EventChoice,
  usedAd: boolean,
): {
  resolution: EventResolution;
  dayEffects: ResolvedDayEffects;
  grantBuff?: ActiveBuff;
  nextDayBuff?: ActiveBuff;
  setNextDayCondition?: MarketConditionId;
  rngState: number;
} {
  let rngState = state.rngState;
  const hasSoundproofing = state.ownedUpgrades.includes('soundproofing');
  const isNoiseEvent = NOISE_EVENT_IDS.has(event.id);

  let effectiveSpec: Omit<EventEffectSpec, 'probabilityBranch'> = { ...choice.effects };
  let outcomeText = choice.outcomeText;
  let probabilityTriggered: boolean | undefined;

  if (choice.effects.probabilityBranch) {
    const roll = nextFloat(rngState);
    rngState = roll.rngState;
    const branch = choice.effects.probabilityBranch;
    if (roll.value < branch.chance) {
      probabilityTriggered = true;
      outcomeText = `${choice.outcomeText} ${branch.triggeredText}`;
      effectiveSpec = {
        ...effectiveSpec,
        ...branch.triggeredEffects,
      };
    } else {
      probabilityTriggered = false;
      outcomeText = `${choice.outcomeText} ${branch.safeText}`;
    }
  } else if (isNoiseEvent && hasSoundproofing && (effectiveSpec.ratingDelta ?? 0) < 0) {
    outcomeText = `${outcomeText} 【双层隔音生效】店内客房安静如常，住客零投诉！`;
  }

  const applied = applySingleEffectSpec(
    state,
    decision,
    effectiveSpec,
    isNoiseEvent,
    hasSoundproofing,
  );

  const summaryTags: string[] = [];
  if (applied.dayEffects.eventCashDelta !== 0) {
    const sign = applied.dayEffects.eventCashDelta > 0 ? '+' : '-';
    summaryTags.push(`现金 ${sign}¥${Math.abs(applied.dayEffects.eventCashDelta).toLocaleString()}`);
  }
  if (applied.dayEffects.ratingDelta !== 0) {
    const sign = applied.dayEffects.ratingDelta > 0 ? '+' : '';
    summaryTags.push(`口碑 ${sign}${applied.dayEffects.ratingDelta.toFixed(2)}★`);
  }
  if (applied.dayEffects.fairPricePermanentDelta !== 0) {
    summaryTags.push(`参考房价 +¥${applied.dayEffects.fairPricePermanentDelta}`);
  }
  if (applied.dayEffects.memberPoolDelta !== 0) {
    summaryTags.push(`回头客 +${applied.dayEffects.memberPoolDelta} 人`);
  }
  if (applied.dayEffects.unavailableRoomsToday > 0) {
    summaryTags.push(`今日停售 ${applied.dayEffects.unavailableRoomsToday} 间`);
  }
  if (applied.dayEffects.freeRoomCountToday > 0) {
    summaryTags.push(`免单赠房 ${applied.dayEffects.freeRoomCountToday} 间`);
  }
  if (applied.setNextDayCondition) {
    summaryTags.push(`明日变为「${MARKET_CONDITIONS[applied.setNextDayCondition].name}」`);
  }
  if (applied.grantBuff) {
    summaryTags.push(applied.grantBuff.label);
  }
  if (applied.nextDayBuff) {
    summaryTags.push(`明日：${applied.nextDayBuff.label}`);
  }
  if (summaryTags.length === 0) {
    summaryTags.push('安稳过关');
  }

  return {
    resolution: {
      eventId: event.id,
      eventTitle: event.title,
      choiceId: choice.id,
      choiceLabel: choice.label,
      usedAd,
      outcomeText,
      probabilityTriggered,
      cashDelta: applied.dayEffects.eventCashDelta,
      ratingDelta: applied.dayEffects.ratingDelta,
      summaryTags,
    },
    dayEffects: applied.dayEffects,
    grantBuff: applied.grantBuff,
    nextDayBuff: applied.nextDayBuff,
    setNextDayCondition: applied.setNextDayCondition,
    rngState,
  };
}
