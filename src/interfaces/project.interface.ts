import { Types } from "mongoose";

export interface IProject {
  projectName: string;
  projectId: string;

  clientKey: string;
  secretKey: string; // stored as SHA-256 hash

  createdBy: Types.ObjectId;
  isActive: boolean;

  // SSLCommerz credentials
  sslStoreId: string;
  sslStorePass: string;
  sslPaymentApi: string;
  sslValidationApi: string;

  // Frontend redirect URLs
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
}
