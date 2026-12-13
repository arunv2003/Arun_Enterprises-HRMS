import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ISalaryStructure extends Document {
  name: string;
  code: string;
  description?: string;
  basicPercent: number;
  hraPercent: number;
  allowancesPercent: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptApplicable: boolean;
  tdsApplicable: boolean;
  lateDeductionEnabled: boolean;
  lateGraceCount: number;
  lateEveryN: number;
  latePenaltyDays: number;
  halfDayWeight: number;
  paidHolidayEnabled: boolean;
  paidWeekOffEnabled: boolean;
  sandwichRuleEnabled: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalaryStructureSchema = new Schema<ISalaryStructure>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    description: { type: String, trim: true },
    basicPercent: { type: Number, required: true, min: 0, max: 100, default: 50 },
    hraPercent: { type: Number, required: true, min: 0, max: 100, default: 25 },
    allowancesPercent: { type: Number, required: true, min: 0, max: 100, default: 25 },
    pfApplicable: { type: Boolean, default: true },
    esiApplicable: { type: Boolean, default: true },
    ptApplicable: { type: Boolean, default: true },
    tdsApplicable: { type: Boolean, default: true },
    lateDeductionEnabled: { type: Boolean, default: true },
    lateGraceCount: { type: Number, default: 3, min: 0, max: 31 },
    lateEveryN: { type: Number, default: 3, min: 1, max: 31 },
    latePenaltyDays: { type: Number, default: 0.5, min: 0, max: 1 },
    halfDayWeight: { type: Number, default: 0.5, min: 0, max: 1 },
    paidHolidayEnabled: { type: Boolean, default: true },
    paidWeekOffEnabled: { type: Boolean, default: true },
    sandwichRuleEnabled: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

if (process.env.NODE_ENV !== 'production' && mongoose.models.SalaryStructure) {
  mongoose.deleteModel('SalaryStructure');
}

export const SalaryStructure: Model<ISalaryStructure> =
  mongoose.models.SalaryStructure ||
  mongoose.model<ISalaryStructure>('SalaryStructure', SalaryStructureSchema);
