import AppError from "../../ErrorHalper/AppError";
import { IProject } from "../project/project.interface";
import { GatewayName } from "../transaction/transaction.interface";

interface InitContext {
  transaction: {
    transactionId: string;
    amount: number;
    currency?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
  };
  project: IProject;
  baseUrl: string;
}

type InitPayloadBuilder = (context: InitContext) => Record<string, unknown>;

const buildSslCommerzPayload: InitPayloadBuilder = ({
  transaction,
  baseUrl,
}) => ({
  amount: transaction.amount,
  transactionId: transaction.transactionId,
  successUrl: `${baseUrl}/api/v1/payment/success`,
  failUrl: `${baseUrl}/api/v1/payment/fail`,
  cancelUrl: `${baseUrl}/api/v1/payment/cancel`,
  customerName: transaction.customerName,
  customerEmail: transaction.customerEmail,
  customerPhone: transaction.customerPhone,
});

const buildBkashPayload: InitPayloadBuilder = ({ transaction }) => ({
  amount: transaction.amount,
  currency: (transaction.currency ?? "BDT").toUpperCase(),
  transactionId: transaction.transactionId,
});

const buildStripePayload: InitPayloadBuilder = ({ transaction, project }) => ({
  amount: transaction.amount,
  currency: (transaction.currency ?? "BDT").toUpperCase(),
  transactionId: transaction.transactionId,
  projectId: project.projectId,
  successUrl: `${project.successUrl}?transactionId=${transaction.transactionId}`,
  cancelUrl: `${project.cancelUrl}?transactionId=${transaction.transactionId}`,
});

const buildManualPayload: InitPayloadBuilder = ({ transaction, project }) => ({
  transactionId: transaction.transactionId,
  amount: transaction.amount,
  currency: (transaction.currency ?? "BDT").toUpperCase(),
  successUrl: project.successUrl,
});

const INIT_PAYLOAD_BUILDERS: Record<GatewayName, InitPayloadBuilder> = {
  sslcommerz: buildSslCommerzPayload,
  bkash: buildBkashPayload,
  stripe: buildStripePayload,
  manual: buildManualPayload,
};

export const buildGatewayInitPayload = (
  gatewayName: GatewayName,
  context: InitContext,
): Record<string, unknown> => {
  const builder = INIT_PAYLOAD_BUILDERS[gatewayName];
  if (!builder) {
    throw new AppError(400, `Unsupported gateway init builder: ${gatewayName}`);
  }
  return builder(context);
};
