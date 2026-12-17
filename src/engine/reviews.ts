import type { LocalizedText } from '../data/scenarios';
import type { DailyAuditResult, GameState } from './types';

export interface GuestReview {
  icon: string;
  guestType: string;
  guestTypeI18n: LocalizedText;
  stars: number;
  text: string;
  textI18n: LocalizedText;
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
      guestTypeI18n: { zh: '差旅散客', en: 'Business Traveler' },
      stars: 2,
      text: '今天房价涨得比机票还猛，性价比感觉不太值。',
      textI18n: {
        zh: '今天房价涨得比机票还猛，性价比感觉不太值。',
        en: 'Room rate spiked hard tonight—felt overpriced for the stay.',
      },
      tone: 'bad',
    });
  }

  if (audit.staffMode === 'lean' && audit.occ >= 0.72) {
    candidates.push({
      icon: '🧹',
      guestType: '商务住客',
      guestTypeI18n: { zh: '商务住客', en: 'Corporate Guest' },
      stars: 2,
      text: '走廊布草车堆到傍晚才收，保洁人手明显不够用。',
      textI18n: {
        zh: '走廊布草车堆到傍晚才收，保洁人手明显不够用。',
        en: 'Linen carts sat in the hall till dusk—housekeeping seemed understaffed.',
      },
      tone: 'bad',
    });
  }

  if (audit.facilityConditionAfter < 45) {
    candidates.push({
      icon: '🔧',
      guestType: '挑剔住客',
      guestTypeI18n: { zh: '挑剔住客', en: 'Detail-Oriented Guest' },
      stars: 3,
      text: '墙面和卫浴有点旧了，建议门店尽快安排一轮维护保养。',
      textI18n: {
        zh: '墙面和卫浴有点旧了，建议门店尽快安排一轮维护保养。',
        en: 'Fixtures feel a bit worn—some preventive maintenance would really help.',
      },
      tone: 'bad',
    });
  }

  if (audit.adr < audit.marketFairPrice * 0.85 && audit.otaSold + audit.memberSold + audit.walkinSold > 0) {
    candidates.push({
      icon: '😒',
      guestType: '普通住客',
      guestTypeI18n: { zh: '普通住客', en: 'Solo Guest' },
      stars: 3,
      text: '价格虽然很便宜，但晚上特价客群进出有点吵闹。',
      textI18n: {
        zh: '价格虽然很便宜，但晚上特价客群进出有点吵闹。',
        en: 'Cheap room deal, though bargain crowds made the hallways noisy.',
      },
      tone: 'bad',
    });
  }

  if (audit.memberTurnedAway >= 2) {
    candidates.push({
      icon: '🥺',
      guestType: '老会员',
      guestTypeI18n: { zh: '老会员', en: 'VIP Member' },
      stars: 4,
      text: '想直订两晚结果全给 OTA 占满了，下次帮老客留房呀！',
      textI18n: {
        zh: '想直订两晚结果全给 OTA 占满了，下次帮老客留房呀！',
        en: 'Tried to book direct but OTAs took all rooms—save space for members next time!',
      },
      tone: 'neutral',
    });
  }

  if (audit.staffMode === 'premium' && audit.roomsSold >= 14) {
    candidates.push({
      icon: '🌟',
      guestType: '常旅客',
      guestTypeI18n: { zh: '常旅客', en: 'Frequent Guest' },
      stars: 5,
      text: '管家连夜送来护颈枕和热牛奶，服务细节太贴心！',
      textI18n: {
        zh: '管家连夜送来护颈枕和热牛奶，服务细节太贴心！',
        en: 'Butler brought warm milk and an ergonomic pillow—top-notch hospitality!',
      },
      tone: 'good',
    });
  }

  if (audit.restaurantProfit > 0) {
    const isFineDining =
      state.fnbState?.chefTier === 'star_chef' ||
      Boolean(state.fnbState?.hasGourmetAward) ||
      state.fnbState?.positioning === 'bistro' ||
      (state.restaurantLevel ?? 0) >= 2;
    candidates.push({
      icon: '🍽️',
      guestType: '美食住客',
      guestTypeI18n: { zh: '美食住客', en: 'Foodie Guest' },
      stars: 5,
      text: isFineDining
        ? '主厨现煎牛排配红酒绝了，比外头西餐厅还地道！'
        : '一楼西餐厅早午餐水准在线，住店顺带吃一顿超值。',
      textI18n: {
        zh: isFineDining
          ? '主厨现煎牛排配红酒绝了，比外头西餐厅还地道！'
          : '一楼西餐厅早午餐水准在线，住店顺带吃一顿超值。',
        en: isFineDining
          ? 'Chef steak & wine pairing downstairs rivaled fine-dining spots!'
          : 'Bistro brunch in the lobby was fresh and convenient.',
      },
      tone: 'good',
    });
  }

  if ((audit.publicPassRevenue ?? 0) > 0) {
    candidates.push({
      icon: '🏊',
      guestType: '年卡住客',
      guestTypeI18n: { zh: '挑剔住客', en: 'Privacy-Minded Guest' },
      stars: 3,
      text: '康体区对外来办卡居民开放后早晚有点拥挤，私密感略下降。',
      textI18n: {
        zh: '康体区对外来办卡居民开放后早晚有点拥挤，私密感略下降。',
        en: 'Wellness club felt crowded with local pass holders during peak hours.',
      },
      tone: 'bad',
    });
  }

  if ((audit.pointsFreeRooms ?? 0) > 0) {
    candidates.push({
      icon: '🎁',
      guestType: '钻石会员',
      guestTypeI18n: { zh: '钻石会员', en: 'Loyalty VIP' },
      stars: 5,
      text: '攒够积分直接免房兑换住了一晚，还送迎宾礼遇太超值！',
      textI18n: {
        zh: '攒够积分直接免房兑换住了一晚，还送迎宾礼遇太超值！',
        en: 'Redeemed accumulated points for a free room night plus VIP perks!',
      },
      tone: 'good',
    });
  }

  if ((audit.spaRevenue ?? 0) > 0) {
    candidates.push({
      icon: '🧖',
      guestType: '休闲住客',
      guestTypeI18n: { zh: '休闲住客', en: 'Wellness Guest' },
      stars: 5,
      text: '不出酒店就能蒸桑拿做精油 SPA，下雨天待在店里也很放松。',
      textI18n: {
        zh: '不出酒店就能蒸桑拿做精油 SPA，下雨天待在店里也很放松。',
        en: 'Loved unwinding in the sauna & spa right downstairs on a dreary evening.',
      },
      tone: 'good',
    });
  }

  if ((state.renovationLevel ?? 0) >= 1) {
    candidates.push({
      icon: '✨',
      guestType: '年轻情侣',
      guestTypeI18n: { zh: '年轻情侣', en: 'Young Couple' },
      stars: 5,
      text:
        (state.renovationLevel ?? 0) >= 2
          ? '设计师重装质感拉满，走廊随手一拍就是大片！'
          : '翻新后的房间明快整洁，床品睡着特别踏实。',
      textI18n: {
        zh:
          (state.renovationLevel ?? 0) >= 2
            ? '设计师重装质感拉满，走廊随手一拍就是大片！'
            : '翻新后的房间明快整洁，床品睡着特别踏实。',
        en:
          (state.renovationLevel ?? 0) >= 2
            ? 'Every corner looks editorial—we took dozens of photos!'
            : 'Bright, clean renovated room with super comfy bedding.',
      },
      tone: 'good',
    });
  }

  if (audit.roomsSold > 0) {
    candidates.push({
      icon: '🧳',
      guestType: '回头客',
      guestTypeI18n: { zh: '回头客', en: 'Returning Guest' },
      stars: 5,
      text: '地段稳且入住顺畅，下次出差还优先直订你们家。',
      textI18n: {
        zh: '地段稳且入住顺畅，下次出差还优先直订你们家。',
        en: 'Great location and smooth check-in. Will book direct again!',
      },
      tone: 'good',
    });
    candidates.push({
      icon: '💼',
      guestType: '出差白领',
      guestTypeI18n: { zh: '出差白领', en: 'Business Guest' },
      stars: 4,
      text: '前台办入住干脆利落，热水和 Wi-Fi 都稳稳在线。',
      textI18n: {
        zh: '前台办入住干脆利落，热水和 Wi-Fi 都稳稳在线。',
        en: 'Crisp check-in, fast Wi-Fi, and strong shower pressure.',
      },
      tone: 'good',
    });
  } else {
    candidates.push({
      icon: '🍃',
      guestType: '路过旅人',
      guestTypeI18n: { zh: '路过旅人', en: 'Passerby' },
      stars: 3,
      text: '今晚亮灯的客房不多，大堂看着稍显冷清。',
      textI18n: {
        zh: '今晚亮灯的客房不多，大堂看着稍显冷清。',
        en: 'Very quiet tonight—only a few lobby lights on.',
      },
      tone: 'neutral',
    });
  }

  return candidates.slice(0, 2);
}
