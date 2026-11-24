/**
 * cln_get_price_ex: the price table (implementation notes; src/research/price-table.ts).
 * Sent at sign-in with an empty body and again by the stock scripts when a purchase fails
 * (scripts/unit/unitActions.nut impl_buyUnit: PRICE.update). The table only depends on the
 * game files, so it is built once.
 */
import type { CharActionHandler } from '../char-action.ts';
import { priceTable } from '../../research/price-table.ts';
import type { ResearchRules } from '../../research/research-rules.ts';

export function priceEx(rules: ResearchRules): CharActionHandler {
  const table = priceTable(rules.techTree, rules.equipment, rules.decor, rules.crew, rules.unlocks);
  return () => ({ kind: 'data', blk: table });
}
