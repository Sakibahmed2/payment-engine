import { Request, Response } from "express";
import { ProjectServices } from "./project.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const createProject = catchAsync(async (req: Request, res: Response) => {
  const admin = (req as any).admin;

  const result = await ProjectServices.createProject(req.body, admin.userId);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message:
      "Project created successfully. Save the secretKey — it will not be shown again.",
    data: result,
  });
});

const getAllProject = catchAsync(async (req: Request, res: Response) => {
  const admin = (req as any).admin;
  const query = req.query as Record<string, string>;

  const result = await ProjectServices.getAllProjects(
    query,
    admin.userId,
    admin.role,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Projects retrieved successfully",
    data: result,
  });
});

export const ProjectController = {
  createProject,
  getAllProject,
};
