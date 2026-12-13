import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  role: Types.ObjectId;
  employee?: Types.ObjectId;
  isActive: boolean;
  lastLoginAt?: Date;
  passwordChangedAt?: Date;
  loginOtpHash?: string;
  loginOtpExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    role: {
      type: Schema.Types.ObjectId,
      ref: 'Role',
      required: [true, 'Role is required'],
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
    },
    passwordChangedAt: {
      type: Date,
    },
    loginOtpHash: {
      type: String,
      select: false,
    },
    loginOtpExpiresAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as unknown as Record<string, unknown>).passwordHash;
        delete (ret as unknown as Record<string, unknown>).loginOtpHash;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete (ret as unknown as Record<string, unknown>).passwordHash;
        delete (ret as unknown as Record<string, unknown>).loginOtpHash;
        return ret;
      },
    },
  }
);

UserSchema.index({ role: 1 });
UserSchema.index({ isActive: 1 });

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
