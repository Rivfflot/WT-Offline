/**
 * Protocol-layer JSON encoders and parsers for `inventory-proxy` (`GetInventory`,
 * `ExchangeItems`) and `cln_inventory_exchange_items`.
 */
import type { BlkBlock } from '@wto/blk';
import { externalInventoryItems, type StoredExternalItem } from '../profile/profile-external-inventory.ts';
import type { ExchangeItemDelta } from './inventory-rules.ts';
import type { InventoryItemJson } from './itemdef-types.ts';

export interface ExchangeMaterialInput {
  readonly itemid: string;
  /** Present in the object form. The native tuple identifies the stack by itemid. */
  readonly itemdefid?: number;
  readonly quantity: number;
}

export interface ParsedExchangeRequest {
  readonly outputItemDefId: number;
  readonly quantity: number;
  readonly materials: readonly ExchangeMaterialInput[];
}

export function toInventoryJsonList(profile: BlkBlock, accountId: string): InventoryItemJson[] {
  return externalInventoryItems(profile).map((item) => toInventoryJson(item, accountId));
}

export function toInventoryJson(item: StoredExternalItem, accountId: string): InventoryItemJson {
  return {
    itemid: item.itemId,
    itemdef: item.itemDefId,
    accountid: accountId,
    quantity: item.quantity,
    state: 'none',
    timestamp: item.timestamp,
  };
}

export function deltaToInventoryJson(deltas: readonly ExchangeItemDelta[], accountId: string): InventoryItemJson[] {
  return deltas.map((d) => ({
    itemid: d.itemId,
    itemdef: d.itemDefId,
    accountid: accountId,
    quantity: d.quantity,
    state: 'none',
    timestamp: d.timestamp,
  }));
}

export function parseExchangeItemsRequest(rawText: string): ParsedExchangeRequest | undefined {
  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(rawText) as Record<string, unknown>;
    parsed = typeof raw.data === 'object' && raw.data !== null ? (raw.data as Record<string, unknown>) : raw;
  } catch {
    return undefined;
  }
  const outputItemDefId = Number(parsed.outputitemdefid ?? 0);
  const quantity = Number(parsed.quantity ?? 1);
  if (!Number.isSafeInteger(outputItemDefId) || !Number.isSafeInteger(quantity)) return undefined;
  const rawMaterials = Array.isArray(parsed.materials) ? parsed.materials : [];
  const materials: ExchangeMaterialInput[] = rawMaterials.flatMap((m) => {
    if (Array.isArray(m) && m.length === 2) {
      const [itemId, count] = m;
      return [{
        itemid: typeof itemId === 'string' ? itemId : '',
        quantity: typeof count === 'number' ? count : 0,
      }];
    }
    if (typeof m !== 'object' || m === null) return [];
    const rec = m as Record<string, unknown>;
    return [{
      itemid: String(rec.itemid ?? ''),
      itemdefid: Number(rec.itemdefid ?? 0),
      quantity: Number(rec.quantity ?? 0),
    }];
  });
  return { outputItemDefId, quantity, materials };
}
