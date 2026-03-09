import mongoose, { Schema } from "mongoose";
import { IPayment } from "../interfaces/payment.interface";

const paymentSchema = new Schema<IPayment>(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    projectId: { type: String, required: true, index: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: "BDT" },
    status: {
      type: String,
      enum: ["pending", "success", "failed", "cancelled"],
      default: "pending",
    },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    gatewayData: { type: Schema.Types.Mixed },
    validationData: { type: Schema.Types.Mixed },
    paidAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

export const Payment = mongoose.model<IPayment>("Payment", paymentSchema);
