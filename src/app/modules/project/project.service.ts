import { Types } from "mongoose";
import AppError from "../../ErrorHalper/AppError";
import { IProject } from "./project.interface";
import { Project } from "./project.model";
import { USER_ROLE } from "../user/user.interface";

import {
  generateClientKey,
  generateProjectId,
  generateSecretKey,
  hashSecretKey,
} from "../../utils/generateKeys";
import { encryptProjectSecret } from "../../utils/secretVault";

const createProject = async (
  payload: Partial<IProject>,
  adminId: Types.ObjectId,
) => {
  const existingProject = await Project.findOne({
    projectName: payload.projectName,
  });

  if (existingProject) {
    throw new AppError(409, "Project with the same name already exists");
  }

  const clientKey = generateClientKey();
  const rawSecretKey = generateSecretKey();
  const projectId = generateProjectId();

  // Backward compatibility: accept legacy SSLCommerz fields and map into gateways
  const legacyAny = payload as any;
  const legacySslPresent =
    !!legacyAny.sslStoreId ||
    !!legacyAny.sslStorePass ||
    !!legacyAny.sslPaymentApi ||
    !!legacyAny.sslValidationApi;

  const gateways: any = payload.gateways ? { ...payload.gateways } : {};
  gateways.sslcommerz = gateways.sslcommerz ?? {
    enabled: false,
  };
  gateways.bkash = gateways.bkash ?? { enabled: false };
  gateways.stripe = gateways.stripe ?? { enabled: false };
  gateways.crypto = gateways.crypto ?? {
    enabled: false,
    apiUrl: process.env.NOWPAYMENTS_API_URL,
  };

  if (legacySslPresent) {
    gateways.sslcommerz = {
      enabled: true,
      storeId: gateways.sslcommerz.storeId ?? legacyAny.sslStoreId,
      storePass: gateways.sslcommerz.storePass ?? legacyAny.sslStorePass,
      paymentApi: gateways.sslcommerz.paymentApi ?? legacyAny.sslPaymentApi,
      validationApi:
        gateways.sslcommerz.validationApi ?? legacyAny.sslValidationApi,
    };
  }

  const encrypted = encryptProjectSecret(rawSecretKey);

  const project = await Project.create({
    ...payload,
    gateways,
    clientKey,
    secretKey: hashSecretKey(rawSecretKey),
    secretKeyEncrypted: encrypted ?? undefined,
    projectId,
    createdBy: adminId,
    assignedUserEmail: (payload as any).assignedUserEmail,
    assignedUserName: (payload as any).assignedUserName,
    assignedUserId: (payload as any).assignedUserId,
    packageName: (payload as any).packageName,
    enabledGateways: (payload as any).enabledGateways,
  });

  // Return raw secretKey ONLY on creation (it's hashed in DB)
  return {
    projectName: project.projectName,
    projectId: project.projectId,
    clientKey: project.clientKey,
    secretKey: rawSecretKey,
  };
};

const getAllProjects = async (
  query: Record<string, string>,
  adminId: Types.ObjectId,
  role: USER_ROLE,
) => {
  const filter: Record<string, any> = {};

  if (role !== USER_ROLE.SUPER_ADMIN) {
    filter.createdBy = adminId;
  }

  if (query.projectId) {
    filter.projectId = query.projectId;
  }

  if (query.projectName) {
    filter.projectName = { $regex: query.projectName, $options: "i" };
  }

  const projects = await Project.find(filter).select(
    [
      "-secretKey",
      "-gateways.sslcommerz.storePass",
      "-gateways.bkash.appSecret",
      "-gateways.bkash.password",
      "-gateways.stripe.secretKey",
      "-gateways.stripe.webhookSecret",
      "-gateways.crypto.apiKey",
      "-gateways.crypto.ipnKey",
    ].join(" "),
  );

  return projects;
};

export const ProjectServices = {
  createProject,
  getAllProjects,
};
