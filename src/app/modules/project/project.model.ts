import mongoose, { Schema } from "mongoose";
import { IProject } from "./project.interface";

const projectSchema = new Schema<IProject>(
  {
    projectName: { type: String, required: true },
    projectId: { type: String, required: true, unique: true },

    clientKey: { type: String, required: true, unique: true, index: true },
    secretKey: { type: String, required: true, select: false },
    secretKeyEncrypted: { type: String, select: false },

    defaultGateway: {
      type: String,
      enum: ["sslcommerz", "bkash", "stripe"],
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    isActive: { type: Boolean, default: true },

    // Payment gateway configurations
    gateways: {
      sslcommerz: {
        enabled: { type: Boolean, default: false },
        storeId: { type: String },
        storePass: { type: String, select: false },
        paymentApi: { type: String },
        validationApi: { type: String },
      },
      bkash: {
        enabled: { type: Boolean, default: false },
        appKey: { type: String },
        appSecret: { type: String, select: false },
        username: { type: String },
        password: { type: String, select: false },
        callbackUrl: { type: String },
      },
      stripe: {
        enabled: { type: Boolean, default: false },
        secretKey: { type: String, select: false },
        webhookSecret: { type: String, select: false },
      },
    },

    // Frontend redirect URLs
    successUrl: { type: String, required: true },
    failUrl: { type: String, required: true },
    cancelUrl: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Project = mongoose.model<IProject>("Project", projectSchema);
