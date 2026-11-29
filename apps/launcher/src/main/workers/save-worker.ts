import type { MessageEvent } from 'electron';
import { AccountStore, editSaveCurrencies, listSaveSummaries, readSaveDetails } from '@wto/server';
import type { SaveTask, SaveReply } from './save-protocol.ts';

function execute(task: SaveTask): SaveReply {
  switch (task.operation) {
    case 'list':
      return { ok: true, result: listSaveSummaries(task.dataFolder) };
    case 'details': {
      const result = readSaveDetails(task.dataFolder, task.userId);
      return result ? { ok: true, result } : { ok: false, error: 'save_not_found' };
    }
    case 'edit':
      return editSaveCurrencies(task, task.userId, task.values)
        ? { ok: true, result: null } : { ok: false, error: 'save_not_found' };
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
    reply = { ok: false, error: 'save_operation_failed' };
  }
  process.parentPort.postMessage(reply);
});
