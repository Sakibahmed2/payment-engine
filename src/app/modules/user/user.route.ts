import { Router } from "express";
import { AdminControllers } from "./user.controller";
import { adminAuth, authorizeRoles } from "../../middlewares/auth.middleware";
import { USER_ROLE } from "./user.interface";

const router = Router();

router.post("/login", AdminControllers.loginAdmin);

router.post(
  "/users/create",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN),
  AdminControllers.createUser,
);

router.get(
  "/users",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN),
  AdminControllers.getUsers,
);

router.get("/users/:id", adminAuth, AdminControllers.getUserById);

router.post(
  "/users/:id/delete",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN),
  AdminControllers.deleteUser,
);

router.delete(
  "/users/:id",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN),
  AdminControllers.deleteUser,
);

router.get(
  "/me/projects",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN, USER_ROLE.USER),
  AdminControllers.getMyProjects,
);

router.get(
  "/me/transactions",
  adminAuth,
  authorizeRoles(USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN, USER_ROLE.USER),
  AdminControllers.getMyTransactions,
);

export const AdminRoutes = router;
