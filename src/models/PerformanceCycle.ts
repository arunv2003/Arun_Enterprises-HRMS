import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type CyclePeriodType = 'QUARTERLY' | 'HALF_YEARLY' | 'ANNUAL';
export type CycleStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'CLOSED';

export interface IPerformanceCycle extends Document {
  name: string;
  code: string;
  periodType: CyclePeriodType;
  startDate: Date;
  endDate: Date;
  status: CycleStatus;
  description?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PerformanceCycleSchema = new Schema<IPerformanceCycle>(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    periodType: {
      type: String,
      enum: ['QUARTERLY', 'HALF_YEARLY', 'ANNUAL'],
      default: 'QUARTERLY',
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['DRAFT', 'ACTIVE', 'COMPLETED', 'CLOSED'],
      default: 'ACTIVE',
    },
    description: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

PerformanceCycleSchema.index({ status: 1, startDate: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.PerformanceCycle) {
  mongoose.deleteModel('PerformanceCycle');
}

export const PerformanceCycle: Model<IPerformanceCycle> =
  mongoose.models.PerformanceCycle ||
  mongoose.model<IPerformanceCycle>('PerformanceCycle', PerformanceCycleSchema);
