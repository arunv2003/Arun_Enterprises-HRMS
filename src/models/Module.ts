import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IModule extends Document {
  code: string;
  name: string;
  category: string;
  description?: string;
  supportedActions: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ModuleSchema = new Schema<IModule>(
  {
    code: {
      type: String,
      required: [true, 'Module code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Module name is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Module category is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    supportedActions: {
      type: [String],
      default: [
        'VIEW',
        'CREATE',
        'EDIT',
        'DELETE',
        'APPROVE',
        'REJECT',
        'EXPORT',
        'IMPORT',
        'MANAGE',
        'ASSIGN',
      ],
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

ModuleSchema.index({ category: 1, sortOrder: 1 });
ModuleSchema.index({ isActive: 1 });

export const Module: Model<IModule> =
  mongoose.models.Module || mongoose.model<IModule>('Module', ModuleSchema);
