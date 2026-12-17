import type { LocalizedText } from '../data/scenarios';
import type { GameState } from './types';

export type AchievementId =
  | 'first_full_house'
  | 'commission_buster'
  | 'pass_day10'
  | 'survive_day20'
  | 'gourmet_chef'
  | 'design_landmark'
  | 'chain_tycoon'
  | 'endless_q2';

export interface AchievementStatus {
  id: AchievementId;
  icon: string;
  title: string;
  titleI18n: LocalizedText;
  conditionText: string;
  conditionI18n: LocalizedText;
  unlocked: boolean;
}

export function evaluateAchievements(state: GameState): AchievementStatus[] {
  return [
    {
      id: 'first_full_house',
      icon: '🏨',
      title: '客满爆棚',
      titleI18n: { zh: '客满爆棚', en: 'Full House' },
      conditionText: '单日入住率达到 100%',
      conditionI18n: { zh: '单日入住率达到 100%', en: 'Reach 100% occupancy' },
      unlocked: state.history.some((h) => h.occ >= 1),
    },
    {
      id: 'commission_buster',
      icon: '🤝',
      title: '私域破局者',
      titleI18n: { zh: '私域破局者', en: 'Direct Channel Pro' },
      conditionText: '单日免佣会员成交 ≥10 间',
      conditionI18n: { zh: '单日免佣会员 ≥10 间', en: '10+ member rooms in one night' },
      unlocked: state.history.some((h) => h.memberSold >= 10),
    },
    {
      id: 'pass_day10',
      icon: '🧾',
      title: '首轮账单大捷',
      titleI18n: { zh: '首轮账单大捷', en: 'First Bill Cleared' },
      conditionText: '安稳度过第 10 天账单日',
      conditionI18n: { zh: '安稳度过第 10 天账单', en: 'Clear Day 10 bill with ≥¥0' },
      unlocked: state.history.some((h) => h.day === 10 && h.endingCash >= 0),
    },
    {
      id: 'survive_day20',
      icon: '💪',
      title: '抗压现金王',
      titleI18n: { zh: '抗压现金王', en: 'Cash Flow Veteran' },
      conditionText: '挺过第 20 天刚性账单日',
      conditionI18n: { zh: '挺过第 20 天刚性账单', en: 'Clear Day 20 bill with ≥¥0' },
      unlocked: state.history.some((h) => h.day === 20 && h.endingCash >= 0),
    },
    {
      id: 'gourmet_chef',
      icon: '🍽️',
      title: '美食金招牌',
      titleI18n: { zh: '美食金招牌', en: 'Bistro Signature' },
      conditionText: '开设精品西餐厅',
      conditionI18n: { zh: '开设精品西餐厅', en: 'Open the boutique bistro' },
      unlocked: Boolean(state.fnbState?.built || (state.restaurantLevel ?? 0) >= 1),
    },
    {
      id: 'design_landmark',
      icon: '✨',
      title: '颜值地标',
      titleI18n: { zh: '颜值地标', en: 'Design Landmark' },
      conditionText: '完成设计师或顶奢重装',
      conditionI18n: { zh: '完成 Lv.2+ 装潢升级', en: 'Complete Lv.2+ renovation' },
      unlocked: (state.renovationLevel ?? 0) >= 2,
    },
    {
      id: 'chain_tycoon',
      icon: '🏢',
      title: '连锁起航',
      titleI18n: { zh: '连锁起航', en: 'Chain Operator' },
      conditionText: '开出至少 1 家连锁分店',
      conditionI18n: { zh: '开出至少 1 家分店', en: 'Launch at least 1 branch' },
      unlocked: (state.branches?.length ?? 0) >= 1 || (state.branchCount ?? 0) >= 1,
    },
    {
      id: 'endless_q2',
      icon: '🔥',
      title: '通胀逆行者',
      titleI18n: { zh: '通胀逆行者', en: 'Inflation Challenger' },
      conditionText: '进入第 31 天无尽通胀模式',
      conditionI18n: { zh: '进入第 31 天无尽模式', en: 'Enter Endless Mode (Day 31+)' },
      unlocked: Boolean(state.isEndless || state.day >= 31),
    },
  ];
}
