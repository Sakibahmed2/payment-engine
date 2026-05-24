import { Types } from "mongoose";

export interface IGatewaySSLCommerz {
  enabled: boolean;

  storeId: string;
  storePass: string;

  paymentApi: string;
  validationApi: string;
}

export interface IGatewayBkash {
  enabled: boolean;

  appKey: string;
  appSecret: string;

  username: string;
  password: string;

  callbackUrl: string;
}

export interface IGatewayStripe {
  enabled: boolean;

  secretKey: string;
  webhookSecret: string;
  configVersion?: "v1" | "v2";
}

export interface IGatewayCrypto {
  enabled: boolean;
  apiUrl?: string;
  apiKey?: string;
  publicKey?: string;
  ipnKey?: string;
}

export interface IGatewayManual {
  enabled: boolean;
  displayName?: string;
  qrImageUrl?: string;
  qrImageUrls?: string[];
  walletNumber?: string;
  bankName?: string;
  bankAccountNo?: string;
  routingNo?: string;
  instructions?: string;
  paymentInfo?: string;
}

export interface IProject {
  projectName: string;
  projectId: string;

  clientKey?: string;
  secretKey?: string; // stored as bcrypt hash
  secretKeyEncrypted?: string; // stored as encrypted raw secret (admin UI only)

  createdBy: Types.ObjectId;
  isActive: boolean;

  // Assigned user from license system
  assignedUserEmail?: string;
  assignedUserName?: string;
  assignedUserId?: string;
  packageName?: string; // License package name (e.g., "Premium")
  enabledGateways?: string[]; // Gateway keys enabled by license (e.g., ["sslcommerz", "stripe"])

  gateways: {
    sslcommerz: IGatewaySSLCommerz;
    bkash: IGatewayBkash;
    stripe: IGatewayStripe;
    crypto?: IGatewayCrypto;
    manual?: IGatewayManual;
  };

  // Frontend redirect URLs
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
}
