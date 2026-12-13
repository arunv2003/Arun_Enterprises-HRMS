import { z } from 'zod';

export const ASSET_CATEGORIES = [
  'LAPTOP',
  'DESKTOP',
  'MOBILE',
  'MONITOR',
  'ACCESSORY',
  'SOFTWARE_LICENSE',
  'FURNITURE',
  'VEHICLE',
  'OTHER',
] as const;

export const ASSET_CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'DAMAGED'] as const;
export const ASSET_STATUSES = [
  'AVAILABLE',
  'ASSIGNED',
  'MAINTENANCE',
  'RETIRED',
] as const;

export const createAssetSchema = z.object({
  assetTag: z.string().trim().min(2, 'Asset tag is required').max(40),
  name: z.string().trim().min(2, 'Asset name is required').max(150),
  category: z.enum(ASSET_CATEGORIES).default('LAPTOP'),
  brand: z.string().trim().max(80).optional(),
  modelName: z.string().trim().max(100).optional(),
  serialNumber: z.string().trim().max(100).optional(),
  purchaseDate: z.string().trim().optional(),
  purchaseCost: z.coerce.number().min(0).optional(),
  warrantyExpiry: z.string().trim().optional(),
  condition: z.enum(ASSET_CONDITIONS).default('GOOD'),
  status: z.enum(ASSET_STATUSES).default('AVAILABLE'),
  assignedTo: z.string().trim().optional(),
  branch: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateAssetSchema = createAssetSchema.partial().omit({ assetTag: true });

export const assetActionSchema = z.object({
  action: z.enum(['ASSIGN', 'RETURN', 'MAINTENANCE', 'MAKE_AVAILABLE', 'RETIRE']),
  employeeId: z.string().trim().optional(),
  condition: z.enum(ASSET_CONDITIONS).optional(),
  notes: z.string().trim().max(300).optional(),
});
