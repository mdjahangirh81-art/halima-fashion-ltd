import mongoose, { Schema, type Model } from 'mongoose';
import type { AccountStatus, UserRole } from '../types/factory.js';

export interface IUserDocument {
  username: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  designation: string;
  status: AccountStatus;
  approvedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDocument>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 48,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['admin', 'manager', 'viewer'],
      default: 'viewer',
      required: true,
    },
    designation: {
      type: String,
      required: true,
      trim: true,
      default: 'Standard Staff',
      maxlength: 100,
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'suspended'],
      default: 'pending',
      required: true,
    },
    approvedBy: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

export const UserModel: Model<IUserDocument> =
  (mongoose.models.User as Model<IUserDocument>) ||
  mongoose.model<IUserDocument>('User', UserSchema);
