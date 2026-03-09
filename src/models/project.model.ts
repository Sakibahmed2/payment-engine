import mongoose, { Schema } from "mongoose";
import { IProject } from "../interfaces/project.interface";

const projectSchema = new Schema<IProject>(
  {
    projectName: { type: String, required: true },
    projectId: { type: String, required: true, unique: true },

    clientKey: { type: String, required: true, unique: true, index: true },
    secretKey: { type: String, required: true, select: false },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    isActive: { type: Boolean, default: true },

    // SSLCommerz credentials
    sslStoreId: { type: String, required: true },
    sslStorePass: { type: String, required: true },
    sslPaymentApi: { type: String, required: true },
    sslValidationApi: { type: String, required: true },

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
