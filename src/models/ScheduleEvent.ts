import mongoose, { Schema, type Model } from 'mongoose';
import type { ScheduleCategory, ScheduleStatus } from '../types/factory.js';

export interface IScheduleEventDocument {
  title: string;
  category: ScheduleCategory;
  dateKey: string;
  startTime: string;
  endTime: string;
  lineOrBuyer: string;
  quantityPcs?: number;
  assignedLead: string;
  notes: string;
  status: ScheduleStatus;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const ScheduleEventSchema = new Schema<IScheduleEventDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: {
      type: String,
      enum: [
        'Buyer Inspection',
        'Shipment Dispatch',
        'Line Target Review',
        'Compliance Audit',
        'Fabric In-House',
        'Staff Briefing',
        'Holiday',
      ],
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    lineOrBuyer: { type: String, required: true, trim: true, maxlength: 120 },
    quantityPcs: { type: Number, min: 0 },
    assignedLead: { type: String, required: true, trim: true, maxlength: 120 },
    notes: { type: String, default: '', trim: true, maxlength: 800 },
    status: {
      type: String,
      enum: ['Scheduled', 'In Progress', 'Completed'],
      default: 'Scheduled',
      required: true,
    },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const ScheduleEventModel: Model<IScheduleEventDocument> =
  (mongoose.models.ScheduleEvent as Model<IScheduleEventDocument>) ||
  mongoose.model<IScheduleEventDocument>('ScheduleEvent', ScheduleEventSchema);
