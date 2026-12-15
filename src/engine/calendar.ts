import { SCENARIOS, type LocalizedText, type ScenarioConfig } from '../data/scenarios';
import { WEEKDAY_LABELS, WEEKDAY_LABELS_I18N } from './constants';
import { nextFloat, nextInt, pickRandom } from './rng';
import type {
  DaySchedule,
  GroupOffer,
  MarketConditionId,
  MilestoneId,
  WeatherId,
} from './types';

const GROUP_CLIENTS: ReadonlyArray<{
  clientName: LocalizedText;
  description: LocalizedText;
}> = [
  {
    clientName: { zh: '星辉商务会务团', en: 'Starlight Summit Delegation' },
    description: {
      zh: '科技峰会参会代表团，统一开专票，要求相邻楼层。',
      en: 'Tech summit delegates requesting adjacent rooms and unified invoicing.',
    },
  },
  {
    clientName: { zh: '银杏康养旅游团', en: 'Ginkgo Leisure Tour Group' },
    description: {
      zh: '外地精品康养团，作息规律但清晨大堂集合略热闹。',
      en: 'Relaxed wellness travelers; quiet nights though lobby gets lively at 7 AM.',
    },
  },
  {
    clientName: { zh: '长风剧组外景队', en: 'Horizon Film Production Crew' },
    description: {
      zh: '剧组后勤团队连住需求明确，自带器材箱。',
      en: 'Location film crew needing multi-night stays with equipment storage.',
    },
  },
  {
    clientName: { zh: '华东高校研学营', en: 'University Study Camp' },
    description: {
      zh: '带队老师要求双人间整包，结算痛快不走 OTA。',
      en: 'Student camp faculty booking direct blocks with fast settlement.',
    },
  },
  {
    clientName: { zh: '锐智审计项目组', en: 'Apex Audit Team' },
    description: {
      zh: '企业年度外勤审计组，偏好安静高楼层与稳定专票。',
      en: 'Corporate audit crew seeking quiet upper floors and quick tax invoices.',
    },
  },
];

const HEADLINES: Record<MarketConditionId, readonly LocalizedText[]> = {
  weekday_normal: [
    {
      zh: '街区商旅节奏平稳，按公允参考价周边定价最稳妥。',
      en: 'Steady weekday pace; pricing near fair market rate works best.',
    },
    {
      zh: '今日晴云交替，跨城差旅与常规直订维持常态。',
      en: 'Clear skies and predictable regional travel keep rooms moving steadily.',
    },
    {
      zh: '商业客流温和可控，考验精细化的日常房价微调。',
      en: 'Measured weekday demand rewards disciplined rate management.',
    },
  ],
  weekday_rain: [
    {
      zh: '气象台拉响降雨或恶劣天气警报，线下散客明显萎缩。',
      en: 'Weather advisory cuts walk-in volume; watch group deals or gentle discounts.',
    },
    {
      zh: '狂风骤雨打乱出行计划，同行纷纷降价稳住入住率。',
      en: 'Heavy rain disrupts travel plans while competitors trim nightly rates.',
    },
    {
      zh: '强对流天气袭来，今天重点靠老客与团单扛过波动。',
      en: 'Rough weather ahead—rely on loyal members and group blocks today.',
    },
  ],
  weekend: [
    {
      zh: '周末微度假与出游潮开启，精品房源搜索热度攀升！',
      en: 'Weekend getaway traffic surges—great chance to lift rates.',
    },
    {
      zh: '城中休闲消费活跃，情侣与家庭度假客纷纷抵店。',
      en: 'Strong leisure demand across the district lifts willingness to pay.',
    },
    {
      zh: '周末夜经济升温，优质地段酒店迎来稳健加价窗口。',
      en: 'Lively weekend nightlife opens an attractive pricing window.',
    },
  ],
  expo: [
    {
      zh: '行业大展今日开幕，大批差旅展商与采购客商涌入！',
      en: 'Major expo opens nearby—corporate travelers are sweeping up rooms!',
    },
    {
      zh: '会展中心溢出客流爆棚，高客单差旅住客议价容忍度大增。',
      en: 'Expo overflow lifts both occupancy and room rate ceiling.',
    },
    {
      zh: '全城峰会拉开序幕，记得把宝贵房量优先留给免佣直订会员！',
      en: 'City summit begins—cap OTA quota to protect direct-member margins!',
    },
  ],
  concert: [
    {
      zh: '体育馆顶流盛典开场，周边两公里酒店全线一房难求！',
      en: 'Mega concert tonight—nearby hotels are charging peak premiums!',
    },
    {
      zh: '万人音乐节引爆跨城人潮，全城收益窗口彻底打开！',
      en: 'Festival fans pack the district! Push ADR higher and manage OTA caps.',
    },
    {
      zh: '今晚全城爆满模式！果断加价并控盘高毛利会员通道！',
      en: 'Citywide sell-out surge! Maximize ADR and reserve rooms for direct guests.',
    },
  ],
  slump: [
    {
      zh: '商圈进入短暂淡季冷静期，平台自然流量有所回落。',
      en: 'Quiet off-peak stretch; online traffic cools across the neighborhood.',
    },
    {
      zh: '今日周边缺乏大型活动，稳住现金流比盲目冲高更关键。',
      en: 'No major events today—prioritize cash flow and smart group fills.',
    },
    {
      zh: '淡季平淡日，善用回头客与协议团摊薄今日固定房租。',
      en: 'Slow market day; pair member stays with group blocks to cover rent.',
    },
  ],
};

function rollWeather(
  rngState: number,
  probs: ScenarioConfig['demandCurve']['weatherProbabilities'],
): { weather: WeatherId; rngState: number } {
  const roll = nextFloat(rngState);
  const { sunny, cloudy, rain } = probs;
  const v = roll.value;
  let weather: WeatherId = 'extreme';
  if (v < sunny) weather = 'sunny';
  else if (v < sunny + cloudy) weather = 'cloudy';
  else if (v < sunny + cloudy + rain) weather = 'rain';
  return { weather, rngState: roll.rngState };
}

export function generateQuarterSchedule(
  seed: number,
  scenario: ScenarioConfig = SCENARIOS.old_town,
  startDay = 1,
  quarter = 1,
): {
  schedule: DaySchedule[];
  rngState: number;
} {
  let rngState = (seed ^ (quarter * 0x9e3779b9)) | 0;
  if (rngState === 0) rngState = 20261215;

  const schedule: DaySchedule[] = [];
  const curve = scenario.demandCurve;

  for (let offset = 0; offset < 30; offset++) {
    const day = startDay + offset;
    const cycleDay = offset + 1;
    const weekdayIndex = (day - 1) % 7;
    const isWeekend = weekdayIndex === 4 || weekdayIndex === 5; // Fri / Sat nights

    let weather: WeatherId;
    if (cycleDay === 1 || cycleDay === 10 || cycleDay === 20) {
      weather = 'sunny';
    } else {
      const rolled = rollWeather(rngState, curve.weatherProbabilities);
      weather = rolled.weather;
      rngState = rolled.rngState;
    }

    const isExpoDay = cycleDay === 8 || cycleDay === 18 || cycleDay === 25;
    const isConcertDay = cycleDay === 21 || cycleDay === 26 || cycleDay === 27;
    const isPeakEvent = isExpoDay || isConcertDay;

    const weatherMult =
      weather === 'extreme'
        ? curve.extremeWeatherMultiplier
        : weather === 'rain'
          ? curve.rainMultiplier
          : 1.0;

    let dayDemandMultiplier: number;
    if (isPeakEvent) {
      dayDemandMultiplier = curve.peakEventMultiplier * (weather === 'extreme' ? 0.78 : 1.0);
    } else {
      const baseDayMult = isWeekend ? curve.weekendMultiplier : curve.weekdayMultiplier;
      dayDemandMultiplier = baseDayMult * weatherMult;
    }
    dayDemandMultiplier = Math.round(dayDemandMultiplier * 1000) / 1000;

    let conditionId: MarketConditionId;
    if (isConcertDay) {
      conditionId = 'concert';
    } else if (isExpoDay) {
      conditionId = 'expo';
    } else if (weather === 'rain' || weather === 'extreme') {
      conditionId = 'weekday_rain';
    } else if (isWeekend) {
      conditionId = 'weekend';
    } else if (dayDemandMultiplier < 0.78) {
      conditionId = 'slump';
    } else {
      conditionId = 'weekday_normal';
    }

    let milestoneId: MilestoneId | undefined;
    if (cycleDay === 10) milestoneId = 'bill_day_10';
    else if (cycleDay === 20) milestoneId = 'bill_day_20';
    else if (cycleDay === 25) milestoneId = 'quarter_festival';

    const headlinePick = pickRandom(rngState, HEADLINES[conditionId]);
    rngState = headlinePick.rngState;

    // Group offers scale proportionally to scenario room count & fair price
    let groupOffer: GroupOffer | undefined;
    const offerRoll = nextFloat(rngState);
    rngState = offerRoll.rngState;

    const offerChance =
      conditionId === 'weekday_rain' || conditionId === 'slump'
        ? 0.62
        : conditionId === 'weekday_normal'
          ? 0.40
          : cycleDay === 26
            ? 0.85
            : 0.25;

    if (day >= 2 && offerRoll.value < offerChance) {
      const clientPick = pickRandom(rngState, GROUP_CLIENTS);
      rngState = clientPick.rngState;
      const minGroupRooms = Math.max(5, Math.round(scenario.totalRooms * 0.28));
      const maxGroupRooms = Math.max(minGroupRooms + 2, Math.round(scenario.totalRooms * 0.42));
      const roomsPick = nextInt(rngState, minGroupRooms, maxGroupRooms);
      rngState = roomsPick.rngState;
      const priceVariance = nextInt(rngState, -10, 15);
      rngState = priceVariance.rngState;

      const pricePerRoom =
        Math.round((scenario.initialFairPrice * 0.72 + priceVariance.value) / 5) * 5;
      groupOffer = {
        id: `grp_d${day}`,
        clientName: clientPick.item.clientName.zh,
        clientNameI18n: clientPick.item.clientName,
        description: clientPick.item.description.zh,
        descriptionI18n: clientPick.item.description,
        rooms: roomsPick.value,
        pricePerRoom: Math.max(120, pricePerRoom),
        discountNote: '免抽成直签包房 · 锁定房量不可退改',
        discountNoteI18n: {
          zh: '免抽成直签包房 · 锁定房量不可退改',
          en: '0% commission direct block · Non-refundable room lock',
        },
      };
    }

    schedule.push({
      day,
      cycleDay,
      weekdayIndex,
      weekdayLabel: WEEKDAY_LABELS[weekdayIndex],
      weekdayLabelI18n: WEEKDAY_LABELS_I18N[weekdayIndex],
      isWeekend,
      weather,
      isPeakEvent,
      dayDemandMultiplier,
      conditionId,
      milestoneId,
      groupOffer,
      morningHeadline: headlinePick.item.zh,
      morningHeadlineI18n: headlinePick.item,
    });
  }

  return { schedule, rngState };
}

export function generate30DaySchedule(
  seed: number,
  scenario: ScenarioConfig = SCENARIOS.old_town,
): {
  schedule: DaySchedule[];
  rngState: number;
} {
  return generateQuarterSchedule(seed, scenario, 1, 1);
}
