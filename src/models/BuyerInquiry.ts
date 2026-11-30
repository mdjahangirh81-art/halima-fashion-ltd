import mongoose, { Schema, type Model } from 'mongoose';
import type { BuyerInquiryStatus } from '../types/factory.js';

export interface IBuyerInquiryDocument {
  inquiryNumber: string;
  buyerName: string;
  companyName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  country?: string;
  garmentCategory: string;
  quantityPcs: number;
  targetPrice?: string;
  fabricSpecs?: string;
  qualityRequirements?: string;
  deliveryTimelineDays?: number;
  targetDeliveryDate?: string;
  samplePhotoUrl?: string;
  buyerBio?: string;
  productionInstructions?: string;
  status: BuyerInquiryStatus;
  adminNotes?: string;
  reviewedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BuyerInquirySchema = new Schema<IBuyerInquiryDocument>(
  {
    inquiryNumber: { type: String, required: true, unique: true, index: true },
    buyerName: { type: String, required: true, trim: true, maxlength: 140 },
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 60 },
    whatsapp: { type: String, default: '', trim: true, maxlength: 60 },
    country: { type: String, default: 'Bangladesh', trim: true, maxlength: 80 },
    garmentCategory: { type: String, required: true, trim: true, maxlength: 100 },
    quantityPcs: { type: Number, required: true, min: 1 },
    targetPrice: { type: String, default: '', trim: true, maxlength: 80 },
    fabricSpecs: { type: String, default: '', trim: true, maxlength: 500 },
    qualityRequirements: { type: String, default: '', trim: true, maxlength: 500 },
    deliveryTimelineDays: { type: Number, default: 30, min: 1 },
    targetDeliveryDate: { type: String, default: '', trim: true },
    samplePhotoUrl: { type: String, default: '', trim: true },
    buyerBio: { type: String, default: '', trim: true, maxlength: 2000 },
    productionInstructions: { type: String, default: '', trim: true, maxlength: 4000 },
    status: {
      type: String,
      enum: [
        'Pending',
        'Contacted',
        'Sample Approved',
        'Order Confirmed',
        'In Production',
        'Completed',
        'Rejected',
      ],
      default: 'Pending',
      required: true,
      index: true,
    },
    adminNotes: { type: String, default: '', trim: true, maxlength: 2000 },
    reviewedBy: { type: String, default: '', trim: true, maxlength: 120 },
  },
  { timestamps: true }
);

BuyerInquirySchema.index({ createdAt: -1, status: 1 });

export const BuyerInquiryModel: Model<IBuyerInquiryDocument> =
  (mongoose.models.BuyerInquiry as Model<IBuyerInquiryDocument>) ||
  mongoose.model<IBuyerInquiryDocument>('BuyerInquiry', BuyerInquirySchema);
