import { NextFunction, Request, Response as ExpressResponse } from "express";
import AppError from "../ErrorHalper/AppError";
import { Project } from "../modules/project/project.model";

type LicenseVerifyPayload = {
  success?: boolean;
  verified?: boolean;
  limit?: number | null;
  totalUsed?: number;
  packagePermissions?: unknown[];
  email?: string;
  message?: string;
  detail?: string;
  projectId?: string;
  projectIds?: string[];
  projects?: Array<{ id?: string; projectId?: string }>;
  userId?: string;
  assignedUserId?: string;
};

const getHeaderValue = (value: string | string[] | undefined): string => {
  if (!value) return "";
  return Array.isArray(value) ? value[0] : value;
};

const getFirstString = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
};

const extractProjectIds = (payload: LicenseVerifyPayload | null): string[] => {
  if (!payload) return [];
  const ids: string[] = [];
  const add = (value: unknown) => {
    if (typeof value === "string" && value.trim()) ids.push(value.trim());
  };

  if (Array.isArray(payload.projectIds)) {
    payload.projectIds.forEach(add);
  }

  if (Array.isArray(payload.projects)) {
    payload.projects.forEach((project) => {
      add(project?.projectId ?? project?.id);
    });
  }

  return Array.from(new Set(ids));
};

export const licenseAuth = async (
  req: Request,
  _res: ExpressResponse,
  next: NextFunction,
) => {
  try {
    const accessToken = getHeaderValue(req.headers["x-access-token"]);
    const clientSecret = getHeaderValue(req.headers["x-client-secret"]);
    const paymentMethod = getHeaderValue(req.headers["x-payment-method"]);
    const requestedProjectId = getHeaderValue(req.headers["x-project-id"]);

    if (!accessToken || !clientSecret || !paymentMethod) {
      throw new AppError(
        401,
        "x-access-token, x-client-secret, and x-payment-method are required",
      );
    }

    const authEngineBase = String(process.env.AUTH_ENGINE_BASE || "").trim();
    if (!authEngineBase) {
      throw new AppError(500, "AUTH_ENGINE_BASE is not configured");
    }

    const response = await fetch(
      `${authEngineBase}/api/license-access/verify/payment`,
      {
        method: "GET",
        headers: {
          "x-access-token": accessToken,
          "x-client-secret": clientSecret,
          "x-payment-method": paymentMethod,
          Accept: "application/json",
        },
      },
    );

    console.log({ response });

    const isJson = (response.headers.get("content-type") || "").includes(
      "application/json",
    );
    const payload = isJson
      ? await response.json().catch(() => null)
      : await response
          .text()
          .then((text) => (text ? { message: text } : null))
          .catch(() => null);

    if (!response.ok) {
      const message = getFirstString(payload?.message, payload?.detail);
      throw new AppError(
        response.status,
        message || "License verification failed",
      );
    }

    const license = (
      payload && typeof payload === "object" && "data" in payload
        ? (payload as any).data
        : payload
    ) as LicenseVerifyPayload | null;

    if (!license) {
      throw new AppError(401, "License verification failed");
    }

    const success = (payload as any)?.success;
    const verified =
      typeof license.verified === "boolean"
        ? license.verified
        : (payload as any)?.verified;

    if (success !== true || verified !== true) {
      const message = getFirstString(
        license.message,
        license.detail,
        (payload as any)?.message,
        (payload as any)?.detail,
      );
      throw new AppError(401, message || "License verification failed");
    }

    const licenseProjectId = getFirstString(
      requestedProjectId,
      license.projectId,
      (license as any)?.project?.projectId,
      (license as any)?.project?.id,
    );

    let project = null as any;

    if (licenseProjectId) {
      project = await Project.findOne({ projectId: licenseProjectId });
      if (!project) {
        throw new AppError(404, "Project not found for this license");
      }

      if (license.email && project.assignedUserEmail) {
        const sameEmail =
          String(license.email).toLowerCase() ===
          String(project.assignedUserEmail).toLowerCase();
        if (!sameEmail) {
          throw new AppError(403, "Project does not belong to this license");
        }
      }

      if (license.assignedUserId && project.assignedUserId) {
        if (String(license.assignedUserId) !== String(project.assignedUserId)) {
          throw new AppError(403, "Project does not belong to this license");
        }
      }
    } else {
      const licenseIds = extractProjectIds(license);
      if (licenseIds.length === 1) {
        project = await Project.findOne({ projectId: licenseIds[0] });
      } else {
        const userId = getFirstString(license.assignedUserId, license.userId);
        if (userId) {
          const projects = await Project.find({ assignedUserId: userId });
          if (projects.length === 1) project = projects[0];
          if (projects.length > 1) {
            throw new AppError(
              400,
              "Multiple projects found for this license. Provide x-project-id.",
            );
          }
        }

        if (!project && license.email) {
          const projects = await Project.find({
            assignedUserEmail: license.email,
          });
          if (projects.length === 1) project = projects[0];
          if (projects.length > 1) {
            throw new AppError(
              400,
              "Multiple projects found for this license. Provide x-project-id.",
            );
          }
        }
      }
    }

    if (!project) {
      throw new AppError(
        404,
        "No project linked to this license. Provide x-project-id or link the license to a project.",
      );
    }

    (req as any).license = license;
    (req as any).project = project;
    next();
  } catch (err) {
    next(err);
  }
};
