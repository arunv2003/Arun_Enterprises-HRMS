import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ICompanySetting extends Document {
  companyName: string;
  legalName: string;
  registrationNumber?: string;
  pan?: string;
  tan?: string;
  gstin?: string;
  email: string;
  phone?: string;
  website?: string;
  logoUrl?: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  workingDays: string[];
  financialYearStartMonth: number;
  currency: string;
  timezone: string;
  statutoryConfig: {
    pfEmployeeRate: number;
    pfEmployerRate: number;
    pfWageCeiling: number;
    esiEmployeeRate: number;
    esiEmployerRate: number;
    esiWageCeiling: number;
    professionalTaxEnabled: boolean;
    tdsEnabled: boolean;
  };
  leavePolicy: {
    casualLeaveDays: number;
    sickLeaveDays: number;
    earnedLeaveDays: number;
    lossOfPayDays: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const CompanySettingSchema = new Schema<ICompanySetting>(
  {
    companyName: { type: String, required: true, trim: true },
    legalName: { type: String, required: true, trim: true },
    registrationNumber: { type: String, trim: true },
    pan: { type: String, trim: true, uppercase: true },
    tan: { type: String, trim: true, uppercase: true },
    gstin: { type: String, trim: true, uppercase: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    website: { type: String, trim: true },
    logoUrl: { type: String, trim: true },
    address: {
      line1: { type: String, required: true, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      country: { type: String, required: true, trim: true, default: 'India' },
      postalCode: { type: String, required: true, trim: true },
    },
    workingDays: {
      type: [String],
      default: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
    },
    financialYearStartMonth: { type: Number, default: 4, min: 1, max: 12 },
    currency: { type: String, default: 'INR', uppercase: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    statutoryConfig: {
      pfEmployeeRate: { type: Number, default: 12 },
      pfEmployerRate: { type: Number, default: 12 },
      pfWageCeiling: { type: Number, default: 15000 },
      esiEmployeeRate: { type: Number, default: 0.75 },
      esiEmployerRate: { type: Number, default: 3.25 },
      esiWageCeiling: { type: Number, default: 21000 },
      professionalTaxEnabled: { type: Boolean, default: true },
      tdsEnabled: { type: Boolean, default: true },
    },
    leavePolicy: {
      casualLeaveDays: { type: Number, default: 12, min: 0 },
      sickLeaveDays: { type: Number, default: 10, min: 0 },
      earnedLeaveDays: { type: Number, default: 15, min: 0 },
      lossOfPayDays: { type: Number, default: 0, min: 0 },
    },
  },
  { timestamps: true }
);

if (process.env.NODE_ENV !== 'production' && mongoose.models.CompanySetting) {
  mongoose.deleteModel('CompanySetting');
}

export const CompanySetting: Model<ICompanySetting> =
  mongoose.models.CompanySetting ||
  mongoose.model<ICompanySetting>('CompanySetting', CompanySettingSchema);
