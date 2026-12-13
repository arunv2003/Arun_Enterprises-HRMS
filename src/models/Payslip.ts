import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IPayslip extends Document {
  payroll: Types.ObjectId;
  employee: Types.ObjectId;
  month: number;
  year: number;
  basicSalary: number;
  hra: number;
  allowances: number;
  grossPay: number;
  pfEmployee: number;
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  professionalTax: number;
  tds: number;
  lossOfPay: number;
  lateDeduction: number;
  totalDeductions: number;
  netPay: number;
  totalDaysInMonth: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  leaveDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  holidayDays: number;
  weekOffDays: number;
  absentDays: number;
  lateDays: number;
  lateLopDays: number;
  paidDays: number;
  lopDays: number;
  paymentStatus: 'PENDING' | 'PAID';
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PayslipSchema = new Schema<IPayslip>(
  {
    payroll: { type: Schema.Types.ObjectId, ref: 'Payroll', required: true },
    employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2000 },
    basicSalary: { type: Number, default: 0, min: 0 },
    hra: { type: Number, default: 0, min: 0 },
    allowances: { type: Number, default: 0, min: 0 },
    grossPay: { type: Number, default: 0, min: 0 },
    pfEmployee: { type: Number, default: 0, min: 0 },
    pfEmployer: { type: Number, default: 0, min: 0 },
    esiEmployee: { type: Number, default: 0, min: 0 },
    esiEmployer: { type: Number, default: 0, min: 0 },
    professionalTax: { type: Number, default: 0, min: 0 },
    tds: { type: Number, default: 0, min: 0 },
    lossOfPay: { type: Number, default: 0, min: 0 },
    lateDeduction: { type: Number, default: 0, min: 0 },
    totalDeductions: { type: Number, default: 0, min: 0 },
    netPay: { type: Number, default: 0, min: 0 },
    totalDaysInMonth: { type: Number, default: 0, min: 0 },
    workingDays: { type: Number, default: 0, min: 0 },
    presentDays: { type: Number, default: 0, min: 0 },
    halfDays: { type: Number, default: 0, min: 0 },
    leaveDays: { type: Number, default: 0, min: 0 },
    paidLeaveDays: { type: Number, default: 0, min: 0 },
    unpaidLeaveDays: { type: Number, default: 0, min: 0 },
    holidayDays: { type: Number, default: 0, min: 0 },
    weekOffDays: { type: Number, default: 0, min: 0 },
    absentDays: { type: Number, default: 0, min: 0 },
    lateDays: { type: Number, default: 0, min: 0 },
    lateLopDays: { type: Number, default: 0, min: 0 },
    paidDays: { type: Number, default: 0, min: 0 },
    lopDays: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID'],
      default: 'PENDING',
    },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

PayslipSchema.index({ payroll: 1, employee: 1 }, { unique: true });
PayslipSchema.index({ employee: 1, year: -1, month: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Payslip) {
  mongoose.deleteModel('Payslip');
}

export const Payslip: Model<IPayslip> =
  mongoose.models.Payslip || mongoose.model<IPayslip>('Payslip', PayslipSchema);
