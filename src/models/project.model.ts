import mongoose, { Schema } from "mongoose";
import { IProject } from "../interfaces/project.interface";

const projectSchema = new Schema<IProject>(
  {
    projectName: {
      type: String,
      required: true,
    },
    projectId: {
      type: String,
      required: true,
      unique: true,
    },

    clientKey: {
      type: String,
      required: true,
      unique: true,
    },
    secretKey: {
      type: String,
      required: true,
    },

    sslStoreId: {
      type: String,
      required: true,
    },
    sslStorePass: {
      type: String,
      required: true,
    },
    sslPaymentApi: {
      type: String,
      required: true,
    },
    sslValidationApi: {
      type: String,
      required: true,
    },

    successBackendUrl: {
      type: String,
      required: true,
    },
    failBackendUrl: {
      type: String,
      required: true,
    },
    cancelBackendUrl: {
      type: String,
      required: true,
    },

    successFrontendUrl: {
      type: String,
      required: true,
    },
    failFrontendUrl: {
      type: String,
      required: true,
    },
    cancelFrontendUrl: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Project = mongoose.model<IProject>("Project", projectSchema);
