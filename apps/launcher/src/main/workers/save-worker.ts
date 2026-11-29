import type { MessageEvent } from 'electron';
import { AccountStore, editSaveAccount, editSaveCurrencies, editSaveResearch, importOfficialBackup, listSaveSummaries, prepareTransferredProfile, previewOfficialBackup, readSaveDetails, readSaveResearch } from '@wto/server';
import type { SaveTask, SaveReply } from './save-protocol.ts';

function execute(task: SaveTask): SaveReply {
  switch (task.operation) {
    case 'list':
      return { ok: true, result: listSaveSummaries(task.dataFolder) };
    case 'details': {
      const result = readSaveDetails(task.dataFolder, task.userId);
      return result ? { ok: true, result } : { ok: false, error: 'save_not_found' };
    }
    case 'editAccount': {
      const status = editSaveAccount(task, task.userId, task.edits);
      if (status === 'updated') return { ok: true, result: null };
      return { ok: false, error: status === 'invalid-nick' ? 'save_nick_invalid' : 'save_not_found' };
    }
    case 'edit':
      return editSaveCurrencies(task, task.userId, task.values)
        ? { ok: true, result: null } : { ok: false, error: 'save_not_found' };
    case 'previewOfficial':
      return { ok: true, result: previewOfficialBackup(task, task.paths, task.includeUsedVehicles) };
    case 'importOfficial':
      return { ok: true, result: importOfficialBackup(task, task.userId, task.paths, task.options) };
    case 'readResearch': {
      const result = readSaveResearch(task, task.userId, task.branch);
      return result ? { ok: true, result } : { ok: false, error: 'save_not_found' };
    }
    case 'editResearch': {
      const result = editSaveResearch(task, task.userId, task.branch, task.action);
      return result ? { ok: true, result } : { ok: false, error: 'save_operation_failed' };
    }
    case 'remove':
      return new AccountStore(task.dataFolder).remove(task.userId)
        ? { ok: true, result: null } : { ok: false, error: 'save_not_found' };
    case 'filter':
      return { ok: true, result: prepareTransferredProfile(task, task.profile, task.filter) };
    case 'create': {
      const result = new AccountStore(task.dataFolder).register(task.login, task.password, task.nick);
      switch (result.kind) {
        case 'registered': return { ok: true, result: { userId: result.account.userId } };
        case 'invalid-login': return { ok: false, error: 'save_login_invalid' };
        case 'invalid-password': return { ok: false, error: 'save_password_invalid' };
        case 'invalid-nick': return { ok: false, error: 'save_nick_invalid' };
        case 'already-registered': return { ok: false, error: 'save_login_exists' };
      }
    }
  }
}

process.parentPort.once('message', (event: MessageEvent) => {
  let reply: SaveReply;
  try {
    reply = execute(event.data as SaveTask);
  } catch (error) {
    console.error('[saves] the save operation failed:', error);
    const { operation } = event.data as SaveTask;
    reply = { ok: false, error: operation === 'previewOfficial' || operation === 'importOfficial' ? 'save_official_invalid' : 'save_operation_failed' };
  }
  process.parentPort.postMessage(reply);
});
