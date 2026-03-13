import AppError from "../../ErrorHalper/AppError";
import { IPaymentGateway } from "./gateway.interface";
import { IProject } from "../project/project.interface";
import { GatewayName } from "../transaction/transaction.interface";
import { createBkashGateway } from "./bkash.gateway";
import { createSSLCommerzGateway } from "./sslcommerz.gateway";
import { createStripeGateway } from "./stripe.gateway";

export const GatewayFactory = {
  getGateway(gatewayName: GatewayName, project: IProject): IPaymentGateway {
    if (!project.gateways) {
      throw new AppError(400, "No gateway configuration found for project");
    }

    switch (gatewayName) {
      case "sslcommerz": {
        const cfg = project.gateways.sslcommerz;
        if (!cfg?.enabled) {
          throw new AppError(400, "Requested gateway sslcommerz is disabled");
        }
        if (
          !cfg.storeId ||
          !cfg.storePass ||
          !cfg.paymentApi ||
          !cfg.validationApi
        ) {
          throw new AppError(400, "SSLCommerz credentials are incomplete");
        }
        return createSSLCommerzGateway({
          storeId: cfg.storeId,
          storePass: cfg.storePass,
          paymentApi: cfg.paymentApi,
          validationApi: cfg.validationApi,
        });
      }

      case "bkash": {
        const cfg = project.gateways.bkash;
        if (!cfg?.enabled) {
          throw new AppError(400, "Requested gateway bkash is disabled");
        }
        if (!cfg.appKey || !cfg.appSecret || !cfg.username || !cfg.password) {
          throw new AppError(400, "bKash credentials are incomplete");
        }
        const callbackUrl =
          cfg.callbackUrl ||
          (() => {
            const baseUrl = process.env.SERVER_URL;
            if (!baseUrl) {
              throw new AppError(
                500,
                "SERVER_URL is required to auto-generate bKash callback URL",
              );
            }
            return `${baseUrl}/api/v1/payment/bkash/callback`;
          })();

        return createBkashGateway({
          appKey: cfg.appKey,
          appSecret: cfg.appSecret,
          username: cfg.username,
          password: cfg.password,
          callbackUrl,
        });
      }

      case "stripe": {
        const cfg = project.gateways.stripe;
        if (!cfg?.enabled) {
          throw new AppError(400, "Requested gateway stripe is disabled");
        }
        if (!cfg.secretKey) {
          throw new AppError(400, "Stripe credentials are incomplete");
        }
        return createStripeGateway({
          secretKey: cfg.secretKey,
          webhookSecret: cfg.webhookSecret,
        });
      }

      default:
        throw new AppError(400, "Unsupported payment gateway");
    }
  },
};
