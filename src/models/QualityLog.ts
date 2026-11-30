import mongoose, { Schema, type Model } from 'mongoose';
import type { QualityStatus } from '../types/factory.js';

export interface IQualityLogDocument {
  dateKey: string;
  poNumber: string;
  buyerName: string;
  lineName: string;
  inspectedQty: number;
  passedQty: number;
  defectQty: number;
  defectType: string;
  inspectorName: string;
  status: QualityStatus;
  notes: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const QualityLogSchema = new Schema<IQualityLogDocument>(
  {
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    poNumber: { type: String, required: true, trim: true, maxlength: 60 },
    buyerName: { type: String, required: true, trim: true, maxlength: 120 },
    lineName: { type: String, required: true, trim: true, maxlength: 60 },
    inspectedQty: { type: Number, required: true, min: 1 },
    passedQty: { type: Number, required: true, min: 0 },
    defectQty: { type: Number, required: true, min: 0 },
    defectType: { type: String, default: 'None', trim: true, maxlength: 140 },
    inspectorName: { type: String, required: true, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: ['Passed', 'Rework Required', 'Hold'],
      default: 'Passed',
      required: true,
    },
    notes: { type: String, default: '', trim: true, maxlength: 600 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

QualityLogSchema.index({ dateKey: -1, createdAt: -1 });

export const QualityLogModel: Model<IQualityLogDocument> =
  (mongoose.models.QualityLog as Model<IQualityLogDocument>) ||
  mongoose.model<IQualityLogDocument>('QualityLog', QualityLogSchema);
