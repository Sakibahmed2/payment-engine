import AppError from "../../ErrorHalper/AppError";
import { Transaction } from "../transaction/transaction.model";
import { Project } from "../project/project.model";
import { IProject } from "../project/project.interface";
import { CreatePaymentInput } from "./payment.validation";
import { generateTransactionId } from "../../utils/payment.utils";
import { GatewayFactory } from "../gateway/gateway.factory";
import { GatewayName } from "../transaction/transaction.interface";
import { IPaymentFilters } from "./payment.interface";
import { buildGatewayInitPayload } from "../gateway/gateway.init-payload";
import { runGatewayAction } from "../gateway/gateway.executor";
import { APP_PATHS, buildAbsoluteUrl } from "../../config/url.config";

// Remove verbose fields from gateway responses before persisting
const sanitizeGatewayData = (raw: any) => {
  if (!raw || typeof raw !== "object") return raw;
  const copy: Record<string, any> = { ...raw };
  if (copy.desc) delete copy.desc;
  if (copy.storeLogo) delete copy.storeLogo;
  if (copy.storeBanner) delete copy.storeBanner;
  return copy;
};

const normalizeGatewayInitError = (gatewayName: GatewayName, error: any) => {
  const rawMessage = String(
    error?.message || "Payment gateway request failed",
  ).trim();

  if (gatewayName === "stripe") {
    const lower = rawMessage.toLowerCase();
    if (lower.includes("minimum amount") || lower.includes("at least")) {
      return rawMessage;
    }
    if (lower.includes("stripe rejected the request")) {
      return rawMessage;
    }
  }

  if (rawMessage.includes("404")) {
    if (gatewayName === "sslcommerz") {
      return `Unable to start SSLCommerz configured API endpoint was not found (404). Please verify payment API URL in project settings.`;
    }
    if (gatewayName === "bkash") {
      return `Unable to start bKash configured API endpoint was not found (404). Please verify bKash base URL/configuration.`;
    }
  }

  if (rawMessage.toLowerCase().includes("authentication")) {
    return `Unable to start ${gatewayName} payment due to authentication failure. Please verify gateway credentials.`;
  }

  return rawMessage;
};

const createPayment = async (input: CreatePaymentInput, project: IProject) => {
  const transactionId = input.transactionId ?? generateTransactionId();
  const baseUrl = process.env.SERVER_URL;

  if (!baseUrl) {
    throw new AppError(500, "SERVER_URL is not configured");
  }

  // Return pending payload (no DB persistence). Controller will store in session.
  const pendingPayload = {
    tempId: transactionId,
    projectId: project.projectId,
    amount: input.amount,
    currency: input.currency ?? "BDT",
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    raw: input,
  };
  // Persist the transaction immediately with `pending` status.
  await Transaction.create({
    transactionId: pendingPayload.tempId,
    projectId: pendingPayload.projectId,
    amount: pendingPayload.amount,
    currency: pendingPayload.currency,
    status: "pending",
    customerName: pendingPayload.customerName as string,
    customerEmail: pendingPayload.customerEmail as string,
    customerPhone: pendingPayload.customerPhone as string,
    paymentData: {},
  });

  return {
    transactionId,
    checkoutUrl: buildAbsoluteUrl(
      baseUrl,
      `${APP_PATHS.checkoutBase}/${transactionId}`,
    ),
  } as any;
};

// Initialize a previously-created pending transaction with a chosen gateway
const initializeGatewayForTransaction = async (
  transactionId: string,
  gatewayName: GatewayName,
) => {
  if (!gatewayName) {
    throw new AppError(400, "Please choose a payment gateway.");
  }

  const tx = await Transaction.findOne({ transactionId });
  if (!tx) throw new AppError(404, "Transaction not found");
  if (tx.status !== "pending")
    throw new AppError(400, "Transaction already finalised");

  const project = await Project.findOne({ projectId: tx.projectId }).select(
    "+gateways.sslcommerz.storePass +gateways.bkash.appSecret +gateways.bkash.password +gateways.stripe.secretKey",
  );
  if (!project) throw new AppError(404, "Project not found");

  const gateway = GatewayFactory.getGateway(gatewayName, project as any);
  const baseUrl = process.env.SERVER_URL;
  if (!baseUrl) throw new AppError(500, "SERVER_URL is not configured");

  let init: any;

  try {
    const payload = buildGatewayInitPayload(gatewayName, {
      transaction: {
        transactionId: tx.transactionId,
        amount: tx.amount,
        currency: tx.currency,
        customerName: tx.customerName,
        customerEmail: tx.customerEmail,
        customerPhone: tx.customerPhone,
      },
      project: project as any,
      baseUrl,
    });

    init = await runGatewayAction({
      gatewayName,
      action: "initialize",
      transactionId,
      execute: () => gateway.createPayment(payload),
    });
  } catch (error: any) {
    throw new AppError(400, normalizeGatewayInitError(gatewayName, error));
  }

  if (!init?.success) {
    throw new AppError(500, "Payment initialization failed");
  }

  const sanitizedGateway = sanitizeGatewayData(init.data);
  const baseUpdate: Record<string, any> = {
    paymentData: sanitizedGateway,
    gateway: gatewayName,
  };

  if (gatewayName === "manual") {
    baseUpdate.verificationData = {
      mode: "manual",
      status: "awaiting_admin_approval",
      submittedAt: new Date(),
    };
  }

  await Transaction.updateOne({ transactionId, status: "pending" }, baseUpdate);

  return { transactionId, gatewayUrl: init.gatewayUrl };
};

// sslcommerz callback handlers
const handleSuccess = async (
  body: Record<string, string>,
): Promise<{ redirectUrl: string }> => {
  const { tran_id, val_id } = body;

  if (!tran_id || !val_id) {
    throw new AppError(400, "Missing required payment parameters");
  }

  const payment = await Transaction.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  if (payment.gateway !== "sslcommerz") {
    throw new AppError(400, "Transaction is not an SSLCommerz payment");
  }

  const project = await Project.findOne({
    projectId: payment.projectId,
  }).select("+gateways.sslcommerz.storePass");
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
  const ssl = project.gateways?.sslcommerz;
  if (!ssl?.enabled || !ssl.storeId || !ssl.storePass || !ssl.validationApi) {
    throw new AppError(400, "SSLCommerz is not configured for this project");
  }
  const sslGateway = GatewayFactory.getGateway("sslcommerz", project as any);
  const validation = await runGatewayAction({
    gatewayName: "sslcommerz",
    action: "verify",
    transactionId: tran_id,
    execute: () => sslGateway.verifyPayment({ valId: val_id }),
  });

  if (
    validation.success &&
    ["VALID", "VALIDATED"].includes(validation.data?.status)
  ) {
    await Transaction.updateOne(
      { transactionId: tran_id, status: "pending" },
      {
        status: "success",
        verificationData: validation.data,
        paidAt: new Date(),
      },
    );

    return {
      redirectUrl: `${project.successUrl}?transactionId=${tran_id}&status=success&amount=${payment.amount}`,
    };
  }

  // SSLCommerz validation failed
  await Transaction.updateOne(
    { transactionId: tran_id, status: "pending" },
    { status: "failed", verificationData: validation.data },
  );

  return {
    redirectUrl: `${project.failUrl}?transactionId=${tran_id}&status=failed`,
  };
};

// Optional JSON verification endpoint (no redirect)
const validateSslcommerz = async (body: Record<string, string>) => {
  const { tran_id } = body;
  await handleSuccess(body);
  const tx = await Transaction.findOne({ transactionId: tran_id });
  if (!tx) throw new AppError(404, "Transaction not found");
  return tx;
};

// bKash callback handler — usually GET with paymentID and status
const handleBkashCallback = async (query: Record<string, any>) => {
  const paymentID = (query.paymentID || query.paymentId) as string | undefined;
  const statusRaw = (query.status as string | undefined) ?? "";
  const status = statusRaw.toLowerCase();

  if (!paymentID) {
    throw new AppError(400, "paymentID is required");
  }

  const tx = await Transaction.findOne({
    gateway: "bkash",
    "paymentData.paymentID": paymentID,
  });

  if (!tx) {
    throw new AppError(404, "Transaction not found");
  }

  const project = await Project.findOne({ projectId: tx.projectId }).select(
    "+gateways.bkash.appSecret +gateways.bkash.password",
  );
  if (!project) throw new AppError(404, "Project not found");

  // Idempotent — already finalised
  if (tx.status !== "pending") {
    const url = tx.status === "success" ? project.successUrl : project.failUrl;
    return {
      redirectUrl: `${url}?transactionId=${tx.transactionId}&status=${tx.status}`,
    };
  }

  if (status === "cancel" || status === "cancelled") {
    await Transaction.updateOne(
      { transactionId: tx.transactionId, status: "pending" },
      { status: "cancelled" },
    );
    return {
      redirectUrl: `${project.cancelUrl}?transactionId=${tx.transactionId}&status=cancelled`,
    };
  }

  if (status === "failure" || status === "failed") {
    await Transaction.updateOne(
      { transactionId: tx.transactionId, status: "pending" },
      { status: "failed" },
    );
    return {
      redirectUrl: `${project.failUrl}?transactionId=${tx.transactionId}&status=failed`,
    };
  }

  // success path: execute payment
  const bkashGateway = GatewayFactory.getGateway("bkash", project as any);
  const exec = await runGatewayAction({
    gatewayName: "bkash",
    action: "verify",
    transactionId: tx.transactionId,
    execute: () => bkashGateway.verifyPayment({ paymentID }),
  });
  const sanitized = sanitizeGatewayData(exec.data);

  const isSuccess =
    exec.success &&
    (sanitized?.statusCode === "0000" ||
      sanitized?.transactionStatus === "Completed" ||
      sanitized?.transactionStatus === "Completed " ||
      sanitized?.transactionStatus === "completed");

  await Transaction.updateOne(
    { transactionId: tx.transactionId, status: "pending" },
    {
      status: isSuccess ? "success" : "failed",
      verificationData: sanitized,
      paidAt: isSuccess ? new Date() : undefined,
    },
  );

  return {
    redirectUrl: isSuccess
      ? `${project.successUrl}?transactionId=${tx.transactionId}&status=success&amount=${tx.amount}`
      : `${project.failUrl}?transactionId=${tx.transactionId}&status=failed`,
  };
};

// Stripe webhook handler (raw-body + signature verification)
const handleStripeWebhook = async (rawBody: Buffer, signature?: string) => {
  if (!signature) {
    throw new AppError(400, "Missing stripe-signature header");
  }

  // Parse (unverified) just to find projectId for selecting webhook secret
  let maybeProjectId: string | undefined;
  try {
    const parsed = JSON.parse(rawBody.toString("utf8"));
    maybeProjectId = parsed?.data?.object?.metadata?.projectId;
  } catch {
    // ignore
  }

  if (!maybeProjectId) {
    throw new AppError(400, "Missing projectId in Stripe metadata");
  }

  const project = await Project.findOne({ projectId: maybeProjectId }).select(
    "+gateways.stripe.secretKey +gateways.stripe.webhookSecret",
  );
  if (!project) throw new AppError(404, "Project not found");

  const webhookSecret =
    project.gateways?.stripe?.webhookSecret ??
    process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new AppError(400, "Stripe webhook secret is not configured");
  }

  const stripeGateway = GatewayFactory.getGateway("stripe", project as any);
  const verified = await runGatewayAction({
    gatewayName: "stripe",
    action: "webhook-verify",
    execute: () =>
      stripeGateway.verifyPayment({
        rawBody,
        signature,
        webhookSecret,
      }),
  });

  const event = verified.event as any;
  const object = event?.data?.object;
  const transactionId = object?.metadata?.transactionId as string | undefined;

  if (!transactionId) {
    throw new AppError(400, "Missing transactionId in Stripe metadata");
  }

  if (event.type === "checkout.session.completed") {
    const paid =
      object?.payment_status === "paid" || object?.status === "complete";
    await Transaction.updateOne(
      { transactionId, gateway: "stripe" },
      {
        status: paid ? "success" : "pending",
        verificationData: sanitizeGatewayData(object),
        paidAt: paid ? new Date() : undefined,
      },
    );
  } else if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    await Transaction.updateOne(
      { transactionId, gateway: "stripe", status: "pending" },
      {
        status: "failed",
        verificationData: sanitizeGatewayData(object),
      },
    );
  }

  return { received: true };
};

const handleFail = async (
  body: Record<string, string>,
): Promise<{ redirectUrl: string }> => {
  const { tran_id } = body;
  if (!tran_id) throw new AppError(400, "Transaction ID is required");

  const payment = await Transaction.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  const project = await Project.findOne({ projectId: payment.projectId });
  if (!project) throw new AppError(404, "Project not found");

  // Only downgrade from pending — never overwrite a success
  if (payment.status === "pending") {
    const sanitized = sanitizeGatewayData(body as any);
    await Transaction.updateOne(
      { transactionId: tran_id, status: "pending" },
      { status: "failed", paymentData: sanitized },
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

  const payment = await Transaction.findOne({ transactionId: tran_id });
  if (!payment) throw new AppError(404, "Transaction not found");

  const project = await Project.findOne({ projectId: payment.projectId });
  if (!project) throw new AppError(404, "Project not found");

  if (payment.status === "pending") {
    const sanitized = sanitizeGatewayData(body as any);
    await Transaction.updateOne(
      { transactionId: tran_id, status: "pending" },
      { status: "cancelled", paymentData: sanitized },
    );
  }

  return {
    redirectUrl: `${project.cancelUrl}?transactionId=${tran_id}&status=cancelled`,
  };
};

// Query helpers

const getPaymentsByProject = async (projectId: string) => {
  return Transaction.find({ projectId }).sort({ createdAt: -1 });
};

const getPaymentByTransactionId = async (
  transactionId: string,
  projectId: string,
) => {
  const payment = await Transaction.findOne({ transactionId, projectId });
  if (!payment) throw new AppError(404, "Transaction not found");
  return payment;
};

// Aggregation-based filtered payments with pagination
const getPaymentsWithFilters = async (filters: IPaymentFilters) => {
  const page = Math.max(1, parseInt(String(filters.page || "1"), 10) || 1);
  const limit = Math.max(1, parseInt(String(filters.limit || "25"), 10) || 25);
  const skip = (page - 1) * limit;

  const match: Record<string, any> = {};

  if (filters.status && filters.status !== "all") match.status = filters.status;
  if (Array.isArray(filters.projectIds)) {
    if (filters.projectIds.length === 0) {
      // Caller explicitly scoped to no projects; return no transactions.
      match.projectId = { $in: ["__none__"] };
    } else if (filters.projectId) {
      if (!filters.projectIds.includes(filters.projectId)) {
        match.projectId = { $in: ["__none__"] };
      } else {
        match.projectId = filters.projectId;
      }
    } else {
      match.projectId = { $in: filters.projectIds };
    }
  } else if (filters.projectId) {
    match.projectId = filters.projectId;
  }
  if (filters.transactionId) {
    match.transactionId = { $regex: filters.transactionId, $options: "i" };
  }
  if (filters.customerPhone) {
    match.customerPhone = { $regex: filters.customerPhone, $options: "i" };
  }
  if (filters.customerName) {
    const nameRegex = { $regex: filters.customerName, $options: "i" };
    match.$or = [{ customerName: nameRegex }, { customerEmail: nameRegex }];
  }
  if (filters.startDate || filters.endDate) {
    match.createdAt = {} as any;
    if (filters.startDate) {
      const sd = new Date(filters.startDate);
      if (!isNaN(sd.getTime())) match.createdAt.$gte = sd;
    }
    if (filters.endDate) {
      const ed = new Date(filters.endDate);
      if (!isNaN(ed.getTime())) {
        // include whole day
        ed.setHours(23, 59, 59, 999);
        match.createdAt.$lte = ed;
      }
    }
    // if createdAt ended up empty, delete
    if (Object.keys(match.createdAt).length === 0) delete match.createdAt;
  }

  const pipeline: any[] = [
    { $match: match },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
  ];

  const res = await Transaction.aggregate(pipeline);
  const docs = res[0]?.data || [];
  const total =
    (res[0]?.total && res[0].total[0] && res[0].total[0].count) || 0;

  return {
    payments: docs,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

export const PaymentService = {
  createPayment,
  handleSuccess,
  handleFail,
  handleCancel,
  validateSslcommerz,
  handleBkashCallback,
  handleStripeWebhook,
  getPaymentsByProject,
  getPaymentByTransactionId,
  getPaymentsWithFilters,
  initializeGatewayForTransaction,
};
