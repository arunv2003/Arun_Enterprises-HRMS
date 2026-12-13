import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ILeaveType extends Document {
  name: string;
  code: string;
  description?: string;
  daysPerYear: number;
  isPaid: boolean;
  allowHalfDay: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveTypeSchema = new Schema<ILeaveType>(
  {
    name: {
      type: String,
      required: [true, 'Leave type name is required'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Leave type code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    daysPerYear: {
      type: Number,
      required: true,
      min: 0,
      default: 12,
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    allowHalfDay: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const LeaveType: Model<ILeaveType> =
  mongoose.models.LeaveType ||
  mongoose.model<ILeaveType>('LeaveType', LeaveTypeSchema);
