import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IHoliday extends Document {
  name: string;
  date: Date;
  year: number;
  type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
  branch?: Types.ObjectId;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const HolidaySchema = new Schema<IHoliday>(
  {
    name: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    year: { type: Number, required: true },
    type: {
      type: String,
      enum: ['PUBLIC', 'OPTIONAL', 'RESTRICTED'],
      default: 'PUBLIC',
    },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

HolidaySchema.index({ year: 1, date: 1 });
HolidaySchema.index({ name: 1, date: 1 }, { unique: true });

export const Holiday: Model<IHoliday> =
  mongoose.models.Holiday || mongoose.model<IHoliday>('Holiday', HolidaySchema);
