import mongoose, { Schema, type Model } from 'mongoose';
import type { AttendanceStatus } from '../types/factory.js';

export interface IAttendanceDocument {
  workerId: string;
  employeeId: string;
  workerName: string;
  designation: string;
  salaryCategory: string;
  dateKey: string;
  monthKey: string;
  status: AttendanceStatus;
  overtimeHours: number;
  notes: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendanceDocument>(
  {
    workerId: { type: String, required: true, trim: true, index: true },
    employeeId: { type: String, required: true, trim: true, index: true },
    workerName: { type: String, required: true, trim: true, maxlength: 120 },
    designation: { type: String, required: true, trim: true, maxlength: 120 },
    salaryCategory: { type: String, required: true, trim: true, maxlength: 60 },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
      index: true,
    },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Leave', 'Weekly Off', 'Holiday'],
      default: 'Present',
      required: true,
    },
    overtimeHours: { type: Number, required: true, min: 0, max: 16, default: 0 },
    notes: { type: String, default: '', trim: true, maxlength: 400 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

AttendanceSchema.index({ workerId: 1, dateKey: 1 }, { unique: true });

export const AttendanceModel: Model<IAttendanceDocument> =
  (mongoose.models.Attendance as Model<IAttendanceDocument>) ||
  mongoose.model<IAttendanceDocument>('Attendance', AttendanceSchema);
