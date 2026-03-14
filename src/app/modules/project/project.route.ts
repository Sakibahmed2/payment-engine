import { Router } from "express";
import { ProjectController } from "./project.controller";
import { adminAuth } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.request";
import { createProjectZodSchema } from "./project.validation";

const router = Router();

router.post(
  "/",
  adminAuth,
  validateRequest(createProjectZodSchema),
  ProjectController.createProject,
);
router.get("/", adminAuth, ProjectController.getAllProject);

export const ProjectRoute = router;
