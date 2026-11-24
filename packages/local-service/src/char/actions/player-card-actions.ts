/**
 * Player card actions. cln_select_title and cln_save_pilot_appearance
 * are sent with char_send_blk (job type 13) and answer the whole profile; cln_get_users_terse_info
 * (scripts user/usersInfoManager.nut, charRequestBlk) answers one block per requested user:
 *   request  usersList:t="<uid>;<uid>"
 *   answer   <uid>{ nick:t pilotIcon:t pilotId:t title:t clanTag:t clanName:t background:t frame:t }
 *            or <uid>{ failed:b=yes } for unknown users
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { chooseTitle, saveAppearance } from '../../player-card/player-card-rules.ts';
import { appearance, chosenTitle } from '../../profile/profile-appearance.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';
import { withAccount } from './account-context.ts';

export function selectTitleAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const title = stringParam(payload, 'name');
    if (title === undefined) return undefined;
    return (profile) => chooseTitle(profile, title);
  });
}

export function savePilotAppearanceAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const choices = payload.params.flatMap((param) => param.value.type === 'string' ? [{ field: param.name, image: param.value.value }] : []);
    return (profile) => saveAppearance(profile, choices);
  });
}

export function usersTerseInfoAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return (context) => withAccount(context, accounts, () => {
    const list = context.payload ? stringParam(context.payload, 'usersList') : undefined;
    if (list === undefined) return { kind: 'error', code: 'BAD_PARAMS' };
    const blocks = list.split(';').filter((uid) => uid !== '').map((uid): BlkBlock => {
      const account = accounts.byUserId(uid);
      if (!account) return { name: uid, params: [{ name: 'failed', value: { type: 'bool', value: true } }], blocks: [] };
      const profile = profiles.profileOf(account.userId);
      const looks = appearance(profile);
      const fields: [string, string][] = [
        ['nick', account.nick], ['pilotIcon', looks.pilotIcon ?? ''], ['title', chosenTitle(profile)],
        ['background', looks.background ?? ''], ['frame', looks.frame ?? ''],
      ];
      return { name: uid, params: fields.map(([name, value]): BlkParam => ({ name, value: { type: 'string', value } })), blocks: [] };
    });
    return { kind: 'data', blk: { name: '', params: [], blocks } };
  });
}
