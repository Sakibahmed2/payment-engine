import { Request, Response } from "express";
import { catchAsync } from "../utils/catchAsync";
import { PaymentService } from "../services/payment.service";
import { sendResponse } from "../utils/sendResponse";
import { IProject } from "../interfaces/project.interface";

const createPayment = catchAsync(async (req: Request, res: Response) => {
  const project = (req as any).project as IProject;

  const result = await PaymentService.createPayment(req.body, project);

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
  getPayments,
  getPaymentStatus,
};
