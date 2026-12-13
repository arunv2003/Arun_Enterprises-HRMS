import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IPayroll extends Document {
  month: number;
  year: number;
  status: 'DRAFT' | 'PROCESSING' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID';
  totalEmployees: number;
  totalGrossPay: number;
  totalDeductions: number;
  totalNetPay: number;
  processedBy?: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  paidAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PayrollSchema = new Schema<IPayroll>(
  {
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2000 },
    status: {
      type: String,
      enum: ['DRAFT', 'PROCESSING', 'PENDING_APPROVAL', 'APPROVED', 'PAID'],
      default: 'DRAFT',
    },
    totalEmployees: { type: Number, default: 0, min: 0 },
    totalGrossPay: { type: Number, default: 0, min: 0 },
    totalDeductions: { type: Number, default: 0, min: 0 },
    totalNetPay: { type: Number, default: 0, min: 0 },
    processedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    paidAt: { type: Date },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

PayrollSchema.index({ year: -1, month: -1 }, { unique: true });

export const Payroll: Model<IPayroll> =
  mongoose.models.Payroll || mongoose.model<IPayroll>('Payroll', PayrollSchema);
