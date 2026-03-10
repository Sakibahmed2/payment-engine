import express from "express";
import path from "path";
import cors from "cors";
import session from "express-session";
import MongoStore from "connect-mongo";
import { AdminRoutes } from "./routes/admin.route";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";
import { ProjectRoute } from "./routes/project.route";
import { PaymentRoute } from "./routes/payment.route";
import { ViewRoutes } from "./routes/view.route";
import dotenv from "dotenv";

dotenv.config();

const app = express();

// View engine
app.set("view engine", "ejs");
app.set("views", [
  path.join(__dirname, "views"),
  path.join(__dirname, "..", "views"),
]);

// Static files
app.use(express.static(path.join(__dirname, "public")));

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// Session
app.use(
  session({
    secret:
      process.env.SESSION_SECRET ||
      process.env.JWT_SECRET ||
      "payment-engine-session-secret",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.DB_URL as string,
      collectionName: "sessions",
    }),
    cookie: {
      maxAge: 1000 * 60 * 60 * 24, // 1 day
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    },
  }),
);

// View routes (server-rendered pages)
app.use("/", ViewRoutes);

// API Routes
app.use("/api/v1/auth", AdminRoutes);
app.use("/api/v1/projects", ProjectRoute);
app.use("/api/v1/payment", PaymentRoute);

// Global Error Handler
app.use(globalErrorHandler);

export default app;
