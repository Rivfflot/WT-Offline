/**
 * Local accounts behind the login service (implementation notes, "本地账号").
 *
 * Signing in with a login name that does not exist yet registers it with the password given;
 * later sign-ins must use the same password. Accounts are kept in <data>/accounts.json.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileAtomic } from '../storage/atomic-file.ts';
import { hashPassword, verifyPassword } from './password.ts';

export interface Account {
  /** What the player types into the login window; matched without regard to case. */
  readonly login: string;
  /** Decimal user id, as the login service and the char service exchange it. */
  readonly userId: string;
  readonly nick: string;
  readonly passwordHash: string;
  readonly created: string;
}

export type SignInResult =
  | { readonly kind: 'signed-in'; readonly account: Account; readonly registered: boolean }
  | { readonly kind: 'wrong-password' };

interface AccountFile {
  formatVersion: 1;
  nextUserId: number;
  accounts: Account[];
}

const FIRST_USER_ID = 100000001;
const NICK_MAX_LENGTH = 16;

export class AccountStore {
  readonly #path: string;
  #file: AccountFile;
  #lastSignedInUserId: string | undefined;

  constructor(dataFolder: string) {
    this.#path = join(dataFolder, 'accounts.json');
    this.#file = existsSync(this.#path) ? readAccountFile(this.#path) : { formatVersion: 1, nextUserId: FIRST_USER_ID, accounts: [] };
  }

  signIn(login: string, password: string): SignInResult {
    const existing = this.#find(login);
    if (existing) {
      if (!verifyPassword(password, existing.passwordHash)) return { kind: 'wrong-password' };
      this.#lastSignedInUserId = existing.userId;
      return { kind: 'signed-in', account: existing, registered: false };
    }

    const userId = String(this.#file.nextUserId);
    const account: Account = { login, userId, nick: nickFromLogin(login, userId), passwordHash: hashPassword(password), created: new Date().toISOString() };
    this.#file = { ...this.#file, nextUserId: this.#file.nextUserId + 1, accounts: [...this.#file.accounts, account] };
    writeFileAtomic(this.#path, JSON.stringify(this.#file, null, 2));
    this.#lastSignedInUserId = account.userId;
    return { kind: 'signed-in', account, registered: true };
  }

  all(): readonly Account[] {
    return this.#file.accounts;
  }

  /** User id of the account that signed in most recently, or the newest account when none signed in yet. */
  activeAccount(): Account | undefined {
    if (this.#lastSignedInUserId !== undefined) {
      const active = this.byUserId(this.#lastSignedInUserId);
      if (active) return active;
    }
    return this.#file.accounts[this.#file.accounts.length - 1];
  }

  byUserId(userId: string): Account | undefined {
    return this.#file.accounts.find((account) => account.userId === userId);
  }

  /** The account with this login, compared without regard to case. */
  byLogin(login: string): Account | undefined {
    return this.#find(login);
  }

  #find(login: string): Account | undefined {
    const key = login.toLowerCase();
    return this.#file.accounts.find((account) => account.login.toLowerCase() === key);
  }
}

function readAccountFile(path: string): AccountFile {
  const file = JSON.parse(readFileSync(path, 'utf8')) as AccountFile;
  if (file.formatVersion !== 1) throw new Error(`${path}: unsupported account file version ${String(file.formatVersion)}`);
  return file;
}

/** A login is often an e-mail address; the nick is its readable part. */
function nickFromLogin(login: string, userId: string): string {
  const local = login.split('@')[0] ?? '';
  const cleaned = local.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, NICK_MAX_LENGTH);
  return cleaned || `Player${userId}`;
}
