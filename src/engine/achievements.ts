import type { GameState } from './types';

export type AchievementId =
  | 'first_full_house'
  | 'commission_buster'
  | 'pass_day10'
  | 'survive_day15'
  | 'gourmet_chef'
  | 'design_landmark'
  | 'chain_tycoon'
  | 'peak_harvester';

export interface AchievementStatus {
  id: AchievementId;
  icon: string;
  title: string;
  conditionText: string;
  unlocked: boolean;
}

export function evaluateAchievements(state: GameState): AchievementStatus[] {
  return [
    {
      id: 'first_full_house',
      icon: '🏨',
      title: '客满爆棚',
      conditionText: '单日入住率达到 100%',
      unlocked: state.history.some((h) => h.occ >= 1),
    },
    {
      id: 'commission_buster',
      icon: '🤝',
      title: '摆脱平台',
      conditionText: '单日回头客成交 ≥10 间',
      unlocked: state.history.some((h) => h.memberSold >= 10),
    },
    {
      id: 'pass_day10',
      icon: '🏅',
      title: '合规标杆',
      conditionText: '通过第 10 天质检大考',
      unlocked: state.history.some(
        (h) => h.eventResolution?.eventId === 'milestone_day10_pass',
      ),
    },
    {
      id: 'survive_day15',
      icon: '💪',
      title: '安渡房租劫',
      conditionText: '度过第 15 天交房租且现金 ≥0',
      unlocked: state.history.some((h) => h.day === 15 && h.endingCash >= 0),
    },
    {
      id: 'gourmet_chef',
      icon: '🍽️',
      title: '美食金招牌',
      conditionText: '开设一楼精品西餐厅',
      unlocked: (state.restaurantLevel ?? 0) >= 1,
    },
    {
      id: 'design_landmark',
      icon: '✨',
      title: '颜值出圈',
      conditionText: '完成设计师或顶奢重装',
      unlocked: (state.renovationLevel ?? 0) >= 2,
    },
    {
      id: 'chain_tycoon',
      icon: '🏢',
      title: '连锁起航',
      conditionText: '开出至少 1 家连锁分店',
      unlocked: (state.branchCount ?? 0) >= 1,
    },
    {
      id: 'peak_harvester',
      icon: '💎',
      title: '旺季印钞机',
      conditionText: '单日营业净赚 ≥ ¥10,000',
      unlocked: state.history.some((h) => h.operatingProfit >= 10000),
    },
  ];
}
