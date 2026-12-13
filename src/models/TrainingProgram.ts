import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type TrainingCategory =
  | 'TECHNICAL'
  | 'LEADERSHIP'
  | 'COMPLIANCE'
  | 'SOFT_SKILLS'
  | 'SAFETY'
  | 'ONBOARDING'
  | 'OTHER';

export type TrainingMode = 'ONLINE' | 'CLASSROOM' | 'HYBRID' | 'SELF_PACED';
export type TrainingProgramStatus = 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';

export interface ITrainingProgram extends Document {
  title: string;
  code: string;
  category: TrainingCategory;
  mode: TrainingMode;
  instructor?: string;
  durationHours: number;
  startDate: Date;
  endDate: Date;
  maxParticipants?: number;
  department?: Types.ObjectId;
  description?: string;
  status: TrainingProgramStatus;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TrainingProgramSchema = new Schema<ITrainingProgram>(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    category: {
      type: String,
      enum: [
        'TECHNICAL',
        'LEADERSHIP',
        'COMPLIANCE',
        'SOFT_SKILLS',
        'SAFETY',
        'ONBOARDING',
        'OTHER',
      ],
      default: 'TECHNICAL',
    },
    mode: {
      type: String,
      enum: ['ONLINE', 'CLASSROOM', 'HYBRID', 'SELF_PACED'],
      default: 'ONLINE',
    },
    instructor: { type: String, trim: true, maxlength: 120 },
    durationHours: { type: Number, default: 4, min: 0.5 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    maxParticipants: { type: Number, min: 1 },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    description: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'],
      default: 'UPCOMING',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

TrainingProgramSchema.index({ status: 1, startDate: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.TrainingProgram) {
  mongoose.deleteModel('TrainingProgram');
}

export const TrainingProgram: Model<ITrainingProgram> =
  mongoose.models.TrainingProgram ||
  mongoose.model<ITrainingProgram>('TrainingProgram', TrainingProgramSchema);
