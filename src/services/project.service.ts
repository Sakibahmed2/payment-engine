import AppError from "../ErrorHalper/AppError";
import { IProject } from "../interfaces/project.interface";
import { Project } from "../models/project.model";
import { generateClientKey } from "../utils/generateKeys";

const createProject = async (payload: Partial<IProject>) => {
  // Check if project with the same name already exists
  const existingProject = await Project.findOne({
    projectName: payload.projectName,
  });

  if (existingProject) {
    throw new AppError(400, "Project with the same name already exists");
  }

  //   Generate unique client key, secret key, and project ID
  const clientKey = generateClientKey();
  const secreteKey = generateClientKey();
  const projectId = generateClientKey();

  const project = await Project.create({
    ...payload,
    clientKey,
    secretKey: secreteKey,
    projectId,
  });

  return project;
};

const getAllProjects = async (searchTerm: any) => {
  const filter: any = {};

  if (searchTerm.projectId) {
    filter["projectId"] = searchTerm.projectId;
  }

  if (searchTerm.projectName) {
    filter["projectName"] = searchTerm.projectName;
  }

  const project = await Project.aggregate([
    {
      $match: filter,
    },
  ]);

  return project;
};

export const ProjectServices = {
  createProject,
  getAllProjects,
};
