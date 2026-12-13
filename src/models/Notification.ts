import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface INotificationReadStatus {
  id: Types.ObjectId;
  isRead: boolean;
  readAt?: Date;
}

export interface INotification extends Document {
  recipient?: Types.ObjectId;
  recipients: Types.ObjectId[];
  createdBy?: Types.ObjectId;
  readBy: INotificationReadStatus[];
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  module?: string;
  link?: string;
  isRead?: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationReadStatusSchema = new Schema<INotificationReadStatus>(
  {
    id: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isRead: { type: Boolean, default: true },
    readAt: { type: Date },
  },
  { _id: false }
);

const NotificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    recipients: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    readBy: {
      type: [NotificationReadStatusSchema],
      default: [],
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['INFO', 'SUCCESS', 'WARNING', 'ERROR'],
      default: 'INFO',
    },
    module: { type: String, trim: true },
    link: { type: String, trim: true },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: true }
);

NotificationSchema.index({ recipients: 1, createdAt: -1 });
NotificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Notification) {
  mongoose.deleteModel('Notification');
}

export const Notification: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>('Notification', NotificationSchema);
