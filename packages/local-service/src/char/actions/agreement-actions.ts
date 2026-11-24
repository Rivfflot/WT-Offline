/**
 * The player's acceptance of the end-user licence agreement.
 *
 * The client keeps the accepted version in its save object (offset 0xe970, read by the
 * script function getAgreedEulaVersion at aces.exe 2.61.0.37 0x1c3e580) and fills it from
 * exactly two places:
 * - the profile's top-level int eulaVersionAccepted, when a profile is loaded (0x917870,
 *   called by the profile serializer 0x917740);
 * - the answer to cln_accept_eula: GameSaveData::onAsyncEconTransComplete (0xeb5f60) reads
 *   eulaVersionAccepted and ndaVersionAccepted from the answer's top level when the job
 *   (type 12) succeeds (0xeb79bd..0xeb7a05).
 * The stock login script (scripts/login/loginpseudothreadsconfig.nut) waits until the
 * accepted version reaches the current one, so the acceptance has to be stored in the save
 * and sent back.
 */
import { emptyBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';

const EULA_VERSION = 'eulaVersionAccepted';
const NDA_VERSION = 'ndaVersionAccepted';

/**
 * The only sender is the script function setAgreedEulaVersion (0x1c3e560), which always
 * passes agreement type 0 (the EULA) to the request builder 0x298ea0; the body is
 * {version:i, type:i}. Other types have no sender in 2.61.0.37 and are refused.
 */
const EULA_AGREEMENT_TYPE = 0;

/** cln_accept_eula: store the accepted EULA version and answer with the accepted versions. */
export function acceptEula(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const version = intParam(context.payload, 'version');
    const type = intParam(context.payload, 'type');
    if (version === undefined || type !== EULA_AGREEMENT_TYPE) return { kind: 'error', code: 'BAD_PARAMS' };

    const profile = profiles.update(account.userId, (saved) => {
      setParam(saved, EULA_VERSION, { type: 'int', value: version });
    });
    return { kind: 'data', blk: acceptedVersions(profile) };
  });
}

/** Both versions, because the client overwrites both from the answer (a missing one reads as 0). */
function acceptedVersions(profile: BlkBlock): BlkBlock {
  const answer = emptyBlock();
  setParam(answer, EULA_VERSION, { type: 'int', value: intParam(profile, EULA_VERSION) ?? 0 });
  setParam(answer, NDA_VERSION, { type: 'int', value: intParam(profile, NDA_VERSION) ?? 0 });
  return answer;
}

function intParam(block: BlkBlock | undefined, name: string): number | undefined {
  const value = block ? findParam(block, name)?.value : undefined;
  return value?.type === 'int' ? value.value : undefined;
}
