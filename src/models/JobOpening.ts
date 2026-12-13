import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type JobStatus = 'DRAFT' | 'OPEN' | 'ON_HOLD' | 'CLOSED';
export type JobEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';

export interface IJobOpening extends Document {
  title: string;
  code: string;
  department?: Types.ObjectId;
  designation?: Types.ObjectId;
  branch?: Types.ObjectId;
  hiringManager?: Types.ObjectId;
  employmentType: JobEmploymentType;
  openings: number;
  minExperience: number;
  maxExperience: number;
  salaryMin?: number;
  salaryMax?: number;
  skills: string[];
  description?: string;
  status: JobStatus;
  closingDate?: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const JobOpeningSchema = new Schema<IJobOpening>(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    designation: { type: Schema.Types.ObjectId, ref: 'Designation' },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    hiringManager: { type: Schema.Types.ObjectId, ref: 'Employee' },
    employmentType: {
      type: String,
      enum: ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'],
      default: 'FULL_TIME',
    },
    openings: { type: Number, default: 1, min: 1 },
    minExperience: { type: Number, default: 0, min: 0 },
    maxExperience: { type: Number, default: 5, min: 0 },
    salaryMin: { type: Number, min: 0 },
    salaryMax: { type: Number, min: 0 },
    skills: { type: [String], default: [] },
    description: { type: String, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED'],
      default: 'OPEN',
    },
    closingDate: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

JobOpeningSchema.index({ status: 1, createdAt: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.JobOpening) {
  mongoose.deleteModel('JobOpening');
}

export const JobOpening: Model<IJobOpening> =
  mongoose.models.JobOpening ||
  mongoose.model<IJobOpening>('JobOpening', JobOpeningSchema);
