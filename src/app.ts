import express from "express";
import cors from "cors";
import { AdminRoutes } from "./routes/admin.route";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";
import { ProjectRoute } from "./routes/project.route";
import { PaymentRoute } from "./routes/payment.route";
import dotenv from "dotenv";

dotenv.config();

const app = express();

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // SSLCommerz posts form-encoded
app.use(cors());

// Routes
app.use("/api/v1/auth", AdminRoutes);
app.use("/api/v1/projects", ProjectRoute);
app.use("/api/v1/payment", PaymentRoute);

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "Payment Engine" });
});

// Global Error Handler
app.use(globalErrorHandler);

export default app;
