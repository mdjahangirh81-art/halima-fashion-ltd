import mongoose, { Schema, type Model } from 'mongoose';
import { DEFAULT_FACTORY_SETTINGS } from '../types/factory.js';

export interface IFactorySettingsDocument {
  key: string;
  companyName: string;
  tagline: string;
  managerName: string;
  managerTitle: string;
  phones: string[];
  whatsappNumber: string;
  email: string;
  address: string;
  country: string;
  operatingHours: string;
  standardShiftHours: number;
  overtimeMultiplier: number;
  weeklyOffDay: string;
  designations: string[];
  salaryCategories: string[];
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const FactorySettingsSchema = new Schema<IFactorySettingsDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'primary' },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
      default: DEFAULT_FACTORY_SETTINGS.companyName,
    },
    tagline: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
      default: DEFAULT_FACTORY_SETTINGS.tagline,
    },
    managerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: DEFAULT_FACTORY_SETTINGS.managerName,
    },
    managerTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      default: DEFAULT_FACTORY_SETTINGS.managerTitle,
    },
    phones: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.phones,
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      default: DEFAULT_FACTORY_SETTINGS.whatsappNumber,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: DEFAULT_FACTORY_SETTINGS.email,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 220,
      default: DEFAULT_FACTORY_SETTINGS.address,
    },
    country: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      default: DEFAULT_FACTORY_SETTINGS.country,
    },
    operatingHours: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
      default: DEFAULT_FACTORY_SETTINGS.operatingHours,
    },
    standardShiftHours: {
      type: Number,
      required: true,
      min: 1,
      max: 16,
      default: DEFAULT_FACTORY_SETTINGS.standardShiftHours,
    },
    overtimeMultiplier: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: DEFAULT_FACTORY_SETTINGS.overtimeMultiplier,
    },
    weeklyOffDay: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      default: DEFAULT_FACTORY_SETTINGS.weeklyOffDay,
    },
    designations: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.designations,
    },
    salaryCategories: {
      type: [String],
      default: DEFAULT_FACTORY_SETTINGS.salaryCategories,
    },
    updatedBy: { type: String, required: true, default: 'admin' },
  },
  { timestamps: true }
);

export const FactorySettingsModel: Model<IFactorySettingsDocument> =
  (mongoose.models.FactorySettings as Model<IFactorySettingsDocument>) ||
  mongoose.model<IFactorySettingsDocument>('FactorySettings', FactorySettingsSchema);
