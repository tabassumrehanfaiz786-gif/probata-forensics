import type { Scenario } from './types';

export interface Hypothesis { id: string; title: string; status: 'compatible' | 'inconclusive'; observations: string[]; missing: string[]; refs: string[] }
export const MAR13_SOURCE = 'https://www.legislation.gov.uk/eur/2014/596/article/13';
/** Descriptive checks only: compatibility does not establish a defence or exclude manipulation. */
export function evaluateAlternatives(s: Scenario): Hypothesis[] {
  const trades = [...s.trades].sort((a,b) => a.ts-b.ts);
  const intervals = trades.slice(1).map((t,i) => t.ts-(trades[i]?.ts ?? t.ts));
  const mean = intervals.length ? intervals.reduce((a,b)=>a+b,0)/intervals.length : 0;
  const cv = mean > 0 ? Math.sqrt(intervals.reduce((a,b)=>a+(b-mean)**2,0)/intervals.length)/mean : null;
  const sizes = trades.map(t=>t.size);
  const avg = sizes.length ? sizes.reduce((a,b)=>a+b,0)/sizes.length : 0;
  const sizeCv = avg > 0 ? Math.sqrt(sizes.reduce((a,b)=>a+(b-avg)**2,0)/sizes.length)/avg : null;
  const regular = trades.length >= 20 && cv !== null && sizeCv !== null && cv <= .25 && sizeCv <= .25;
  const bids = s.orders.filter(o=>o.action==='place' && o.side==='bid').length;
  const asks = s.orders.filter(o=>o.action==='place' && o.side==='ask').length;
  const twoSided = bids > 0 && asks > 0;
  return [
    {id:'hedging',title:'Cross-venue delta hedging',status:'inconclusive',observations:[`${trades.length} executions in this venue; no linked external positions supplied.`],missing:['Matched external-venue executions with beneficial-owner linkage','Derivatives positions, Greeks and contemporaneous hedge mandate'],refs:trades.slice(0,3).map(t=>t.ref)},
    {id:'execution',title:'Scheduled TWAP / VWAP execution',status:regular?'compatible':'inconclusive',observations:[`Interarrival coefficient of variation: ${cv === null ? 'unavailable' : cv.toFixed(3)}. Size coefficient of variation: ${sizeCv === null ? 'unavailable' : sizeCv.toFixed(3)}.`,regular?'Regular intervals and sizes are compatible with scheduled execution.':'Observed tape does not establish a scheduled-execution rationale; irregularity does not exclude adaptive execution.'],missing:['Parent order, execution schedule and algorithm configuration','Market-volume series for a VWAP comparison'],refs:trades.slice(0,3).map(t=>t.ref)},
    {id:'market-making',title:'Two-sided market making',status:twoSided?'compatible':'inconclusive',observations:[`${bids} bid placements and ${asks} ask placements.`,twoSided?'Two-sided quoting is compatible with liquidity provision; it is not a safe harbour.':'No two-sided order record available; public trade prints cannot establish quoting behaviour.'],missing:['Inventory history and order-level execution/cancellation logs','Fee schedule, quoting mandate and adverse-selection measurements'],refs:s.orders.filter(o=>o.action==='place').slice(0,3).map(o=>o.id)},
  ];
}
