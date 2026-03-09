import AppError from "../ErrorHalper/AppError";
import { Payment } from "../models/payment.model";
import { Project } from "../models/project.model";
import { IProject } from "../interfaces/project.interface";
import { CreatePaymentInput } from "../validations/payment.validation";
import { generateTransactionId } from "../utils/payment.utils";
import { sslCommerzService } from "./sslcommerz.service";

// Remove verbose fields from gateway responses before persisting
const sanitizeGatewayData = (raw: any) => {
  if (!raw || typeof raw !== "object") return raw;
  const copy: Record<string, any> = { ...raw };
  if (copy.desc) delete copy.desc;
  if (copy.storeLogo) delete copy.storeLogo;
  if (copy.storeBanner) delete copy.storeBanner;
  return copy;
};

const createPayment = async (input: CreatePaymentInput, project: IProject) => {
  const transactionId = generateTransactionId();
  const baseUrl = process.env.SERVER_URL;

  const gateway = await sslCommerzService.sslCommerzPaymentInit({
    paymentApi: project.sslPaymentApi,
    storeId: project.sslStoreId,
    storePass: project.sslStorePass,
    amount: input.amount,
    transactionId,
    // Backend callbacks auto-generated — no user config needed
    successUrl: `${baseUrl}/api/v1/payment/success`,
    failUrl: `${baseUrl}/api/v1/payment/fail`,
    cancelUrl: `${baseUrl}/api/v1/payment/cancel`,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
  });

  if (!gateway.success) {
    throw new AppError(500, "Payment initialization failed");
  }

  const sanitizedGateway = sanitizeGatewayData(gateway.data);

  await Payment.create({
    transactionId,
    projectId: project.projectId,
    amount: input.amount,
    currency: "BDT",
    status: "pending",
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    gatewayData: sanitizedGateway,
  });

  return {
    transactionId,
    gatewayUrl: gateway.gatewayUrl,
  };
};

// sslcommerz callback handlers
const handleSuccess = async (
  body: Record<string, string>,
): Promise<{ redirectUrl: string }> => {
  const { tran_id, val_id } = body;

  if (!tran_id || !val_id) {
    throw new AppError(400, "Missing required payment parameters");
  }

  const payment = await Payment.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  const project = await Project.findOne({ projectId: payment.projectId });
  if (!project) throw new AppError(404, "Project not found");

  // Idempotent — already finalised, just redirect
  if (payment.status !== "pending") {
    const url =
      payment.status === "success" ? project.successUrl : project.failUrl;
    return {
      redirectUrl: `${url}?transactionId=${tran_id}&status=${payment.status}`,
    };
  }

  // Validate the transaction with SSLCommerz
  const validation = await sslCommerzService.validatePayment(
    val_id,
    project.sslValidationApi,
    project.sslStoreId,
    project.sslStorePass,
  );

  if (
    validation.success &&
    ["VALID", "VALIDATED"].includes(validation.data?.status)
  ) {
    await Payment.updateOne(
      { transactionId: tran_id, status: "pending" },
      {
        status: "success",
        validationData: validation.data,
        paidAt: new Date(),
      },
    );

    return {
      redirectUrl: `${project.successUrl}?transactionId=${tran_id}&status=success&amount=${payment.amount}`,
    };
  }

  // SSLCommerz validation failed
  await Payment.updateOne(
    { transactionId: tran_id, status: "pending" },
    { status: "failed", validationData: validation.data },
  );

  return {
    redirectUrl: `${project.failUrl}?transactionId=${tran_id}&status=failed`,
  };
};

const handleFail = async (
  body: Record<string, string>,
): Promise<{ redirectUrl: string }> => {
  const { tran_id } = body;
  if (!tran_id) throw new AppError(400, "Transaction ID is required");

  const payment = await Payment.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  const project = await Project.findOne({ projectId: payment.projectId });
  if (!project) throw new AppError(404, "Project not found");

  // Only downgrade from pending — never overwrite a success
  if (payment.status === "pending") {
    const sanitized = sanitizeGatewayData(body as any);
    await Payment.updateOne(
      { transactionId: tran_id, status: "pending" },
      { status: "failed", gatewayData: sanitized },
    );
  }

  return {
    redirectUrl: `${project.failUrl}?transactionId=${tran_id}&status=failed`,
  };
};

const handleCancel = async (
  body: Record<string, string>,
): Promise<{ redirectUrl: string }> => {
  const { tran_id } = body;
  if (!tran_id) throw new AppError(400, "Transaction ID is required");

  const payment = await Payment.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  const project = await Project.findOne({ projectId: payment.projectId });
  if (!project) throw new AppError(404, "Project not found");

  if (payment.status === "pending") {
    const sanitized = sanitizeGatewayData(body as any);
    await Payment.updateOne(
      { transactionId: tran_id, status: "pending" },
      { status: "cancelled", gatewayData: sanitized },
    );
  }

  return {
    redirectUrl: `${project.cancelUrl}?transactionId=${tran_id}&status=cancelled`,
  };
};

// Query helpers

const getPaymentsByProject = async (projectId: string) => {
  return Payment.find({ projectId }).sort({ createdAt: -1 });
};

const getPaymentByTransactionId = async (
  transactionId: string,
  projectId: string,
) => {
  const payment = await Payment.findOne({ transactionId, projectId });
  if (!payment) throw new AppError(404, "Transaction not found");
  return payment;
};

export const PaymentService = {
  createPayment,
  handleSuccess,
  handleFail,
  handleCancel,
  getPaymentsByProject,
  getPaymentByTransactionId,
};
