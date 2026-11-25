/**
 * Redeem codes and offline cheat codes (implementation notes section G; implementation notes section
 * 5.3; local verification). Which codes exist and what they grant is tuning
 * (tuning/redeem-codes.jsonc); the texts shown to the player are built from those values.
 */
import type { BlkBlock } from '@wto/blk';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import { addGjnCents, addGoldenEagles, addSilverLions } from '../profile/profile-currency.ts';
import { extendPremiumAccount, hasEntitlement, recordEntitlementPurchase } from '../profile/profile-entitlements.ts';
import type { CodeReward, PatternCodeTuning, RedeemTuning } from './redeem-tuning.ts';

export type RedeemOutcome =
  | { readonly ok: true; readonly message: LocalizedText }
  | { readonly ok: false; readonly reason: 'INVALID_CODE' | 'ALREADY_REDEEMED'; readonly message: LocalizedText };

export function redeemStoreCode(profile: BlkBlock, rawCode: string, nowFiletime: bigint, tuning: RedeemTuning): RedeemOutcome {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, reason: 'INVALID_CODE', message: { en: 'Enter a redeem code.', zh: '请输入兑换码。' } };

  const fixed = tuning.fixedCodes.get(code);
  if (fixed) return redeemFixedCode(profile, code, fixed, nowFiletime);

  const days = patternAmount(code, tuning.premiumDays, 'D');
  if (days !== undefined) return grant(profile, code, { ...NOTHING, premiumDays: days }, nowFiletime);

  const gjn = patternAmount(code, tuning.gjn, '');
  if (gjn !== undefined) return grant(profile, code, { ...NOTHING, gjnCents: gjn * 100 }, nowFiletime);

  const examples = [...tuning.premiumDays.examples, ...tuning.gjn.examples, ...tuning.fixedCodes.keys()];
  return {
    ok: false,
    reason: 'INVALID_CODE',
    message: { en: `Unknown redeem code. Examples: ${examples.join(', ')}.`, zh: `无效的兑换码。可用示例：${examples.join('、')}。` },
  };
}

/** One line per kind of code, for the store page. */
export function describeRedeemCodes(tuning: RedeemTuning): LocalizedText[] {
  const premiumForm = `${tuning.premiumDays.prefixes[0]}-<N>D`;
  const gjnForm = `${tuning.gjn.prefixes[0]}-<N>`;
  return [
    {
      zh: `高级账户天数：${tuning.premiumDays.examples.join('、')}（或任意 ${premiumForm}，最多 ${tuning.premiumDays.max} 天）`,
      en: `Premium Account days: ${tuning.premiumDays.examples.join(', ')} (or any ${premiumForm}, up to ${tuning.premiumDays.max} days)`,
    },
    {
      zh: `GJN 充值作弊码：${tuning.gjn.examples.join('、')}（或任意 ${gjnForm}，最多 ${tuning.gjn.max.toLocaleString('en-US')}）`,
      en: `GJN cheat code: ${tuning.gjn.examples.join(', ')} (or any ${gjnForm}, up to ${tuning.gjn.max.toLocaleString('en-US')})`,
    },
    ...[...tuning.fixedCodes].map(([code, reward]) => {
      const text = rewardText(reward);
      return { zh: `${code}（每个存档一次）：${text.zh}`, en: `${code} (once per save): ${text.en}` };
    }),
  ];
}

const NOTHING: CodeReward = { premiumDays: 0, goldenEagles: 0, silverLions: 0, gjnCents: 0 };

/** The amount in "<prefix>-<amount><suffix>" when the code has that form and the amount is in range. */
function patternAmount(code: string, pattern: PatternCodeTuning, suffix: string): number | undefined {
  for (const prefix of pattern.prefixes) {
    if (!code.startsWith(`${prefix}-`) || !code.endsWith(suffix)) continue;
    const digits = code.slice(prefix.length + 1, code.length - suffix.length);
    if (!/^\d+$/.test(digits)) continue;
    const amount = Number(digits);
    if (amount >= 1 && amount <= pattern.max) return amount;
  }
  return undefined;
}

function redeemFixedCode(profile: BlkBlock, code: string, reward: CodeReward, nowFiletime: bigint): RedeemOutcome {
  const marker = `wto_redeem_${code.toLowerCase().replace(/-/g, '_')}`;
  if (hasEntitlement(profile, marker, nowFiletime)) {
    return { ok: false, reason: 'ALREADY_REDEEMED', message: { en: `${code} has already been redeemed on this save.`, zh: `当前存档已经用过 ${code}。` } };
  }
  recordEntitlementPurchase(profile, marker);
  return grant(profile, code, reward, nowFiletime);
}

function grant(profile: BlkBlock, code: string, reward: CodeReward, nowFiletime: bigint): RedeemOutcome {
  if (reward.premiumDays) extendPremiumAccount(profile, reward.premiumDays, nowFiletime);
  if (reward.goldenEagles) addGoldenEagles(profile, reward.goldenEagles);
  if (reward.silverLions) addSilverLions(profile, reward.silverLions);
  if (reward.gjnCents) addGjnCents(profile, reward.gjnCents);
  const text = rewardText(reward);
  return { ok: true, message: { en: `Redeemed ${code}: ${text.en}.`, zh: `兑换成功（${code}）：${text.zh}。` } };
}

function rewardText(reward: CodeReward): LocalizedText {
  const parts: LocalizedText[] = [];
  const n = (value: number) => value.toLocaleString('en-US');
  if (reward.premiumDays) parts.push({ zh: `高级账户 +${reward.premiumDays} 天`, en: `+${reward.premiumDays} days of Premium Account` });
  if (reward.goldenEagles) parts.push({ zh: `金鹰 +${n(reward.goldenEagles)}`, en: `+${n(reward.goldenEagles)} Golden Eagles` });
  if (reward.silverLions) parts.push({ zh: `银狮 +${n(reward.silverLions)}`, en: `+${n(reward.silverLions)} Silver Lions` });
  if (reward.gjnCents) parts.push({ zh: `GJN +${gjnText(reward.gjnCents)}`, en: `+${gjnText(reward.gjnCents)} GJN` });
  return { zh: parts.map((part) => part.zh).join('、'), en: parts.map((part) => part.en).join(', ') };
}

/** A GJN amount in hundredths as the player reads it: 100 -> "1", 1299 -> "12.99". */
export function gjnText(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
}
