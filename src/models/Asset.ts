import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type AssetCategory =
  | 'LAPTOP'
  | 'DESKTOP'
  | 'MOBILE'
  | 'MONITOR'
  | 'ACCESSORY'
  | 'SOFTWARE_LICENSE'
  | 'FURNITURE'
  | 'VEHICLE'
  | 'OTHER';

export type AssetCondition = 'NEW' | 'GOOD' | 'FAIR' | 'DAMAGED';
export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE' | 'RETIRED';

export interface IAssetHistory {
  action: 'CREATED' | 'ASSIGNED' | 'RETURNED' | 'MAINTENANCE' | 'RETIRED';
  employee?: Types.ObjectId;
  date: Date;
  notes?: string;
  actor?: Types.ObjectId;
}

export interface IAsset extends Document {
  assetTag: string;
  name: string;
  category: AssetCategory;
  brand?: string;
  modelName?: string;
  serialNumber?: string;
  purchaseDate?: Date;
  purchaseCost?: number;
  warrantyExpiry?: Date;
  condition: AssetCondition;
  status: AssetStatus;
  assignedTo?: Types.ObjectId;
  assignedAt?: Date;
  branch?: Types.ObjectId;
  notes?: string;
  history: IAssetHistory[];
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AssetHistorySchema = new Schema<IAssetHistory>(
  {
    action: {
      type: String,
      enum: ['CREATED', 'ASSIGNED', 'RETURNED', 'MAINTENANCE', 'RETIRED'],
      required: true,
    },
    employee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    date: { type: Date, default: Date.now },
    notes: { type: String, trim: true, maxlength: 300 },
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

const AssetSchema = new Schema<IAsset>(
  {
    assetTag: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    category: {
      type: String,
      enum: [
        'LAPTOP',
        'DESKTOP',
        'MOBILE',
        'MONITOR',
        'ACCESSORY',
        'SOFTWARE_LICENSE',
        'FURNITURE',
        'VEHICLE',
        'OTHER',
      ],
      default: 'LAPTOP',
    },
    brand: { type: String, trim: true, maxlength: 80 },
    modelName: { type: String, trim: true, maxlength: 100 },
    serialNumber: { type: String, trim: true, maxlength: 100 },
    purchaseDate: { type: Date },
    purchaseCost: { type: Number, min: 0 },
    warrantyExpiry: { type: Date },
    condition: {
      type: String,
      enum: ['NEW', 'GOOD', 'FAIR', 'DAMAGED'],
      default: 'GOOD',
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'RETIRED'],
      default: 'AVAILABLE',
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'Employee' },
    assignedAt: { type: Date },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    notes: { type: String, trim: true, maxlength: 500 },
    history: { type: [AssetHistorySchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

AssetSchema.index({ status: 1, category: 1 });
AssetSchema.index({ assignedTo: 1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Asset) {
  mongoose.deleteModel('Asset');
}

export const Asset: Model<IAsset> =
  mongoose.models.Asset || mongoose.model<IAsset>('Asset', AssetSchema);
