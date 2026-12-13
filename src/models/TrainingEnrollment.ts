import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type EnrollmentStatus = 'ENROLLED' | 'IN_PROGRESS' | 'COMPLETED' | 'DROPPED';

export interface ITrainingEnrollment extends Document {
  program: Types.ObjectId;
  employee: Types.ObjectId;
  status: EnrollmentStatus;
  progressPercent: number;
  score?: number;
  certificateUrl?: string;
  completedAt?: Date;
  feedback?: string;
  assignedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TrainingEnrollmentSchema = new Schema<ITrainingEnrollment>(
  {
    program: {
      type: Schema.Types.ObjectId,
      ref: 'TrainingProgram',
      required: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    status: {
      type: String,
      enum: ['ENROLLED', 'IN_PROGRESS', 'COMPLETED', 'DROPPED'],
      default: 'ENROLLED',
    },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    score: { type: Number, min: 0, max: 100 },
    certificateUrl: { type: String, trim: true },
    completedAt: { type: Date },
    feedback: { type: String, trim: true, maxlength: 500 },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

TrainingEnrollmentSchema.index({ program: 1, employee: 1 }, { unique: true });
TrainingEnrollmentSchema.index({ employee: 1, status: 1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.TrainingEnrollment) {
  mongoose.deleteModel('TrainingEnrollment');
}

export const TrainingEnrollment: Model<ITrainingEnrollment> =
  mongoose.models.TrainingEnrollment ||
  mongoose.model<ITrainingEnrollment>('TrainingEnrollment', TrainingEnrollmentSchema);
