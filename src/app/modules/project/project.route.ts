import { Router } from "express";
import { ProjectController } from "./project.controller";
import { adminAuth, authorizeRoles } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.request";
import { createProjectZodSchema } from "./project.validation";
import { USER_ROLE } from "../user/user.interface";

const router = Router();

router.post(
  "/",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN, USER_ROLE.USER),
  validateRequest(createProjectZodSchema),
  ProjectController.createProject,
);
router.get(
  "/",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN, USER_ROLE.USER),
  ProjectController.getAllProject,
);

export const ProjectRoute = router;
