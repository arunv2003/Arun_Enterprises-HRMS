import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IAttendance extends Document {
  employee: Types.ObjectId;
  date: Date;
  shift?: Types.ObjectId;
  checkIn?: Date;
  checkOut?: Date;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE' | 'HOLIDAY' | 'WEEKEND';
  isLate: boolean;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  breakMinutes: number;
  workMinutes: number;
  isManual: boolean;
  correctionStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  latitude?: number;
  longitude?: number;
  distanceMeters?: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    shift: {
      type: Schema.Types.ObjectId,
      ref: 'Shift',
    },
    checkIn: { type: Date },
    checkOut: { type: Date },
    status: {
      type: String,
      enum: ['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY', 'WEEKEND'],
      default: 'PRESENT',
    },
    isLate: { type: Boolean, default: false },
    lateMinutes: { type: Number, default: 0, min: 0 },
    earlyDepartureMinutes: { type: Number, default: 0, min: 0 },
    overtimeMinutes: { type: Number, default: 0, min: 0 },
    breakMinutes: { type: Number, default: 0, min: 0 },
    workMinutes: { type: Number, default: 0, min: 0 },
    isManual: { type: Boolean, default: false },
    correctionStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'APPROVED', 'REJECTED'],
      default: 'NONE',
    },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    distanceMeters: { type: Number, min: 0 },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

AttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ date: 1, status: 1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Attendance) {
  mongoose.deleteModel('Attendance');
}

export const Attendance: Model<IAttendance> =
  mongoose.models.Attendance ||
  mongoose.model<IAttendance>('Attendance', AttendanceSchema);
