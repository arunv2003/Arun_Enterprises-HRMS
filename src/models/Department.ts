import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IDepartment extends Document {
  name: string;
  code: string;
  description?: string;
  headEmployee?: Types.ObjectId;
  parentDepartment?: Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    description: { type: String, trim: true },
    headEmployee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    parentDepartment: { type: Schema.Types.ObjectId, ref: 'Department' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

DepartmentSchema.index({ isActive: 1 });

export const Department: Model<IDepartment> =
  mongoose.models.Department ||
  mongoose.model<IDepartment>('Department', DepartmentSchema);
