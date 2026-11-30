import mongoose, { Schema, type Model } from 'mongoose';
import type { FeedPostCategory } from '../types/factory.js';

export interface IFactoryFeedPostDocument {
  category: FeedPostCategory;
  title: string;
  content: string;
  photoUrl?: string;
  caption?: string;
  workerName?: string;
  workerDesignation?: string;
  workerPhotoUrl?: string;
  badge?: string;
  likesCount: number;
  authorName: string;
  authorRole: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const FactoryFeedPostSchema = new Schema<IFactoryFeedPostDocument>(
  {
    category: {
      type: String,
      enum: [
        'operator_spotlight',
        'owner_update',
        'milestone',
        'operational_notice',
        'factory_news',
      ],
      default: 'factory_news',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 8000 },
    photoUrl: { type: String, default: '', trim: true },
    caption: { type: String, default: '', trim: true, maxlength: 400 },
    workerName: { type: String, default: '', trim: true, maxlength: 120 },
    workerDesignation: { type: String, default: '', trim: true, maxlength: 100 },
    workerPhotoUrl: { type: String, default: '', trim: true },
    badge: { type: String, default: '', trim: true, maxlength: 100 },
    likesCount: { type: Number, default: 0, min: 0 },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    authorRole: { type: String, required: true, trim: true, maxlength: 60 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

FactoryFeedPostSchema.index({ createdAt: -1 });

export const FactoryFeedPostModel: Model<IFactoryFeedPostDocument> =
  (mongoose.models.FactoryFeedPost as Model<IFactoryFeedPostDocument>) ||
  mongoose.model<IFactoryFeedPostDocument>('FactoryFeedPost', FactoryFeedPostSchema);
