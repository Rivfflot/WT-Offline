/**
 * Player card actions. cln_select_title and cln_save_pilot_appearance
 * are sent with char_send_blk (job type 13) and answer the whole profile; cln_get_users_terse_info
 * (scripts user/usersInfoManager.nut, charRequestBlk) answers one block per requested user:
 *   request  usersList="<uid>;<uid>", sent as a request header (char-action.ts headerParam)
 *   answer   <uid>{ nick:t pilotIcon:t pilotId:t title:t clanTag:t clanName:t background:t frame:t
 *                   shcType:t showcase{...} }
 *            or <uid>{ failed:b=yes } for unknown users
 * cln_save_profile_showcase (scripts user/profileShowcase.nut saveShowcase, charSendBlk): one
 * showcase type and its choices, answered with the whole profile; cln_get_showcases (scripts
 * user/profileShowcasesData.nut, charRequestBlk): every saved showcase (showcase-rules.ts).
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { Account, AccountStore } from '../../accounts/account-store.ts';
import type { ClanStore } from '../../clans/clan-store.ts';
import type { ClanMemberRecord, ClanRecord } from '../../clans/clan-types.ts';
import { chooseTitle, saveAppearance } from '../../player-card/player-card-rules.ts';
import { currentShowcaseView, saveShowcase, showcasesAnswer } from '../../player-card/showcase-rules.ts';
import { appearance, chosenTitle } from '../../profile/profile-appearance.ts';
import { clanMembershipOf } from '../../profile/profile-clan.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { TechTree } from '../../research/tech-tree.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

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

export function saveShowcaseAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => (profile) => saveShowcase(profile, payload));
}

export function showcasesAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) =>
    ({ kind: 'data', blk: showcasesAnswer(profiles.profileOf(account.userId), rules.techTree) }));
}

export function usersTerseInfoAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules, clans?: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, () => {
    const list = (context.payload ? stringParam(context.payload, 'usersList') : undefined) ?? context.headerParam('usersList');
    if (list === undefined) return { kind: 'error', code: 'BAD_PARAMS' };
    const blocks = list.split(';').filter((uid) => uid !== '').map((uid): BlkBlock => {
      const account = accounts.byUserId(uid);
      if (account) return accountTerseInfoBlk(uid, account, profiles, rules.techTree, clans);
      const npc = clans?.npcMemberByUid(uid);
      if (npc) return npcTerseInfoBlk(uid, npc.clan, npc.member);
      return { name: uid, params: [{ name: 'failed', value: { type: 'bool', value: true } }], blocks: [] };
    });
    return { kind: 'data', blk: { name: '', params: [], blocks } };
  });
}

function accountTerseInfoBlk(
  uid: string,
  account: Account,
  profiles: PlayerProfiles,
  techTree: TechTree,
  clans?: ClanStore,
): BlkBlock {
  const profile = profiles.profileOf(account.userId);
  clans?.syncProfile(profile, account);
  const clanInfo = clanMembershipOf(profile);
  const inClan = clanInfo.clanId !== '-1';
  const looks = appearance(profile);
  const { type, showcase } = currentShowcaseView(profile, techTree);
  const fields: ReadonlyArray<readonly [string, string]> = [
    ['nick', account.nick],
    ['pilotIcon', looks.pilotIcon ?? ''],
    ['title', chosenTitle(profile)],
    ['clanTag', inClan ? clanInfo.clanTag : ''],
    ['clanName', inClan ? clanInfo.clanName : ''],
    ['background', looks.background ?? ''],
    ['frame', looks.frame ?? ''],
    ['shcType', type],
  ];
  return { name: uid, params: toStringParams(fields), blocks: [showcase] };
}

function npcTerseInfoBlk(uid: string, clan: ClanRecord, member: ClanMemberRecord): BlkBlock {
  const fields: ReadonlyArray<readonly [string, string]> = [
    ['nick', member.nick],
    ['pilotIcon', member.npcPilotIcon ?? 'cardicon_default'],
    ['title', member.npcTitle ?? ''],
    ['clanTag', clan.tag],
    ['clanName', clan.name],
    ['background', ''],
    ['frame', member.npcFrame ?? ''],
    ['shcType', member.npcShowcaseUnit ? 'favorite_unit' : 'none'],
  ];
  const showcase: BlkBlock = member.npcShowcaseUnit
    ? { name: 'showcase', params: [{ name: 'unit', value: { type: 'string', value: member.npcShowcaseUnit } }], blocks: [] }
    : { name: 'showcase', params: [], blocks: [] };
  return { name: uid, params: toStringParams(fields), blocks: [showcase] };
}

function toStringParams(fields: ReadonlyArray<readonly [string, string]>): BlkParam[] {
  return fields.map(([name, value]) => ({ name, value: { type: 'string', value } }));
}
