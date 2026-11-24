/** Resolving the player a char request is for (the uidhint header, implementation notes). */
import type { Account, AccountStore } from '../../accounts/account-store.ts';
import type { CharAnswer } from '../char-answers.ts';
import type { CharActionContext } from '../char-action.ts';

/** Run the handler for the request's account; an unknown or missing user id is an authorisation error. */
export function withAccount(context: CharActionContext, accounts: AccountStore, run: (account: Account) => CharAnswer): CharAnswer {
  const account = context.userId === undefined ? undefined : accounts.byUserId(context.userId);
  return account ? run(account) : { kind: 'error', code: 'AUTH_REQ_ERROR' };
}
