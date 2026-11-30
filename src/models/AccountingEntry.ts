import mongoose, { Schema } from 'mongoose';

const AccountingEntrySchema = new Schema(
  {
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: true,
      index: true,
    },
    dateKey: { type: String, required: true, trim: true, index: true },
    monthKey: { type: String, required: true, trim: true, index: true },
    year: { type: Number, required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    amountBdt: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

AccountingEntrySchema.index({ dateKey: -1, createdAt: -1 });

export const AccountingEntryModel =
  mongoose.models.AccountingEntry ||
  mongoose.model('AccountingEntry', AccountingEntrySchema);
