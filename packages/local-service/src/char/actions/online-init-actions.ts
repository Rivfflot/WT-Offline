/**
 * Char actions of the online initialisation after sign-in, up to the profile
 *.
 */
import { emptyBlock } from '@wto/blk';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharAnswer } from '../char-answers.ts';
import type { CharActionContext, CharActionHandler } from '../char-action.ts';

/**
 * cln_get_initial_meta: server-side metadata the client reads in GameSaveData's initial-meta
 * handling (aces.exe 0xeb5f60). binaryDataMetainfo lists server-side binary files the client
 * must fetch and compare by hash; the local service has none, so the list is empty and no
 * downloads follow.
 */
export function initialMeta(): CharActionHandler {
  return () => {
    const meta = emptyBlock();
    meta.blocks.push(emptyBlock('binaryDataMetainfo'), emptyBlock('generalBlkMeta'));
    return { kind: 'data', blk: meta };
  };
}

/** cln_legacy_get_userdata: the whole profile (ClientEconomicState::loadOnline, aces.exe 0x2a23b0). */
export function legacyUserData(profiles: PlayerProfiles): CharActionHandler {
  return (context) => withUser(context, (userId) => ({ kind: 'data', blk: profiles.profileOf(userId) }));
}

function withUser(context: CharActionContext, run: (userId: string) => CharAnswer): CharAnswer {
  return context.userId ? run(context.userId) : { kind: 'error', code: 'AUTH_REQ_ERROR' };
}
