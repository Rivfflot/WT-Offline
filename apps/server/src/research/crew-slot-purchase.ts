/**
 * Buying a crew slot (cln_buy_slot, implementation notes).
 *
 * The price of a country's next slot is config/rank.blk crew_slots slot<N>, N being the
 * number of crews the country has, as the client shows it (get_crew_slot_cost, aces.exe
 * 2.61.0.37 0x90eaa0). Without a slot<N> there is nothing more to buy. The new crew is empty
 * and numbered after every existing crew.
 */
import type { BlkBlock } from '@wto/blk';
import { addCrew, crewCountOf } from '../profile/profile-crews.ts';
import { canAfford, pay } from '../profile/profile-currency.ts';
import type { ResearchRules } from './research-rules.ts';
import { ACCEPTED, refused, type RuleOutcome } from './rule-outcome.ts';

export function buyCrewSlot(profile: BlkBlock, rules: ResearchRules, country: string): RuleOutcome {
  if (!rules.techTree.hasCountry(country)) return refused('BAD_PARAMS');
  const price = rules.crewSlotPrices[crewCountOf(profile, country)];
  if (!price) return refused('NOT_AVAILABLE');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  addCrew(profile, country);
  return ACCEPTED;
}
