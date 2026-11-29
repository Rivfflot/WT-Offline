import { z } from 'zod';
import { CopyIdSchema } from './install.ts';

export const MaintenanceOperationSchema = z.enum(['check', 'repair', 'update', 'compact', 'delete']);
export const MaintenanceRequestSchema = z.object({
  id: CopyIdSchema,
  operation: MaintenanceOperationSchema,
  deleteData: z.boolean().default(false),
});
export const MaintenanceInfoSchema = z.object({
  sourceVersion: z.string().nullable(),
  updateAvailable: z.boolean(),
  spaceSavingAvailable: z.boolean(),
});
export const MaintenanceProgressSchema = z.object({
  id: CopyIdSchema,
  operation: MaintenanceOperationSchema,
  phase: z.enum(['checking', 'copying', 'applying']),
  doneBytes: z.number().nonnegative(),
  totalBytes: z.number().nonnegative(),
});

export type MaintenanceRequest = z.output<typeof MaintenanceRequestSchema>;
export type MaintenanceInfo = z.output<typeof MaintenanceInfoSchema>;
export type MaintenanceProgress = z.output<typeof MaintenanceProgressSchema>;
