import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type ExpenseCategory =
  | 'TRAVEL'
  | 'MEAL'
  | 'ACCOMMODATION'
  | 'OFFICE_SUPPLIES'
  | 'INTERNET_PHONE'
  | 'MEDICAL'
  | 'OTHER';

export type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';

export interface IExpense extends Document {
  employee: Types.ObjectId;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  expenseDate: Date;
  merchant?: string;
  description?: string;
  receiptUrl?: string;
  status: ExpenseStatus;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  rejectionReason?: string;
  reimbursedBy?: Types.ObjectId;
  reimbursedAt?: Date;
  reimbursementRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 150,
    },
    category: {
      type: String,
      enum: [
        'TRAVEL',
        'MEAL',
        'ACCOMMODATION',
        'OFFICE_SUPPLIES',
        'INTERNET_PHONE',
        'MEDICAL',
        'OTHER',
      ],
      default: 'OTHER',
      required: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    expenseDate: {
      type: Date,
      required: [true, 'Expense date is required'],
    },
    merchant: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    receiptUrl: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'REIMBURSED'],
      default: 'PENDING',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    reimbursedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reimbursedAt: { type: Date },
    reimbursementRef: { type: String, trim: true, maxlength: 100 },
  },
  { timestamps: true }
);

ExpenseSchema.index({ employee: 1, expenseDate: -1 });
ExpenseSchema.index({ status: 1, expenseDate: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Expense) {
  mongoose.deleteModel('Expense');
}

export const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>('Expense', ExpenseSchema);
