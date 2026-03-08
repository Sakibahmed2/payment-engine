import { NextFunction, Request, Response } from "express";
import AppError from "../ErrorHalper/AppError";
import { verifyToken } from "../utils/jwt";

export const adminAuth = async (
  req: any,
  res: Response,
  next: NextFunction,
) => {
  const token = req.headers.authorization;

  if (!token) {
    throw new AppError(401, "Unauthorized! No token provided.");
  }

  try {
    const decodedToken = verifyToken(token);

    req.admin = decodedToken;

    next();
  } catch (err) {
    console.log(err);
    next(err);
  }
};
