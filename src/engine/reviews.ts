import type { DailyAuditResult, GameState } from './types';

export interface GuestReview {
  icon: string;
  guestType: string;
  stars: number;
  text: string;
  tone: 'good' | 'neutral' | 'bad';
}

export function generateNightReviews(
  state: GameState,
  audit: DailyAuditResult,
): GuestReview[] {
  const candidates: GuestReview[] = [];

  if (audit.ratingBreakdown.some((r) => r.label.includes('定价过高'))) {
    candidates.push({
      icon: '😤',
      guestType: '差旅散客',
      stars: 2,
      text: '房价突然涨太猛了，性价比感觉不太值。',
      tone: 'bad',
    });
  }

  if (audit.staffMode === 'lean' && audit.occ >= 0.72) {
    candidates.push({
      icon: '🧹',
      guestType: '商务住客',
      stars: 2,
      text: '走廊布草车堆到傍晚才收，保洁人手明显不够用。',
      tone: 'bad',
    });
  }

  if (audit.adr < audit.marketFairPrice * 0.85 && audit.otaSold + audit.memberSold > 0) {
    candidates.push({
      icon: '😒',
      guestType: '普通住客',
      stars: 3,
      text: '价格虽然便宜，但晚上一群低价团客有点吵闹。',
      tone: 'bad',
    });
  }

  if (audit.memberTurnedAway >= 2) {
    candidates.push({
      icon: '🥺',
      guestType: '老会员',
      stars: 4,
      text: '想直订两晚显示全给平台占满了，下次一定帮我留房！',
      tone: 'neutral',
    });
  }

  if (audit.staffMode === 'premium' && audit.roomsSold >= 14) {
    candidates.push({
      icon: '🌟',
      guestType: '常旅客',
      stars: 5,
      text: '管家连夜送来护颈枕和热牛奶，服务细节太贴心！',
      tone: 'good',
    });
  }

  if (audit.restaurantProfit > 0) {
    candidates.push({
      icon: '🍽️',
      guestType: '美食住客',
      stars: 5,
      text:
        (state.restaurantLevel ?? 0) >= 2
          ? '主厨现煎牛排配红酒绝了，比外头西餐厅还地道！'
          : '一楼西餐厅早午餐水准在线，住店顺带吃一顿超值。',
      tone: 'good',
    });
  }

  if ((state.branchCount ?? 0) >= 1) {
    candidates.push({
      icon: '🏢',
      guestType: '连锁熟客',
      stars: 5,
      text:
        (state.branchCount ?? 0) >= 2
          ? '滨海和CBD分店我都住过，栖梧系品质一直很稳！'
          : '听说刚开了滨海度假分店，老客跨店也能认会员真棒！',
      tone: 'good',
    });
  }

  if ((state.renovationLevel ?? 0) >= 1) {
    candidates.push({
      icon: '✨',
      guestType: '年轻情侣',
      stars: 5,
      text:
        (state.renovationLevel ?? 0) >= 2
          ? '全屋设计师重装质感拉满，走廊随手一拍就是大片！'
          : '翻新后的房间明快整洁，床品睡着特别踏实。',
      tone: 'good',
    });
  }

  if (audit.groupSold > 0 && !state.ownedUpgrades.includes('soundproofing')) {
    candidates.push({
      icon: '🚌',
      guestType: '散客',
      stars: 3,
      text: '隔壁团体客早上集合略喧哗，隔音能升级下会更好。',
      tone: 'neutral',
    });
  }

  if (audit.roomsSold > 0) {
    candidates.push({
      icon: '🧳',
      guestType: '回头客',
      stars: 5,
      text: '地段好且入住很省心，下次来这座城市还住你们家。',
      tone: 'good',
    });
    candidates.push({
      icon: '💼',
      guestType: '出差白领',
      stars: 4,
      text: '前台办入住干脆利落，热水网速都稳稳在线。',
      tone: 'good',
    });
  } else {
    candidates.push({
      icon: '🍃',
      guestType: '街边行人',
      stars: 3,
      text: '今晚亮灯的客房很少，街上看过去有些冷清。',
      tone: 'neutral',
    });
    candidates.push({
      icon: '📉',
      guestType: '订房访客',
      stars: 3,
      text: '看看明天有没有团单或降点价格吸引客人吧。',
      tone: 'neutral',
    });
  }

  return candidates.slice(0, 2);
}
