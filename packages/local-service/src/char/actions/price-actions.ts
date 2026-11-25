/**
 * cln_get_price_ex: the price table (implementation notes; char/actions/price-table.ts).
 * Sent at sign-in with an empty body and again by the stock scripts when a purchase fails
 * (scripts/unit/unitActions.nut impl_buyUnit: PRICE.update). The table only depends on the
 * game files and tuning, so it is built once.
 */
import type { CharActionHandler } from '../char-action.ts';
import { priceTable, type PriceTableSources } from './price-table.ts';

export function priceEx(sources: PriceTableSources): CharActionHandler {
  const table = priceTable(sources);
  return () => ({ kind: 'data', blk: table });
}
