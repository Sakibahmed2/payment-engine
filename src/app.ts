import express from "express";
import path from "path";
import cors from "cors";
import cookieSession from "cookie-session";

import { ProjectRoute } from "./app/modules/project/project.route";
import { PaymentRoute } from "./app/modules/payment/payment.route";
import { ViewRoutes } from "./app/routes/view.route";
import { PaymentController } from "./app/modules/payment/payment.controller";
import dotenv from "dotenv";
import { AdminRoutes } from "./app/modules/user/user.route";
import { globalErrorHandler } from "./app/middlewares/globalErrorHandler";
import { APP_PATHS } from "./app/config/url.config";

dotenv.config();

const app = express();

// View engine
app.set("view engine", "ejs");
app.set("views", [
  path.join(__dirname, "views"),
  path.join(__dirname, "..", "views"),
]);

// Static files
app.use(express.static(path.join(__dirname, "..", "public")));
app.use(express.static(path.join(__dirname, "public")));

// Middlewares
// Stripe webhook must receive the raw body (before express.json())
app.post(
  APP_PATHS.paymentStripeWebhook,
  express.raw({ type: "application/json" }),
  PaymentController.stripeWebhook,
);

app.post(
  APP_PATHS.paymentNowpaymentsWebhook,
  express.raw({ type: "application/json" }),
  PaymentController.nowPaymentsWebhook,
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// Session using cookie-based storage (no MongoDB)
app.use(
  cookieSession({
    name: "session",
    keys: [
      process.env.SESSION_SECRET ||
        process.env.JWT_SECRET ||
        "payment-engine-session-secret",
    ],
    maxAge: 24 * 60 * 60 * 1000, // 1 day (ms)
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  }),
);

app.use((req, res, next) => {
  res.locals.licenseProjectId = String(
    process.env.LICENSE_PROJECT_ID || "",
  ).trim();
  res.locals.sessionAdmin = req.session?.admin || null;
  next();
});

// View routes (server-rendered pages)
app.use("/", ViewRoutes);

// API Routes
app.use(APP_PATHS.auth, AdminRoutes);
app.use(APP_PATHS.projects, ProjectRoute);
app.use(APP_PATHS.paymentBase, PaymentRoute);

// Global Error Handler
app.use(globalErrorHandler);

export default app;
