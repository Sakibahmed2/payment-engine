import { Router } from "express";
import { AdminControllers } from "../controllers/admin.controller";

const router = Router();

router.post("/login", AdminControllers.loginAdmin);

export const AdminRoutes = router;
