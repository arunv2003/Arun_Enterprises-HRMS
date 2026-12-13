import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IRolePermission extends Document {
  role: Types.ObjectId;
  module: Types.ObjectId;
  moduleCode: string;
  actions: Map<string, boolean>;
  createdAt: Date;
  updatedAt: Date;
}

const RolePermissionSchema = new Schema<IRolePermission>(
  {
    role: {
      type: Schema.Types.ObjectId,
      ref: 'Role',
      required: true,
    },
    module: {
      type: Schema.Types.ObjectId,
      ref: 'Module',
      required: true,
    },
    moduleCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    actions: {
      type: Map,
      of: Boolean,
      default: {},
    },
  },
  { timestamps: true }
);

RolePermissionSchema.index({ role: 1, module: 1 }, { unique: true });
RolePermissionSchema.index({ role: 1, moduleCode: 1 }, { unique: true });

export const RolePermission: Model<IRolePermission> =
  mongoose.models.RolePermission ||
  mongoose.model<IRolePermission>('RolePermission', RolePermissionSchema);
