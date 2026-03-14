import mongoose, { Schema } from "mongoose";
import { ITransaction } from "./transaction.interface";

const transactionSchema = new Schema<ITransaction>(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    projectId: { type: String, required: true, index: true },

    gateway: {
      type: String,
      enum: ["sslcommerz", "bkash", "stripe"],
      required: true,
      index: true,
    },

    amount: { type: Number, required: true },
    currency: { type: String, default: "BDT" },
    status: {
      type: String,
      enum: ["pending", "success", "failed", "cancelled"],
      default: "pending",
      index: true,
    },

    customerName: { type: String },
    customerEmail: { type: String },
    customerPhone: { type: String },

    paymentData: { type: Schema.Types.Mixed },
    verificationData: { type: Schema.Types.Mixed },

    paidAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

// Use the existing "payments" collection for backward compatibility.
export const Transaction = mongoose.model<ITransaction>(
  "Transaction",
  transactionSchema,
  "payments",
);
