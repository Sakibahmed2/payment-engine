import { Types } from "mongoose";
import AppError from "../ErrorHalper/AppError";
import { IProject } from "../interfaces/project.interface";
import { Project } from "../models/project.model";
import {
  generateClientKey,
  generateProjectId,
  generateSecretKey,
  hashSecretKey,
} from "../utils/generateKeys";

const createProject = async (
  payload: Partial<IProject>,
  adminId: Types.ObjectId,
) => {
  const existingProject = await Project.findOne({
    projectName: payload.projectName,
  });

  if (existingProject) {
    throw new AppError(409, "Project with the same name already exists");
  }

  const clientKey = generateClientKey();
  const rawSecretKey = generateSecretKey();
  const projectId = generateProjectId();

  const project = await Project.create({
    ...payload,
    clientKey,
    secretKey: hashSecretKey(rawSecretKey),
    projectId,
    createdBy: adminId,
  });

  // Return raw secretKey ONLY on creation (it's hashed in DB)
  return {
    projectName: project.projectName,
    projectId: project.projectId,
    clientKey: project.clientKey,
    secretKey: rawSecretKey,
  };
};

const getAllProjects = async (
  query: Record<string, string>,
  adminId: Types.ObjectId,
) => {
  const filter: Record<string, any> = { createdBy: adminId };

  if (query.projectId) {
    filter.projectId = query.projectId;
  }

  if (query.projectName) {
    filter.projectName = { $regex: query.projectName, $options: "i" };
  }

  const projects = await Project.find(filter).select(
    "-secretKey -sslStorePass",
  );

  return projects;
};

export const ProjectServices = {
  createProject,
  getAllProjects,
};
