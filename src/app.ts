import express from "express";

import cors from "cors";
import { AdminRoutes } from "./routes/admin.route";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";

const app = express();

// Middlewares
app.use(express.json());
app.use(cors());

// Routes
app.use("/api/v1/auth", AdminRoutes);

app.get("/", (req, res) => {
  res.send("Hello, World!");
});

// Global Error Handler
app.use(globalErrorHandler);

export default app;
