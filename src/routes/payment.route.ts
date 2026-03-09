import { Router } from "express";
import { projectAuth } from "../middlewares/project.auth.middleware";
import { validateRequest } from "../middlewares/validate.request";
import { PaymentController } from "../controllers/payment.controller";
import { createPaymentZodSchema } from "../validations/payment.validation";

const router = Router();

// ─── Client-facing (API key auth) ───────────────────────────────────
router.post(
  "/create",
  projectAuth,
  validateRequest(createPaymentZodSchema),
  PaymentController.createPayment,
);

router.get("/list", projectAuth, PaymentController.getPayments);
router.get(
  "/status/:transactionId",
  projectAuth,
  PaymentController.getPaymentStatus,
);

// ─── SSLCommerz callbacks (no auth — called by gateway) ─────────────
router.post("/success", PaymentController.paymentSuccess);
router.post("/fail", PaymentController.paymentFail);
router.post("/cancel", PaymentController.paymentCancel);

export const PaymentRoute = router;
