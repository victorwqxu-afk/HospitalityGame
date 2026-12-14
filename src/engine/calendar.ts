import { INITIAL_FAIR_PRICE, WEEKDAY_LABELS } from './constants';
import { nextFloat, nextInt, pickRandom } from './rng';
import type { DaySchedule, GroupOffer, MarketConditionId, MilestoneId } from './types';

const GROUP_CLIENTS = [
  {
    clientName: '星辉商务会务团',
    description: '本地科技峰会参会代表团，统一开专票，要求相邻楼层。',
  },
  {
    clientName: '银杏夕阳红旅游团',
    description: '外地精品老年康养团，作息规律但早晨大堂集合稍显热闹。',
  },
  {
    clientName: '长风剧组外景队',
    description: '网剧摄制组夜戏后勤团队，连住需求明确，自带器材箱。',
  },
  {
    clientName: '华东高校研学营',
    description: '带队老师要求双人间整包，结算痛快不走订房平台。',
  },
  {
    clientName: '锐智咨询审计组',
    description: '某大厂年度审计项目组出差，偏好安静高楼层与稳定发票。',
  },
] as const;

const HEADLINES: Record<MarketConditionId, readonly string[]> = {
  weekday_normal: [
    '城市差旅节奏平稳，写字楼商务客按部就班抵店。',
    '今日风和日丽，跨城出差与邻市访客维持常态。',
    '街区商业客流温和，考验门店日常定价基本功。',
  ],
  weekday_rain: [
    '气象台发布强降雨预警，街区临时步入散客预期腰斩。',
    '冷雨连绵打乱出行计划，多家同行开始暗中降价求稳。',
    '湿冷寒潮来袭，今日线下散客大概率门可罗雀。',
  ],
  weekend: [
    '周末微度假客群出动，精品打卡房源搜索量升温。',
    '周五晚至周末城中活动密集，年轻情侣与亲子客源活跃。',
    '周末休闲消费回暖，优质地段精品酒店迎来小高峰。',
  ],
  expo: [
    '国际会展中心今日开幕，外地展商与采购商涌入周边商圈。',
    '行业大展带动商务溢价，临近场馆房源陆续挂出满房牌。',
    '大批参展客商集中抵沪，高星及精品酒店议价空间拉升。',
  ],
  concert: [
    '体育馆顶流歌手连开专场，周边两公里酒店一夜难求！',
    '万人演唱会在即，黄牛与乐迷挤爆本地生活热搜榜。',
    '今夜声浪震天！歌迷跨城应援，旺季收益窗口彻底打开。',
  ],
  slump: [
    '节后商圈进入短暂冷清期，各大平台流量明显降温。',
    '本周周边无大型活动，同行间空房率普遍偏高。',
    '市场需求进入低谷，稳住现金流比盲目冲高更重要。',
  ],
};

function buildConditionPlan(seedRngState: number): {
  conditions: MarketConditionId[];
  rngState: number;
} {
  let rngState = seedRngState;
  const conditions: MarketConditionId[] = [];

  // Fixed curated rhythm across 30 days with controlled randomness
  for (let day = 1; day <= 30; day++) {
    const weekdayIndex = (day - 1) % 7;
    const isWeekend = weekdayIndex === 4 || weekdayIndex === 5; // Fri / Sat nights are peak weekend nights

    if (day === 1) {
      conditions.push('weekday_normal');
      continue;
    }
    if (day === 10 || day === 15) {
      // Milestone inspection / rent days stay grounded so player can plan
      conditions.push(day === 10 ? 'weekday_normal' : 'slump');
      continue;
    }
    if (day === 25) {
      conditions.push('expo');
      continue;
    }
    if (day === 26 || day === 27) {
      conditions.push('concert');
      continue;
    }
    if (day === 28) {
      conditions.push('weekend');
      continue;
    }

    if (day === 8 || day === 18) {
      conditions.push('expo');
      continue;
    }
    if (day === 21) {
      conditions.push('concert');
      continue;
    }

    const roll = nextFloat(rngState);
    rngState = roll.rngState;

    if (isWeekend) {
      conditions.push(roll.value < 0.78 ? 'weekend' : 'expo');
    } else if (day <= 6) {
      if (roll.value < 0.35) conditions.push('weekday_rain');
      else if (roll.value < 0.6) conditions.push('slump');
      else conditions.push('weekday_normal');
    } else {
      if (roll.value < 0.25) conditions.push('weekday_rain');
      else if (roll.value < 0.5) conditions.push('slump');
      else conditions.push('weekday_normal');
    }
  }

  return { conditions, rngState };
}

export function generate30DaySchedule(seed: number): {
  schedule: DaySchedule[];
  rngState: number;
} {
  const plan = buildConditionPlan(seed ^ 0x9e3779b9);
  let rngState = plan.rngState;
  const schedule: DaySchedule[] = [];

  for (let day = 1; day <= 30; day++) {
    const weekdayIndex = (day - 1) % 7;
    const isWeekend = weekdayIndex === 4 || weekdayIndex === 5;
    const conditionId = plan.conditions[day - 1];

    let milestoneId: MilestoneId | undefined;
    if (day === 10) milestoneId = 'day10_inspection';
    else if (day === 15) milestoneId = 'day15_rent';
    else if (day === 25) milestoneId = 'day25_festival';

    const headlinePick = pickRandom(rngState, HEADLINES[conditionId]);
    rngState = headlinePick.rngState;

    // Group offers appear heavily on off-season / rain / slump days, plus occasional peak-day traps
    let groupOffer: GroupOffer | undefined;
    const offerRoll = nextFloat(rngState);
    rngState = offerRoll.rngState;

    const offerChance =
      conditionId === 'weekday_rain' || conditionId === 'slump'
        ? 0.62
        : conditionId === 'weekday_normal'
          ? 0.38
          : day === 26
            ? 0.85 // intentional peak trap on festival concert day
            : 0.22;

    if (day >= 2 && offerRoll.value < offerChance) {
      const clientPick = pickRandom(rngState, GROUP_CLIENTS);
      rngState = clientPick.rngState;
      const roomsPick = nextInt(rngState, 10, 14);
      rngState = roomsPick.rngState;
      const priceVariance = nextInt(rngState, -10, 15);
      rngState = priceVariance.rngState;

      const pricePerRoom = Math.round((INITIAL_FAIR_PRICE * 0.7 + priceVariance.value) / 5) * 5;
      groupOffer = {
        id: `grp_d${day}`,
        clientName: clientPick.item.clientName,
        description: clientPick.item.description,
        rooms: roomsPick.value,
        pricePerRoom,
        discountNote: '0% 佣金直签包房 · 锁定房量不可退改',
      };
    }

    schedule.push({
      day,
      weekdayIndex,
      weekdayLabel: WEEKDAY_LABELS[weekdayIndex],
      isWeekend,
      conditionId,
      milestoneId,
      groupOffer,
      morningHeadline: headlinePick.item,
    });
  }

  return { schedule, rngState };
}
