import mongoose, { Schema, type Model } from 'mongoose';
import type { Department, ShiftType, WorkerStatus } from '../types/factory.js';

export interface IWorkerDocument {
  employeeId: string;
  fullName: string;
  designation: string;
  salaryCategory: string;
  department: Department;
  lineAssignment: string;
  phone: string;
  email?: string;
  address: string;
  nidNumber: string;
  joiningDate: string;
  experienceYears: number;
  skills: string[];
  certifications: string[];
  education: string;
  monthlyWageBdt: number;
  shift: ShiftType;
  status: WorkerStatus;
  photoUrl?: string;
  nidFrontPhoto?: string;
  nidBackPhoto?: string;
  summary: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const WorkerSchema = new Schema<IWorkerDocument>(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120, index: true },
    designation: { type: String, required: true, trim: true, maxlength: 120, index: true },
    salaryCategory: {
      type: String,
      required: true,
      trim: true,
      default: 'Category B',
      maxlength: 60,
      index: true,
    },
    department: {
      type: String,
      enum: [
        'Cutting',
        'Sewing',
        'Finishing & Ironing',
        'Quality Assurance',
        'Merchandising',
        'Administration',
      ],
      required: true,
    },
    lineAssignment: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, required: true, trim: true, maxlength: 40, index: true },
    email: { type: String, trim: true, maxlength: 120 },
    address: { type: String, required: true, trim: true, maxlength: 240 },
    nidNumber: { type: String, required: true, trim: true, maxlength: 40, index: true },
    joiningDate: { type: String, required: true, trim: true },
    experienceYears: { type: Number, required: true, min: 0, max: 60 },
    skills: { type: [String], default: [] },
    certifications: { type: [String], default: [] },
    education: { type: String, required: true, trim: true, maxlength: 200 },
    monthlyWageBdt: { type: Number, required: true, min: 0 },
    shift: {
      type: String,
      enum: ['Day', 'Night', 'General'],
      default: 'Day',
      required: true,
    },
    status: {
      type: String,
      enum: ['Active', 'On Leave', 'Inactive'],
      default: 'Active',
      required: true,
    },
    photoUrl: { type: String },
    nidFrontPhoto: { type: String },
    nidBackPhoto: { type: String },
    summary: { type: String, required: true, trim: true, maxlength: 1000 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const WorkerModel: Model<IWorkerDocument> =
  (mongoose.models.Worker as Model<IWorkerDocument>) ||
  mongoose.model<IWorkerDocument>('Worker', WorkerSchema);
