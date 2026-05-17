import mongoose, { Schema } from "mongoose";
import { IProject } from "./project.interface";

const projectSchema = new Schema<IProject>(
  {
    projectName: { type: String, required: true },
    projectId: { type: String, required: true, unique: true },

    clientKey: { type: String, required: true, unique: true, index: true },
    secretKey: { type: String, required: true, select: false },
    secretKeyEncrypted: { type: String, select: false },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    isActive: { type: Boolean, default: true },

    // Assigned user from license system
    assignedUserEmail: { type: String },
    assignedUserName: { type: String },
    assignedUserId: { type: String },
    packageName: { type: String },
    enabledGateways: [{ type: String }],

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
        configVersion: {
          type: String,
          enum: ["v1", "v2"],
          default: "v1",
        },
      },
      crypto: {
        enabled: { type: Boolean, default: false },
        apiUrl: { type: String },
        apiKey: { type: String, select: false },
        publicKey: { type: String },
        ipnKey: { type: String, select: false },
      },
      manual: {
        enabled: { type: Boolean, default: false },
        displayName: { type: String, default: "Manual" },
        qrImageUrl: { type: String },
        qrImageUrls: [{ type: String }],
        walletNumber: { type: String },
        bankName: { type: String },
        bankAccountNo: { type: String },
        routingNo: { type: String },
        instructions: { type: String },
        paymentInfo: { type: String },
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
