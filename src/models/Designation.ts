import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IDesignation extends Document {
  title: string;
  code: string;
  level: number;
  department?: Types.ObjectId;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DesignationSchema = new Schema<IDesignation>(
  {
    title: { type: String, required: true, trim: true, unique: true },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    level: { type: Number, default: 1, min: 1 },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

DesignationSchema.index({ department: 1, isActive: 1 });

export const Designation: Model<IDesignation> =
  mongoose.models.Designation ||
  mongoose.model<IDesignation>('Designation', DesignationSchema);
