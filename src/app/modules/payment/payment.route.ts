import { Router } from "express";
import { licenseAuth } from "../../middlewares/license.auth.middleware";
import { validateRequest } from "../../middlewares/validate.request";
import { PaymentController } from "./payment.controller";
import { createPaymentZodSchema } from "./payment.validation";

const router = Router();

// ─── Client-facing (license auth) ───────────────────────────────────
router.post(
  "/create",
  licenseAuth,
  validateRequest(createPaymentZodSchema),
  PaymentController.createPayment,
);

router.get("/list", licenseAuth, PaymentController.getPayments);
router.get(
  "/status/:transactionId",
  licenseAuth,
  PaymentController.getPaymentStatus,
);

// ─── SSLCommerz callbacks (no auth — called by gateway) ─────────────
router.post("/success", PaymentController.paymentSuccess);
router.post("/fail", PaymentController.paymentFail);
router.post("/cancel", PaymentController.paymentCancel);

// ─── Gateway verification endpoints ────────────────────────────────
router.post("/sslcommerz/validate", PaymentController.sslcommerzValidate);
router.get("/bkash/callback", PaymentController.bkashCallback);

export const PaymentRoute = router;
