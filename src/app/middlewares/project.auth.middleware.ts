import { NextFunction, Request, Response } from "express";
import { verifySecretKey } from "../utils/generateKeys";
import AppError from "../ErrorHalper/AppError";
import { Project } from "../modules/project/project.model";

export const projectAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const clientKey = req.headers["x-client-key"] as string;
    const secretKey = req.headers["x-secret-key"] as string;

    if (!clientKey || !secretKey) {
      throw new AppError(401, "Client key and secret key are required");
    }

    // Look up by clientKey, explicitly select hashed secretKey
    const project = await Project.findOne({ clientKey }).select(
      [
        "+secretKey",
        "+gateways.sslcommerz.storePass",
        "+gateways.bkash.appSecret",
        "+gateways.bkash.password",
        "+gateways.stripe.secretKey",
        "+gateways.stripe.webhookSecret",
        "+gateways.crypto.apiKey",
        "+gateways.crypto.ipnKey",
      ].join(" "),
    );

    if (!project || !project.isActive) {
      throw new AppError(401, "Invalid credentials or inactive project");
    }

    // Verify secretKey using bcrypt
    const isValidSecret = verifySecretKey(secretKey, project.secretKey);
    if (!isValidSecret) {
      throw new AppError(401, "Invalid credentials");
    }

    (req as any).project = project;
    next();
  } catch (err) {
    next(err);
  }
};
