import { getDifficultyConfig, MAX_DAYS } from './constants';
import { getHotelAssetValuation, getTotalRooms } from './expansions';
import type { FinalGrade, FinalReportData, GameState } from './types';

export function buildFinalReport(state: GameState): FinalReportData {
  const daysSurvived = state.history.length;
  const isVictory = state.phase === 'victory' || (daysSurvived >= MAX_DAYS && state.cash >= 0);

  const totalOperatingProfit = state.history.reduce((sum, d) => sum + d.operatingProfit, 0);
  const totalNetProfit = state.cash - getDifficultyConfig(state.difficulty).startCash;
  const assetValuation = getHotelAssetValuation(state);
  const totalWealth = state.cash + assetValuation;
  const totalRooms = getTotalRooms(state);
  const renovationLevel = state.renovationLevel ?? 0;
  const restaurantLevel = state.restaurantLevel ?? 0;
  const branchCount = state.branchCount ?? 0;

  const avgOcc =
    daysSurvived > 0
      ? state.history.reduce((sum, d) => sum + d.occ, 0) / daysSurvived
      : 0;
  const avgRevPAR =
    daysSurvived > 0
      ? Math.round(state.history.reduce((sum, d) => sum + d.revPAR, 0) / daysSurvived)
      : 0;

  let peakRevPAR = 0;
  let peakRevPARDay = 1;
  for (const h of state.history) {
    if (h.revPAR > peakRevPAR) {
      peakRevPAR = h.revPAR;
      peakRevPARDay = h.day;
    }
  }

  let grade: FinalGrade;
  let title: string;
  let subtitle: string;

  if (!isVictory || state.cash < 0) {
    grade = 'BANKRUPT';
    title = daysSurvived < 15 ? '现金断流创业者' : '黎明前惜败离场';
    subtitle = `未能撑过第 ${Math.min(MAX_DAYS, state.day)} 天资产大考，栖梧公馆遗憾挂牌转让。`;
  } else if (totalWealth >= 150000 && avgRevPAR >= 330 && state.rating >= 4.0) {
    grade = 'S';
    title = branchCount > 0 ? '连锁酒店商业大亨' : '城市精品酒店传奇';
    subtitle = '旺季精准提价、黄金周果断留房给回头客，把老店做成了城市印钞机！';
  } else if (totalWealth >= 102000 && avgRevPAR >= 275) {
    grade = 'A';
    title = '金牌酒店大掌柜';
    subtitle = '装修翻新与回头客齐头并进，从容迈过半月房租大关并收获丰厚资产！';
  } else if (totalWealth >= 58000) {
    grade = 'B';
    title = '稳健盈利实干店长';
    subtitle = '稳稳守住现金流并积累了不错口碑，已是成熟的城市精品酒店主理人。';
  } else if (totalWealth >= 24000) {
    grade = 'C';
    title = '精打细算守成店主';
    subtitle = '顶住 30 天风浪顺利通关，虽未大举扩张，但成功守住了门店火种。';
  } else {
    grade = 'D';
    title = '帮平台打工的老板';
    subtitle = '忙活一整个月几乎全在交房租和平台抽成，下次记得多攒点回头客！';
  }

  const insights: string[] = [];

  if (branchCount > 0 || restaurantLevel > 0 || totalRooms > 30) {
    const parts: string[] = [];
    if (totalRooms > 30) parts.push(`扩建至 ${totalRooms} 间房`);
    if (restaurantLevel > 0) parts.push('开设了西餐厅');
    if (branchCount > 0) parts.push(`连开 ${branchCount} 家分店`);
    insights.push(`规模扩张成效显著：本月${parts.join('、')}，门店固定资产估值达到 ¥${assetValuation.toLocaleString()}。`);
  }

  if (state.totalCommissionSaved >= 5000) {
    insights.push(
      `留房给回头客很划算：靠免抽成直接订房，累计省下 ¥${state.totalCommissionSaved.toLocaleString()} 平台费用。`,
    );
  } else if (state.totalCommissionPaid >= 10000) {
    insights.push(
      `平台依赖偏高：本月向订房平台缴纳高达 ¥${state.totalCommissionPaid.toLocaleString()} 抽成，下次早点发优惠券攒回头客！`,
    );
  }

  const turnedAwayTotal = state.history.reduce((s, d) => s + d.memberTurnedAway, 0);
  if (turnedAwayTotal >= 15) {
    insights.push(
      `客源浪费提醒：全月共有 ${turnedAwayTotal} 位免抽成回头客因满房被迫拒单，旺季记得少放点房给平台！`,
    );
  } else if (peakRevPAR >= 400) {
    insights.push(
      `巅峰创收时刻：第 ${peakRevPARDay} 天单房平均收益高达 ¥${peakRevPAR}，旺季提价非常有魄力！`,
    );
  }

  if (insights.length === 0) {
    insights.push('盯紧第 10 天卫生质检和第 15 天房租大关，淡季接团、旺季留房给老客与开西餐厅都能快速滚雪球。');
  }

  const score = Math.max(
    0,
    Math.round(
      daysSurvived * 300 +
        Math.max(0, totalWealth) * 0.35 +
        avgRevPAR * 16 +
        state.rating * 800,
    ),
  );

  return {
    grade,
    title,
    subtitle,
    isVictory,
    daysSurvived,
    endingCash: state.cash,
    assetValuation,
    totalWealth,
    totalRooms,
    renovationLevel,
    restaurantLevel,
    branchCount,
    totalOperatingProfit,
    totalNetProfit,
    avgOcc,
    avgRevPAR,
    peakRevPAR,
    peakRevPARDay,
    totalCommissionPaid: state.totalCommissionPaid,
    totalCommissionSaved: state.totalCommissionSaved,
    endingRating: state.rating,
    endingMemberPool: state.memberPool,
    ownedUpgradesCount: state.ownedUpgrades.length,
    adsWatchedCount: state.adsWatchedCount,
    insights: insights.slice(0, 3),
    score,
  };
}
