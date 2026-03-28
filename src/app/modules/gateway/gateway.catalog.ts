import AppError from "../../ErrorHalper/AppError";
import { IProject } from "../project/project.interface";
import { GatewayName } from "../transaction/transaction.interface";
import { createBkashGateway } from "./bkash.gateway";
import { createManualGateway } from "./manual.gateway";
import { createSSLCommerzGateway } from "./sslcommerz.gateway";
import { createStripeGateway } from "./stripe.gateway";
import { createCryptoGateway } from "./crypto.gateway";
import { IPaymentGateway } from "./gateway.interface";
import { APP_PATHS, buildAbsoluteUrl } from "../../config/url.config";

export interface GatewayOption {
  name: GatewayName;
  label: string;
  description: string;
  iconClass: string;
  logoClass: string;
}

interface GatewayCatalogItem {
  option: GatewayOption;
  isEnabled: (project: IProject) => boolean;
  createGateway: (project: IProject) => IPaymentGateway;
}

const getServerUrl = (): string => {
  const baseUrl = process.env.SERVER_URL;
  if (!baseUrl) {
    throw new AppError(
      500,
      "SERVER_URL is required to auto-generate bKash callback URL",
    );
  }
  return baseUrl;
};

const validateSslCommerzConfig = (project: IProject) => {
  const cfg = project.gateways?.sslcommerz;
  if (!cfg?.enabled) {
    throw new AppError(400, "Requested gateway sslcommerz is disabled");
  }
  if (!cfg.storeId || !cfg.storePass || !cfg.paymentApi || !cfg.validationApi) {
    throw new AppError(400, "SSLCommerz credentials are incomplete");
  }
  return cfg;
};

const validateBkashConfig = (project: IProject) => {
  const cfg = project.gateways?.bkash;
  if (!cfg?.enabled) {
    throw new AppError(400, "Requested gateway bkash is disabled");
  }
  if (!cfg.appKey || !cfg.appSecret || !cfg.username || !cfg.password) {
    throw new AppError(400, "bKash credentials are incomplete");
  }
  return {
    ...cfg,
    callbackUrl:
      cfg.callbackUrl ||
      buildAbsoluteUrl(getServerUrl(), APP_PATHS.paymentBkashCallback),
  };
};

const validateStripeConfig = (project: IProject) => {
  const cfg = project.gateways?.stripe;
  if (!cfg?.enabled) {
    throw new AppError(400, "Requested gateway stripe is disabled");
  }
  if (!cfg.secretKey) {
    throw new AppError(400, "Stripe credentials are incomplete");
  }
  return cfg;
};

const validateManualConfig = (project: IProject) => {
  const cfg = project.gateways?.manual;
  if (!cfg?.enabled) {
    throw new AppError(400, "Requested gateway manual is disabled");
  }
  return cfg;
};

const validateCryptoConfig = (project: IProject) => {
  const cfg = project.gateways?.crypto;

  if (!cfg?.enabled) {
    throw new AppError(400, "Requested gateway crypto is disabled");
  }

  const apiKey = cfg?.apiKey || process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) {
    throw new AppError(
      400,
      "NOWPayments API key is missing in project config or environment",
    );
  }

  return {
    apiKey,
    baseUrl: cfg?.apiUrl || process.env.NOWPAYMENTS_API_URL,
    ipnKey: cfg?.ipnKey || process.env.NOWPAYMENTS_IPN_KEY,
  };
};

export const GATEWAY_CATALOG: Record<GatewayName, GatewayCatalogItem> = {
  sslcommerz: {
    option: {
      name: "sslcommerz",
      label: "SSLCommerz",
      description: "Cards, mobile banking and wallets",
      iconClass: "bi bi-credit-card-2-front",
      logoClass: "sslcommerz",
    },
    isEnabled: (project) => Boolean(project.gateways?.sslcommerz?.enabled),
    createGateway: (project) => {
      const cfg = validateSslCommerzConfig(project);
      return createSSLCommerzGateway({
        storeId: cfg.storeId,
        storePass: cfg.storePass,
        paymentApi: cfg.paymentApi,
        validationApi: cfg.validationApi,
      });
    },
  },
  bkash: {
    option: {
      name: "bkash",
      label: "bKash",
      description: "Mobile wallet payments",
      iconClass: "bi bi-phone",
      logoClass: "bkash",
    },
    isEnabled: (project) => Boolean(project.gateways?.bkash?.enabled),
    createGateway: (project) => {
      const cfg = validateBkashConfig(project);
      return createBkashGateway({
        appKey: cfg.appKey,
        appSecret: cfg.appSecret,
        username: cfg.username,
        password: cfg.password,
        callbackUrl: cfg.callbackUrl,
      });
    },
  },
  stripe: {
    option: {
      name: "stripe",
      label: "Stripe",
      description: "International cards and wallets",
      iconClass: "bi bi-globe2",
      logoClass: "stripe",
    },
    isEnabled: (project) => Boolean(project.gateways?.stripe?.enabled),
    createGateway: (project) => {
      const cfg = validateStripeConfig(project);
      return createStripeGateway({
        secretKey: cfg.secretKey,
        webhookSecret: cfg.webhookSecret,
        configVersion: cfg.configVersion,
      });
    },
  },
  crypto: {
    option: {
      name: "crypto",
      label: "Crypto",
      description: "Cryptocurrency payments via NOWPayments",
      iconClass: "bi bi-currency-bitcoin",
      logoClass: "crypto",
    },
    isEnabled: (project) => Boolean(project.gateways?.crypto?.enabled),
    createGateway: (project) => {
      const cfg = validateCryptoConfig(project);
      return createCryptoGateway({
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        ipnKey: cfg.ipnKey,
      });
    },
  },
  manual: {
    option: {
      name: "manual",
      label: "Manual",
      description: "Manual approval or cash collection flow",
      iconClass: "bi bi-person-check",
      logoClass: "manual",
    },
    isEnabled: (project) => Boolean(project.gateways?.manual?.enabled),
    createGateway: (project) => {
      validateManualConfig(project);
      return createManualGateway();
    },
  },
};

export const GATEWAY_NAMES = Object.keys(GATEWAY_CATALOG) as GatewayName[];

export const getEnabledGatewayNames = (project: IProject): GatewayName[] => {
  return GATEWAY_NAMES.filter((name) =>
    GATEWAY_CATALOG[name].isEnabled(project),
  );
};

export const getGatewayOptions = (
  gatewayNames: GatewayName[],
): GatewayOption[] => {
  return gatewayNames.map((name) => GATEWAY_CATALOG[name].option);
};
