import { Types } from "mongoose";
import AppError from "../../ErrorHalper/AppError";
import { IProject } from "./project.interface";
import { Project } from "./project.model";

import { GatewayName } from "../transaction/transaction.interface";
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

  // Determine default gateway if not provided
  const enabled: GatewayName[] = [];
  if (gateways.sslcommerz?.enabled) enabled.push("sslcommerz");
  if (gateways.bkash?.enabled) enabled.push("bkash");
  if (gateways.stripe?.enabled) enabled.push("stripe");

  const defaultGateway: GatewayName | undefined =
    (payload as any).defaultGateway ??
    (enabled.length === 1
      ? enabled[0]
      : enabled.includes("sslcommerz")
        ? "sslcommerz"
        : enabled[0]);

  const encrypted = encryptProjectSecret(rawSecretKey);

  const project = await Project.create({
    ...payload,
    gateways,
    defaultGateway,
    clientKey,
    secretKey: hashSecretKey(rawSecretKey),
    secretKeyEncrypted: encrypted ?? undefined,
    projectId,
    createdBy: adminId,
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
) => {
  const filter: Record<string, any> = { createdBy: adminId };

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
    ].join(" "),
  );

  return projects;
};

export const ProjectServices = {
  createProject,
  getAllProjects,
};
