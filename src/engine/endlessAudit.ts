import {
  ENDLESS_V2_BALANCE,
  getScaledWorkingCapitalCushion,
} from '../data/endlessV2';
import type { GameState, QuarterAuditReport } from './types';

export function computeQuarterAudit(
  state: Pick<GameState, 'cash' | 'quarterlyNetProfit' | 'ownerValuation'> &
    Partial<
      Pick<GameState, 'quarterlyCapExSpent' | 'baseFcPerDay' | 'baseTotalRooms' | 'scenarioId' | 'inflationMultiplier'>
    >,
  completedQuarter: number,
  nextQuarter: number,
  nextDay: number,
): QuarterAuditReport {
  const cashBeforeAudit = Math.round(Number.isFinite(state.cash) ? state.cash : 0);
  const quarterlyNetProfit = Math.round(
    Number.isFinite(state.quarterlyNetProfit) ? state.quarterlyNetProfit : 0,
  );
  const quarterlyCapExSpent = Math.max(
    0,
    Math.round(Number.isFinite(state.quarterlyCapExSpent) ? state.quarterlyCapExSpent ?? 0 : 0),
  );
  const capExTaxDeduction = Math.floor(quarterlyCapExSpent * 0.5);
  const taxableProfit = Math.max(0, quarterlyNetProfit - capExTaxDeduction);

  const rawTax = Math.max(
    0,
    Math.floor(taxableProfit * ENDLESS_V2_BALANCE.corporateTaxRate),
  );
  const currentDailyFc = Math.round(
    (state.baseFcPerDay ?? 3200) * (state.inflationMultiplier ?? 1),
  );
  const dynamicFloor = Math.max(ENDLESS_V2_BALANCE.minPostTaxCashFloor, currentDailyFc * 5);

  const maxPayableTax = Math.max(0, Math.floor(cashBeforeAudit - dynamicFloor));
  const corporateTax =
    cashBeforeAudit >= rawTax + dynamicFloor
      ? rawTax
      : Math.min(rawTax, maxPayableTax);

  const cashAfterTax = Math.round(cashBeforeAudit - corporateTax);
  const workingCapitalCushion = getScaledWorkingCapitalCushion(state);
  const excess = Math.max(0, cashAfterTax - workingCapitalCushion);
  const distributionToOwner = Math.floor(excess * ENDLESS_V2_BALANCE.profitDistributionRate);
  const retainedCash = Math.round(cashAfterTax - distributionToOwner);
  const ownerValuationBefore = Math.round(
    Number.isFinite(state.ownerValuation) ? state.ownerValuation : 0,
  );
  const ownerValuationAfter = ownerValuationBefore + distributionToOwner;

  return {
    completedQuarter,
    nextQuarter,
    nextDay,
    quarterlyNetProfit,
    quarterlyCapExSpent,
    capExTaxDeduction,
    taxableProfit,
    cashBeforeAudit,
    corporateTax,
    cashAfterTax,
    workingCapitalCushion,
    distributionToOwner,
    retainedCash,
    ownerValuationBefore,
    ownerValuationAfter,
  };
}
