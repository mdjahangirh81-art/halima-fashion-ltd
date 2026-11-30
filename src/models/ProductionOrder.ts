import mongoose, { Schema, type Model } from 'mongoose';
import type { OrderStatus } from '../types/factory.js';

export interface IProductionOrderDocument {
  poNumber: string;
  buyerName: string;
  styleName: string;
  garmentType: string;
  lineName: string;
  targetQty: number;
  completedQty: number;
  efficiencyPct: number;
  shipmentDate: string;
  status: OrderStatus;
  merchandiser: string;
  notes: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProductionOrderSchema = new Schema<IProductionOrderDocument>(
  {
    poNumber: { type: String, required: true, unique: true, trim: true },
    buyerName: { type: String, required: true, trim: true, maxlength: 120 },
    styleName: { type: String, required: true, trim: true, maxlength: 140 },
    garmentType: { type: String, required: true, trim: true, maxlength: 100 },
    lineName: { type: String, required: true, trim: true, maxlength: 60 },
    targetQty: { type: Number, required: true, min: 1 },
    completedQty: { type: Number, required: true, min: 0, default: 0 },
    efficiencyPct: { type: Number, required: true, min: 0, max: 150, default: 80 },
    shipmentDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    status: {
      type: String,
      enum: ['Planned', 'Cutting', 'Sewing', 'Finishing', 'Ready to Ship'],
      default: 'Planned',
      required: true,
    },
    merchandiser: { type: String, required: true, trim: true, maxlength: 120 },
    notes: { type: String, default: '', trim: true, maxlength: 800 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const ProductionOrderModel: Model<IProductionOrderDocument> =
  (mongoose.models.ProductionOrder as Model<IProductionOrderDocument>) ||
  mongoose.model<IProductionOrderDocument>('ProductionOrder', ProductionOrderSchema);
