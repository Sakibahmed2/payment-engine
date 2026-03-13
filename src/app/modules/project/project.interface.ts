import { Types } from "mongoose";
import { GatewayName } from "../transaction/transaction.interface";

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
}

export interface IProject {
  projectName: string;
  projectId: string;

  clientKey: string;
  secretKey: string; // stored as bcrypt hash
  secretKeyEncrypted?: string; // stored as encrypted raw secret (admin UI only)

  createdBy: Types.ObjectId;
  isActive: boolean;

  // Used when client doesn't specify a gateway in /payment/create
  defaultGateway?: GatewayName;

  gateways: {
    sslcommerz: IGatewaySSLCommerz;
    bkash: IGatewayBkash;
    stripe: IGatewayStripe;
  };

  // Frontend redirect URLs
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
}
