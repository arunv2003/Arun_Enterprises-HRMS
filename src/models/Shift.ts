import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IShift extends Document {
  name: string;
  code: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  graceMinutes: number;
  breakMinutes: number;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ShiftSchema = new Schema<IShift>(
  {
    name: {
      type: String,
      required: [true, 'Shift name is required'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Shift code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      trim: true,
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      trim: true,
    },
    graceMinutes: {
      type: Number,
      default: 15,
      min: 0,
      max: 180,
    },
    breakMinutes: {
      type: Number,
      default: 60,
      min: 0,
      max: 240,
    },
    description: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const Shift: Model<IShift> =
  mongoose.models.Shift || mongoose.model<IShift>('Shift', ShiftSchema);
