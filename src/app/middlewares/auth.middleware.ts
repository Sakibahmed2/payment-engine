import { NextFunction, Request, Response } from "express";
import AppError from "../../app/ErrorHalper/AppError";
import { verifyToken } from "../utils/jwt";

export const adminAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError(401, "Unauthorized! No token provided.");
    }

    // Support both "Bearer <token>" and raw token
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : authHeader;

    const decoded = verifyToken(token);
    (req as any).admin = decoded;

    next();
  } catch (err: any) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, "Unauthorized! Invalid or expired token."));
  }
};
