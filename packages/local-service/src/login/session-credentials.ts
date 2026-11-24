/**
 * The session credentials a successful sign-in hands to the game: a session token and a JWT.
 * Nothing local checks them (the char service identifies the player by the uidhint header);
 * they only have to be well-formed for the game's own use.
 */
import { createHmac, randomBytes } from 'node:crypto';
import type { Account } from '../accounts/account-store.ts';

/** Seconds a session stays valid; long enough that the game never has to renew it. */
const SESSION_LIFETIME_SECONDS = 365 * 24 * 60 * 60;
const signingKey = randomBytes(32);

export interface SessionCredentials {
  readonly token: string;
  readonly jwt: string;
  /** Unix time in seconds. */
  readonly expires: number;
}

export function issueCredentials(account: Account): SessionCredentials {
  const issued = Math.floor(Date.now() / 1000);
  const expires = issued + SESSION_LIFETIME_SECONDS;
  return { token: randomBytes(16).toString('hex'), jwt: jwt({ uid: account.userId, nick: account.nick, iat: issued, exp: expires }), expires };
}

function jwt(claims: object): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify(claims));
  const signature = createHmac('sha256', signingKey).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function base64Url(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64url');
}
