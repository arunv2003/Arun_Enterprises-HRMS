import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type ReviewStatus =
  | 'NOT_STARTED'
  | 'SELF_SUBMITTED'
  | 'MANAGER_REVIEWED'
  | 'APPROVED';

export interface IReviewGoal {
  title: string;
  target?: string;
  weight: number;
  achievedPercent: number;
  selfScore?: number;
  managerScore?: number;
  comments?: string;
}

export interface IPerformanceReview extends Document {
  cycle: Types.ObjectId;
  employee: Types.ObjectId;
  reviewer?: Types.ObjectId;
  goals: IReviewGoal[];
  selfRating?: number;
  selfComments?: string;
  selfSubmittedAt?: Date;
  managerRating?: number;
  managerComments?: string;
  managerReviewedAt?: Date;
  finalRating?: number;
  status: ReviewStatus;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReviewGoalSchema = new Schema<IReviewGoal>(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    target: { type: String, trim: true, maxlength: 200 },
    weight: { type: Number, default: 25, min: 0, max: 100 },
    achievedPercent: { type: Number, default: 0, min: 0, max: 100 },
    selfScore: { type: Number, min: 1, max: 5 },
    managerScore: { type: Number, min: 1, max: 5 },
    comments: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const PerformanceReviewSchema = new Schema<IPerformanceReview>(
  {
    cycle: {
      type: Schema.Types.ObjectId,
      ref: 'PerformanceCycle',
      required: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    reviewer: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    goals: { type: [ReviewGoalSchema], default: [] },
    selfRating: { type: Number, min: 1, max: 5 },
    selfComments: { type: String, trim: true, maxlength: 1000 },
    selfSubmittedAt: { type: Date },
    managerRating: { type: Number, min: 1, max: 5 },
    managerComments: { type: String, trim: true, maxlength: 1000 },
    managerReviewedAt: { type: Date },
    finalRating: { type: Number, min: 1, max: 5 },
    status: {
      type: String,
      enum: ['NOT_STARTED', 'SELF_SUBMITTED', 'MANAGER_REVIEWED', 'APPROVED'],
      default: 'NOT_STARTED',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
  },
  { timestamps: true }
);

PerformanceReviewSchema.index({ cycle: 1, employee: 1 }, { unique: true });
PerformanceReviewSchema.index({ employee: 1, status: 1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.PerformanceReview) {
  mongoose.deleteModel('PerformanceReview');
}

export const PerformanceReview: Model<IPerformanceReview> =
  mongoose.models.PerformanceReview ||
  mongoose.model<IPerformanceReview>('PerformanceReview', PerformanceReviewSchema);
