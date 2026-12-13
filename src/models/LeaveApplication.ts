import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface ILeaveApplication extends Document {
  employee: Types.ObjectId;
  leaveType: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  isHalfDay: boolean;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  currentApprovalLevel: number;
  approvalHistory: Array<{
    level: number;
    approver: Types.ObjectId;
    status: 'APPROVED' | 'REJECTED';
    comments?: string;
    actedAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveApplicationSchema = new Schema<ILeaveApplication>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    leaveType: {
      type: Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    totalDays: { type: Number, required: true, min: 0.5 },
    isHalfDay: { type: Boolean, default: false },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
      default: 'PENDING',
    },
    currentApprovalLevel: { type: Number, default: 1, min: 1 },
    approvalHistory: [
      {
        level: { type: Number, required: true },
        approver: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        status: { type: String, enum: ['APPROVED', 'REJECTED'], required: true },
        comments: { type: String, trim: true },
        actedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

LeaveApplicationSchema.index({ employee: 1, status: 1 });
LeaveApplicationSchema.index({ status: 1, startDate: 1 });

export const LeaveApplication: Model<ILeaveApplication> =
  mongoose.models.LeaveApplication ||
  mongoose.model<ILeaveApplication>('LeaveApplication', LeaveApplicationSchema);
