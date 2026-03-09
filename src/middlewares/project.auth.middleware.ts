import { NextFunction, Request, Response } from "express";
import AppError from "../ErrorHalper/AppError";
import { Project } from "../models/project.model";
import { verifySecretKey } from "../utils/generateKeys";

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
    const project = await Project.findOne({ clientKey }).select("+secretKey");

    if (!project || !project.isActive) {
      throw new AppError(401, "Invalid credentials or inactive project");
    }

    // Timing-safe comparison of hashed secret keys
    if (!verifySecretKey(secretKey, project.secretKey)) {
      throw new AppError(401, "Invalid client key or secret key");
    }

    (req as any).project = project;
    next();
  } catch (err) {
    next(err);
  }
};
