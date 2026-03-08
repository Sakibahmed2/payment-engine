import { Request, Response } from "express";
import { ProjectServices } from "../services/project.service";
import { catchAsync } from "../utils/catchAsync";
import { sendResponse } from "../utils/sendResponse";

const createProject = catchAsync(async (req: Request, res: Response) => {
  const payload = req.body;

  const result = await ProjectServices.createProject(payload);

  const responseData = {
    projectName: result.projectName,
    projectId: result.projectId,
    clientKey: result.clientKey,
    secretKey: result.secretKey,
  };

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Project created successfully",
    data: responseData,
  });
});

const getAllProject = catchAsync(async (req: Request, res: Response) => {
  const searchTerm = req.query;

  const result = await ProjectServices.getAllProjects(searchTerm);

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
