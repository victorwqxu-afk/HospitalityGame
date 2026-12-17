import { SCENARIOS } from '../data/scenarios';
import { MAX_DAYS } from './constants';
import { getHotelAssetValuation, getTotalRooms } from './expansions';
import type { FinalGrade, FinalReportData, GameState } from './types';

export function buildFinalReport(state: GameState): FinalReportData {
  const daysSurvived = state.history.length;
  const isEndless = Boolean(state.isEndless);
  const quarter = state.quarter ?? 1;
  const boardFireReason = state.boardFireReason ?? null;
  const isVictory =
    !boardFireReason &&
    (state.phase === 'victory' || (daysSurvived >= MAX_DAYS && state.cash >= 0));

  const scenario = SCENARIOS[state.scenarioId ?? 'old_town'];
  const totalOperatingProfit = state.history.reduce((sum, d) => sum + d.operatingProfit, 0);
  const startCash = state.startingCash ?? scenario.initialCash;
  const totalNetProfit = state.cash - startCash;
  const ownerValuation = state.ownerValuation ?? 0;
  const assetValuation = getHotelAssetValuation(state);
  const totalWealth = state.cash + ownerValuation + assetValuation;
  const totalRooms = getTotalRooms(state);
  const renovationLevel = state.renovationLevel ?? 0;
  const restaurantLevel = state.fnbState?.built ? 1 : state.restaurantLevel ?? 0;
  const branchCount =
    (state.branches?.length ?? 0) > 0 ? state.branches.length : state.branchCount ?? 0;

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

  // Scale targets lightly with scenario capacity & ADR baseline
  const scaleFactor = Math.max(
    0.8,
    Math.min(1.85, (scenario.totalRooms * scenario.initialFairPrice) / (30 * 300)),
  );
  const sWealth = Math.round(135000 * scaleFactor);
  const sRevpar = Math.round(scenario.initialFairPrice * 0.92);
  const aWealth = Math.round(85000 * scaleFactor);
  const aRevpar = Math.round(scenario.initialFairPrice * 0.78);
  const bWealth = Math.round(48000 * scaleFactor);
  const cWealth = Math.round(18000 * scaleFactor);

  let grade: FinalGrade;
  let title: string;
  let titleEn: string;
  let subtitle: string;
  let subtitleEn: string;

  if (boardFireReason) {
    grade = 'BANKRUPT';
    if (boardFireReason === 'consecutive_loss') {
      title = '【被董事会解雇】连续亏损失控';
      titleEn = '[Dismissed by Board] Unchecked Loss Streak';
      subtitle = `连续 5 天净利润为负，第 ${state.day} 天遭董事会解职；累计老板身价 ¥${ownerValuation.toLocaleString()} 已封存上榜。`;
      subtitleEn = `5 straight losing nights triggered dismissal on Day ${state.day}. Preserved ¥${ownerValuation.toLocaleString()} Owner Valuation.`;
    } else if (boardFireReason === 'brand_delisted') {
      title = '【被董事会解雇】品牌摘牌危机';
      titleEn = '[Dismissed by Board] Brand Delisted';
      subtitle = `口碑跌破 4.0 或设施低于 50% 连续 3 天触发集团摘牌；累计老板身价 ¥${ownerValuation.toLocaleString()} 已留档。`;
      subtitleEn = `Rating <4.0 or facility <50% for 3 straight days caused delisting. Preserved ¥${ownerValuation.toLocaleString()} Owner Valuation.`;
    } else if (boardFireReason === 'idle_cash_trust_zero') {
      title = '【被董事会解雇】资金低效被免职';
      titleEn = '[Dismissed by Board] Idle Capital Failure';
      subtitle = `账面资金长期闲置触发集团强行调拨且董事会信任归零；累计老板身价 ¥${ownerValuation.toLocaleString()} 已留档。`;
      subtitleEn = `Repeated idle cash sweeps exhausted Board Trust. Preserved ¥${ownerValuation.toLocaleString()} Owner Valuation.`;
    } else {
      title = '【被董事会解雇】GOP 净利率失守';
      titleEn = '[Dismissed by Board] GOP Redline Breach';
      subtitle = `半月 GOP 净利率跌破考核红线且信任归零，第 ${state.day} 天遭解职；已积累老板身价 ¥${ownerValuation.toLocaleString()}。`;
      subtitleEn = `Missed 15-day GOP redline until Board Trust hit 0 on Day ${state.day}. Owner Valuation ¥${ownerValuation.toLocaleString()} preserved.`;
    }
  } else if (!isVictory && state.cash < 0) {
    grade = 'BANKRUPT';
    title = daysSurvived < 15 ? '现金断流创业者' : '黎明前惜败离场';
    titleEn = daysSurvived < 15 ? 'Cash-Crunched Rookie' : 'Fell Before Dawn';
    subtitle = `第 ${state.day} 天资金链断裂（${scenario.name.zh}），门店遗憾停业清算。`;
    subtitleEn = `Cash ran out on Day ${state.day} in ${scenario.name.en}.`;
  } else if (totalWealth >= sWealth && avgRevPAR >= sRevpar && state.rating >= 3.85) {
    grade = 'S';
    title = isEndless ? '跨周期酒店帝国教父' : branchCount > 0 ? '连锁酒店商业大亨' : '城市精品酒店传奇';
    titleEn = isEndless ? 'Endless Inflation Titan' : branchCount > 0 ? 'Hotel Chain Tycoon' : 'Boutique Legend';
    subtitle = isEndless
      ? `挺进第 ${quarter} 季度并累计归集老板身价 ¥${ownerValuation.toLocaleString()}，真正的收益管理宗师！`
      : '精准动态定价搭配直订私域护城河，把公馆做成了超级印钞机！';
    subtitleEn = isEndless
      ? `Conquered Q${quarter} inflation with ¥${ownerValuation.toLocaleString()} Owner Valuation!`
      : 'Mastered dynamic pricing and direct-channel loyalty for peak profitability!';
  } else if (totalWealth >= aWealth && avgRevPAR >= aRevpar) {
    grade = 'A';
    title = '金牌酒店大掌柜';
    titleEn = 'Master General Manager';
    subtitle = '从容迈过刚性账单大关并积累丰厚固定资产，收益表现十分亮眼！';
    subtitleEn = 'Navigated every bill milestone smoothly and built lasting hotel value!';
  } else if (totalWealth >= bWealth) {
    grade = 'B';
    title = '稳健盈利实干店长';
    titleEn = 'Profitable Operator';
    subtitle = '稳稳守住现金流并积累了扎实会员口碑，已是成熟的精品酒店主理人。';
    subtitleEn = 'Protected cash flow and grew loyal regulars across all market cycles.';
  } else if (totalWealth >= cWealth) {
    grade = 'C';
    title = '精打细算守成店主';
    titleEn = 'Scrappy Survivor';
    subtitle = `顶住 ${daysSurvived} 天风浪守住现金流火种，下次可以更果断扩张！`;
    subtitleEn = `Survived ${daysSurvived} days with cash intact—ready for bolder expansion next run!`;
  } else {
    grade = 'D';
    title = '帮房东打工的老板';
    titleEn = 'Working for the Landlord';
    subtitle = '辛苦营业却几乎全在填房租和佣金，下次多攒回头客与设施溢价吧！';
    subtitleEn = 'Scraped by paying rent & commissions—focus on members and fair-rate upgrades next time!';
  }

  const insights: string[] = [];
  const insightsI18n: Array<{ zh: string; en: string }> = [];

  if (isEndless) {
    const lineZh = `无尽征程：存活 ${daysSurvived} 天（第 ${quarter} 季度 · 老板身价 ¥${ownerValuation.toLocaleString()}）。`;
    const lineEn = `Endless Run: Survived ${daysSurvived}d (Q${quarter} · Owner Valuation ¥${ownerValuation.toLocaleString()}).`;
    insights.push(lineZh);
    insightsI18n.push({ zh: lineZh, en: lineEn });
  }

  if (branchCount > 0 || restaurantLevel > 0 || totalRooms > (state.baseTotalRooms ?? 30)) {
    const partsZh: string[] = [];
    const partsEn: string[] = [];
    if (totalRooms > (state.baseTotalRooms ?? 30)) {
      partsZh.push(`扩建至 ${totalRooms} 间房`);
      partsEn.push(`expanded to ${totalRooms} rooms`);
    }
    if (restaurantLevel > 0) {
      partsZh.push('开设西餐厅');
      partsEn.push('opened the bistro');
    }
    if (branchCount > 0) {
      partsZh.push(`连开 ${branchCount} 家分店`);
      partsEn.push(`launched ${branchCount} branch(es)`);
    }
    const lineZh = `规模扩张成效显著：本局${partsZh.join('、')}，固定资产净估值 ¥${assetValuation.toLocaleString()}。`;
    const lineEn = `Scale Growth: ${partsEn.join(', ')}, building ¥${assetValuation.toLocaleString()} net asset value.`;
    insights.push(lineZh);
    insightsI18n.push({ zh: lineZh, en: lineEn });
  }

  if (state.totalCommissionSaved >= 5000) {
    const lineZh = `直订省佣金显威：靠自有会员与直订散客，累计省下 ¥${state.totalCommissionSaved.toLocaleString()} 平台佣金。`;
    const lineEn = `Direct Channel Savings: Saved ¥${state.totalCommissionSaved.toLocaleString()} in OTA commissions via direct bookings.`;
    insights.push(lineZh);
    insightsI18n.push({ zh: lineZh, en: lineEn });
  } else if (peakRevPAR >= scenario.initialFairPrice * 1.15) {
    const lineZh = `巅峰创收时刻：第 ${peakRevPARDay} 天单房收益高达 ¥${peakRevPAR}，旺季提价时机抓得精准！`;
    const lineEn = `Peak Harvest: Hit ¥${peakRevPAR} RevPAR on Day ${peakRevPARDay} with sharp peak pricing!`;
    insights.push(lineZh);
    insightsI18n.push({ zh: lineZh, en: lineEn });
  }

  if (insights.length === 0) {
    const lineZh = '盯紧每周期第 10、20 天刚性账单日留足现金，淡季接团、旺季靠会员与提价快速滚雪球。';
    const lineEn = 'Keep cash reserves ready before Cycle Days 10 & 20, take off-peak groups, and push peak rates.';
    insights.push(lineZh);
    insightsI18n.push({ zh: lineZh, en: lineEn });
  }

  const score = Math.max(
    0,
    Math.round(
      daysSurvived * 320 +
        Math.max(0, totalWealth) * 0.35 +
        avgRevPAR * 16 +
        state.rating * 800,
    ),
  );

  return {
    grade,
    title,
    titleI18n: { zh: title, en: titleEn },
    subtitle,
    subtitleI18n: { zh: subtitle, en: subtitleEn },
    isVictory,
    isEndless,
    quarter,
    daysSurvived,
    endingCash: state.cash,
    ownerValuation,
    assetValuation,
    totalWealth,
    boardFireReason,
    activeEndlessTitles: [...(state.activeEndlessTitles ?? [])],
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
    insightsI18n: insightsI18n.slice(0, 3),
    score,
  };
}
