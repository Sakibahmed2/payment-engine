import { NextFunction, Request, Response } from "express";
import AppError from "../../app/ErrorHalper/AppError";

export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  let statusCode = err?.statusCode || 500;
  let message = "Something went wrong!";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err?.name === "ZodError") {
    statusCode = 400;
    message = "Validation error";
    const issues = err.issues || err.errors;
    res.status(statusCode).json({
      success: false,
      message,
      errors: issues,
    });
    return;
  } else if (err instanceof Error) {
    message = err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    stack: process.env.NODE_ENV === "development" ? err?.stack : undefined,
  });
};
