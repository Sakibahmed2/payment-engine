import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { PaymentService } from "./payment.service";
import { sendResponse } from "../../utils/sendResponse";
import { IProject } from "../project/project.interface";

const createPayment = catchAsync(async (req: Request, res: Response) => {
  const project = (req as any).project as IProject;

  const result = await PaymentService.createPayment(req.body, project);

  // If API returned a checkout URL and this is an HTML form submit, redirect user
  const acceptsHtml = (req.headers.accept || "").includes("text/html");
  if (result?.checkoutUrl && acceptsHtml) {
    return res.redirect(result.checkoutUrl);
  }

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payment initiated successfully",
    data: result,
  });
});

// SSLCommerz callback handlers — receive POST from gateway, redirect user
const paymentSuccess = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentService.handleSuccess(req.body);
  res.redirect(result.redirectUrl);
});

const paymentFail = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentService.handleFail(req.body);
  res.redirect(result.redirectUrl);
});

const paymentCancel = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentService.handleCancel(req.body);
  res.redirect(result.redirectUrl);
});

// SSLCommerz validation (JSON API)
const sslcommerzValidate = catchAsync(async (req: Request, res: Response) => {
  const tx = await PaymentService.validateSslcommerz(req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payment validated successfully",
    data: tx,
  });
});

// bKash callback handler — redirect user
const bkashCallback = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentService.handleBkashCallback(req.query as any);
  res.redirect(result.redirectUrl);
});

// Stripe webhook handler — raw-body endpoint
const stripeWebhook = catchAsync(async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"] as string | undefined;
  const rawBody = req.body as Buffer;

  await PaymentService.handleStripeWebhook(rawBody, signature);
  res.status(200).json({ received: true });
});

const nowPaymentsWebhook = catchAsync(async (req: Request, res: Response) => {
  const signature = req.headers["x-nowpayments-sig"] as string | undefined;
  const rawBody = req.body as Buffer;

  const result = await PaymentService.handleNowPaymentsWebhook(
    rawBody,
    signature,
  );
  res.status(200).json(result);
});

// Query endpoints for client projects
const getPayments = catchAsync(async (req: Request, res: Response) => {
  const project = (req as any).project as IProject;
  const result = await PaymentService.getPaymentsByProject(project.projectId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payments retrieved successfully",
    data: result,
  });
});

const getPaymentStatus = catchAsync(async (req: Request, res: Response) => {
  const project = (req as any).project as IProject;
  const transactionId = req.params.transactionId as string;

  const result = await PaymentService.getPaymentByTransactionId(
    transactionId,
    project.projectId,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payment retrieved successfully",
    data: result,
  });
});

export const PaymentController = {
  createPayment,
  paymentSuccess,
  paymentFail,
  paymentCancel,
  sslcommerzValidate,
  bkashCallback,
  stripeWebhook,
  nowPaymentsWebhook,
  getPayments,
  getPaymentStatus,
};
