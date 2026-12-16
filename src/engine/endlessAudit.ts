import { ENDLESS_V2_BALANCE } from '../data/endlessV2';
import type { GameState, QuarterAuditReport } from './types';

export function computeQuarterAudit(
  state: Pick<GameState, 'cash' | 'quarterlyNetProfit' | 'ownerValuation'>,
  completedQuarter: number,
  nextQuarter: number,
  nextDay: number,
): QuarterAuditReport {
  const cashBeforeAudit = Math.round(Number.isFinite(state.cash) ? state.cash : 0);
  const quarterlyNetProfit = Math.round(
    Number.isFinite(state.quarterlyNetProfit) ? state.quarterlyNetProfit : 0,
  );
  const rawTax = Math.max(
    0,
    Math.floor(quarterlyNetProfit * ENDLESS_V2_BALANCE.corporateTaxRate),
  );
  const maxPayableTax = Math.max(
    0,
    Math.floor(cashBeforeAudit - ENDLESS_V2_BALANCE.minPostTaxCashFloor),
  );
  const corporateTax =
    cashBeforeAudit >= rawTax + ENDLESS_V2_BALANCE.minPostTaxCashFloor
      ? rawTax
      : Math.min(rawTax, maxPayableTax);

  const cashAfterTax = Math.round(cashBeforeAudit - corporateTax);
  const workingCapitalCushion = ENDLESS_V2_BALANCE.workingCapitalCushion;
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
