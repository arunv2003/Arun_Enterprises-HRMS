import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type CandidateStage =
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED';

export type CandidateSource =
  | 'LINKEDIN'
  | 'REFERRAL'
  | 'JOB_PORTAL'
  | 'CAREERS_PAGE'
  | 'AGENCY'
  | 'OTHER';

export interface ICandidate extends Document {
  jobOpening: Types.ObjectId;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  currentCompany?: string;
  experienceYears: number;
  expectedCtc?: number;
  offeredCtc?: number;
  noticePeriodDays?: number;
  source: CandidateSource;
  resumeUrl?: string;
  stage: CandidateStage;
  rating?: number;
  interviewDate?: Date;
  interviewMode?: 'ONLINE' | 'IN_PERSON' | 'PHONE';
  interviewer?: Types.ObjectId;
  interviewFeedback?: string;
  offerJoiningDate?: Date;
  notes?: string;
  rejectionReason?: string;
  hiredEmployee?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CandidateSchema = new Schema<ICandidate>(
  {
    jobOpening: {
      type: Schema.Types.ObjectId,
      ref: 'JobOpening',
      required: true,
    },
    firstName: { type: String, required: true, trim: true, maxlength: 60 },
    lastName: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    currentCompany: { type: String, trim: true, maxlength: 120 },
    experienceYears: { type: Number, default: 0, min: 0 },
    expectedCtc: { type: Number, min: 0 },
    offeredCtc: { type: Number, min: 0 },
    noticePeriodDays: { type: Number, min: 0 },
    source: {
      type: String,
      enum: ['LINKEDIN', 'REFERRAL', 'JOB_PORTAL', 'CAREERS_PAGE', 'AGENCY', 'OTHER'],
      default: 'JOB_PORTAL',
    },
    resumeUrl: { type: String, trim: true },
    stage: {
      type: String,
      enum: ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFERED', 'HIRED', 'REJECTED'],
      default: 'APPLIED',
    },
    rating: { type: Number, min: 1, max: 5 },
    interviewDate: { type: Date },
    interviewMode: {
      type: String,
      enum: ['ONLINE', 'IN_PERSON', 'PHONE'],
    },
    interviewer: { type: Schema.Types.ObjectId, ref: 'Employee' },
    interviewFeedback: { type: String, trim: true, maxlength: 1000 },
    offerJoiningDate: { type: Date },
    notes: { type: String, trim: true, maxlength: 1000 },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    hiredEmployee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

CandidateSchema.index({ jobOpening: 1, stage: 1 });
CandidateSchema.index({ email: 1, jobOpening: 1 }, { unique: true });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Candidate) {
  mongoose.deleteModel('Candidate');
}

export const Candidate: Model<ICandidate> =
  mongoose.models.Candidate ||
  mongoose.model<ICandidate>('Candidate', CandidateSchema);
