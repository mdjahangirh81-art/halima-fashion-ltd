import mongoose, { Schema, type Model } from 'mongoose';

export interface IOwnerProfileDocument {
  fullName: string;
  title: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  photoUrl?: string;
  bio: string;
  highlights?: string;
  orderIndex: number;
  status: 'Active' | 'Honorary' | 'Advisor';
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const OwnerProfileSchema = new Schema<IOwnerProfileDocument>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 140 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, default: '', trim: true, maxlength: 60 },
    email: { type: String, default: '', trim: true, maxlength: 120 },
    whatsapp: { type: String, default: '', trim: true, maxlength: 60 },
    photoUrl: { type: String, default: '', trim: true },
    bio: { type: String, required: true, trim: true, maxlength: 5000 },
    highlights: { type: String, default: '', trim: true, maxlength: 2000 },
    orderIndex: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['Active', 'Honorary', 'Advisor'],
      default: 'Active',
      required: true,
    },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

OwnerProfileSchema.index({ orderIndex: 1, createdAt: 1 });

export const OwnerProfileModel: Model<IOwnerProfileDocument> =
  (mongoose.models.OwnerProfile as Model<IOwnerProfileDocument>) ||
  mongoose.model<IOwnerProfileDocument>('OwnerProfile', OwnerProfileSchema);
