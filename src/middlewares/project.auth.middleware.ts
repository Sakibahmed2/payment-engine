import { NextFunction, Request, Response } from "express";
import AppError from "../ErrorHalper/AppError";
import { Project } from "../models/project.model";

export const projectAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const clientKey = req.headers["x-client-key"] as string;
    const secretKey = req.headers["x-secret-key"] as string;

    if (!clientKey || !secretKey) {
      throw new AppError(400, "Client key and secret key are required");
    }

    const project = await Project.findOne({ clientKey, secretKey });

    if (!project) {
      throw new AppError(401, "Invalid client key or secret key");
    }

    // Attach project info to request
    (req as any).project = project;

    next();
  } catch (err) {
    next(err);
  }
};
