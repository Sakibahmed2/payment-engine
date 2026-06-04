import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { Project } from "../modules/project/project.model";
import { Transaction } from "../modules/transaction/transaction.model";
import { Types } from "mongoose";
import { GatewayFactory } from "../modules/gateway/gateway.factory";
import { sessionAuth } from "../middlewares/session.auth.middleware";
import { ProjectServices } from "../modules/project/project.service";
import { PaymentService } from "../modules/payment/payment.service";
import { GatewayName } from "../modules/transaction/transaction.interface";
import {
  GATEWAY_NAMES,
  getEnabledGatewayNames,
  getGatewayOptions,
} from "../modules/gateway/gateway.catalog";
import { uploadImageToMediaStorage } from "../utils/mediaStorage";
import { APP_PATHS } from "../config/url.config";
import { AdminServices } from "../modules/user/user.service";
import { USER_ROLE } from "../modules/user/user.interface";

const router = Router();

const manualProofUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Screenshot must be an image file"));
    }
    cb(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

const manualQrUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("QR image must be an image file"));
    }
    cb(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

const SUPPORTED_GATEWAYS: GatewayName[] = GATEWAY_NAMES;

const getHeaderValue = (header: string | string[] | undefined): string => {
  if (!header) return "";
  return Array.isArray(header) ? header.join(",") : header;
};

const expectsJson = (req: Request): boolean => {
  const accept = getHeaderValue(req.headers.accept).toLowerCase();
  const contentType = getHeaderValue(req.headers["content-type"]).toLowerCase();
  const requestedWith = getHeaderValue(
    req.headers["x-requested-with"],
  ).toLowerCase();

  return (
    requestedWith === "xmlhttprequest" ||
    accept.includes("application/json") ||
    contentType.includes("application/json")
  );
};

const getValidGatewayNames = (
  project: any,
): { valid: GatewayName[]; invalidReasons: string[] } => {
  const valid: GatewayName[] = [];
  const invalidReasons: string[] = [];

  const enabled = getEnabledGatewayNames(project as any);

  enabled.forEach((gateway) => {
    try {
      GatewayFactory.getGateway(gateway, project);
      valid.push(gateway);
    } catch (e: any) {
      invalidReasons.push(
        `${gateway}: ${e?.message || "invalid configuration"}`,
      );
    }
  });

  return { valid, invalidReasons };
};

const isTruthy = (value: any): boolean => {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return normalized === "on" || normalized === "true" || normalized === "1";
};

const toStringArray = (value: any): string[] => {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter((item) => item.length > 0);
  }

  const single = String(value ?? "").trim();
  return single ? [single] : [];
};

const getManualPaymentInfo = (manual: any) => {
  const displayName = String(manual?.displayName || "Manual Payment").trim();
  const qrImageUrls = toStringArray(manual?.qrImageUrls);
  const qrImageUrl = String(manual?.qrImageUrl || "").trim();
  const primaryQrImageUrl = qrImageUrl || qrImageUrls[0] || "";
  const walletNumber = String(manual?.walletNumber || "").trim();
  const bankName = String(manual?.bankName || "").trim();
  const bankAccountNo = String(manual?.bankAccountNo || "").trim();
  const routingNo = String(manual?.routingNo || "").trim();
  const instructions = String(manual?.instructions || "").trim();
  const paymentInfo = String(manual?.paymentInfo || "").trim();

  const details: string[] = [];
  details.push(displayName || "Manual Payment");
  if (walletNumber) details.push(`bKash/Wallet Number: ${walletNumber}`);
  if (bankName) details.push(`Bank Name: ${bankName}`);
  if (bankAccountNo) details.push(`Bank Account No: ${bankAccountNo}`);
  if (routingNo) details.push(`Routing No: ${routingNo}`);
  if (paymentInfo) details.push(`Additional Payment Info: ${paymentInfo}`);

  const infoText = details.join("\n");

  return {
    displayName,
    qrImageUrl: primaryQrImageUrl,
    qrImageUrls: primaryQrImageUrl
      ? [
          primaryQrImageUrl,
          ...qrImageUrls.filter((url) => url !== primaryQrImageUrl),
        ]
      : qrImageUrls,
    walletNumber,
    bankName,
    bankAccountNo,
    routingNo,
    instructions,
    paymentInfo,
    infoText,
  };
};

const isValidEmail = (value: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
};

const normalizeCryptoPayCurrency = (value: unknown): string => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (!normalized) {
    return "";
  }

  if (!/^[a-z0-9_-]{2,24}$/.test(normalized)) {
    return "";
  }

  return normalized;
};

const getSessionActor = (req: Request) => {
  const sessionUser = req.session.admin;
  if (!sessionUser) {
    throw new Error("Unauthorized");
  }

  return {
    userId: sessionUser.userId,
    role: sessionUser.role as USER_ROLE,
    email: sessionUser.email,
  };
};

const getProjectScopeFilter = (req: Request): Record<string, any> => {
  const actor = getSessionActor(req);
  if (actor.role === USER_ROLE.SUPER_ADMIN) {
    return {};
  }

  if (!Types.ObjectId.isValid(actor.userId)) {
    return {
      _id: { $exists: false },
    };
  }

  return {
    createdBy: new Types.ObjectId(actor.userId),
  };
};

const getPaymentsScope = async (req: Request) => {
  const sessionAdmin = req.session.admin;
  const normalizedRole = String(sessionAdmin?.role || "").toLowerCase();
  const isSuperAdmin = normalizedRole === USER_ROLE.SUPER_ADMIN;
  const canFilterByProject = isSuperAdmin || normalizedRole === USER_ROLE.ADMIN;

  const projects = canFilterByProject
    ? await Project.find(isSuperAdmin ? {} : getProjectScopeFilter(req))
        .select("projectId projectName")
        .lean()
    : await Project.find({ assignedUserId: String(sessionAdmin?.userId || "") })
        .select("projectId projectName")
        .lean();

  const projectIds = projects
    .map((project) => String(project.projectId || "").trim())
    .filter((projectId) => projectId.length > 0);

  return {
    canFilterByProject,
    isSuperAdmin,
    projects,
    projectIds,
  };
};

const hasSidebarRestrictedAccess = (req: Request): boolean => {
  const sessionAdmin = req.session?.admin;
  if (!sessionAdmin) return false;

  const usersType = String(sessionAdmin.usersType || "").toLowerCase();
  const normalizedUserType =
    usersType === "project_ownder" ? "project_owner" : usersType;

  if (normalizedUserType === "super_admin") {
    return true;
  }

  if (normalizedUserType !== "project_owner") {
    return false;
  }

  const licenseProjectId = String(process.env.LICENSE_PROJECT_ID || "").trim();
  if (!licenseProjectId) {
    return false;
  }

  return (
    Array.isArray(sessionAdmin.projects) &&
    sessionAdmin.projects.some(
      (project: { id: string; name?: string }) =>
        String(project?.id || "") === licenseProjectId,
    )
  );
};

const requireSidebarRestrictedAccess = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (hasSidebarRestrictedAccess(req)) {
    return next();
  }

  return res.status(403).render("pages/error", {
    title: "Unauthorized",
    errorCode: 403,
    errorMessage: "Unauthorized: You do not have access to this section.",
    admin: req.session?.admin,
  });
};

const sendErrorResponse = (
  req: Request,
  res: Response,
  statusCode: number,
  message: string,
) => {
  if (expectsJson(req)) {
    return res.status(statusCode).json({
      success: false,
      message,
    });
  }

  return res.status(statusCode).render("pages/error", {
    title: "Error",
    errorCode: statusCode,
    errorMessage: message,
    admin: req.session?.admin,
  });
};

// Public Pages

router.get("/", async (req: Request, res: Response) => {
  const isLoggedIn = !!req.session?.admin;
  let packages: any[] = [];
  const authEngineBase = String(process.env.AUTH_ENGINE_BASE || "").trim();
  const authEngineApiKey = String(process.env.AUTH_ENGINE_API_KEY || "").trim();
  const licenseProjectId = String(process.env.LICENSE_PROJECT_ID || "").trim();
  
  try {
    if (authEngineBase && licenseProjectId) {
      const endpoint = `${authEngineBase.replace(/\/$/, "")}/api/public/projects/${licenseProjectId}/packages`;
      const response = await fetch(endpoint, {
        headers: { Accept: "application/json" }
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.success && data?.data?.results) {
        packages = data.data.results;
      }
    }
  } catch (error) {
    console.error("Failed to fetch packages:", error);
  }

  res.render("pages/landing", { title: "Payment Engine", isLoggedIn, packages, authEngineBase, authEngineApiKey, licenseProjectId });
});

router.get("/pricing/:packageId", async (req: Request, res: Response) => {
  const packageId = req.params.packageId;
  const isLoggedIn = !!req.session?.admin;
  let packageData = null;
  const authEngineBase = String(process.env.AUTH_ENGINE_BASE || "").trim();
  const authEngineApiKey = String(process.env.AUTH_ENGINE_API_KEY || "").trim();
  const licenseProjectId = String(process.env.LICENSE_PROJECT_ID || "").trim();

  try {
    if (authEngineBase && licenseProjectId) {
      const endpoint = `${authEngineBase.replace(/\/$/, "")}/api/public/projects/${licenseProjectId}/packages/${packageId}`;
      const response = await fetch(endpoint, {
        headers: { Accept: "application/json" }
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.success && data?.data) {
        packageData = data.data;
      }
    }
  } catch (error) {
    console.error("Failed to fetch package:", error);
  }

  if (!packageData) {
    return res.status(404).render("pages/error", {
      title: "Package Not Found",
      errorCode: 404,
      errorMessage: "The requested package could not be found or is unavailable.",
      admin: req.session?.admin,
    });
  }

  res.render("pages/package", { title: `${packageData.name} - Payment Engine`, isLoggedIn, packageData, authEngineBase, authEngineApiKey, licenseProjectId });
});

router.get("/docs", (req: Request, res: Response) => {
  res.render("pages/docs", { title: "Documentation - Payment Engine" });
});

router.post(
  "/media/manual-qr/upload",
  sessionAuth,
  manualQrUpload.single("file"),
  async (req: Request, res: Response) => {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        return res.status(400).json({
          success: false,
          message: "QR image file is required",
        });
      }

      const uploaded = await uploadImageToMediaStorage(file, "manual-qr");
      return res.status(200).json({
        success: true,
        message: "QR image uploaded successfully",
        data: {
          url: uploaded.url,
        },
      });
    } catch (e: any) {
      return res.status(400).json({
        success: false,
        message: e?.message || "Failed to upload QR image",
      });
    }
  },
);

// Checkout page for end users to pick a gateway for a pending transaction
router.get("/checkout/:transactionId", async (req: Request, res: Response) => {
  try {
    const transactionId = req.params.transactionId as string;
    const tx = await Transaction.findOne({ transactionId }).lean();

    if (!tx) {
      return res.render("pages/error", {
        title: "Not Found",
        errorCode: 404,
        errorMessage: "Transaction not found.",
        admin: req.session?.admin,
      });
    }

    const project = await Project.findOne({
      projectId: tx.projectId,
    })
      .select("projectName projectId gateways successUrl failUrl cancelUrl")
      .lean();

    if (!project) {
      return res.render("pages/error", {
        title: "Not Found",
        errorCode: 404,
        errorMessage: "Project not found.",
        admin: req.session?.admin,
      });
    }

    const { valid } = getValidGatewayNames(project);
    const manualConfig = getManualPaymentInfo(
      (project as any)?.gateways?.manual,
    );

    res.render("pages/checkout", {
      title: "Checkout",
      transaction: tx,
      project,
      checkoutBasePath: APP_PATHS.checkoutBase,
      gatewayOptions: getGatewayOptions(valid),
      manualConfig,
      isPending: tx.status === "pending",
      validationError: null,
    });
  } catch (e: any) {
    console.error("Checkout load error:", e);
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: e?.message || "Failed to load checkout.",
      admin: req.session?.admin,
    });
  }
});

// Crypto payment fallback page when NOWPayments returns address-based data
router.get(
  "/checkout/:transactionId/crypto",
  async (req: Request, res: Response) => {
    try {
      const transactionId = req.params.transactionId as string;
      const tx = await Transaction.findOne({ transactionId }).lean();

      if (!tx) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Transaction not found.",
          admin: req.session?.admin,
        });
      }

      const project = await Project.findOne({ projectId: tx.projectId })
        .select("projectName projectId successUrl failUrl cancelUrl")
        .lean();

      if (!project) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session?.admin,
        });
      }

      const paymentData = (tx.paymentData || {}) as Record<string, any>;

      return res.render("pages/crypto-payment", {
        title: "Crypto Payment",
        transaction: tx,
        project,
        paymentData,
      });
    } catch (e: any) {
      return res.render("pages/error", {
        title: "Error",
        errorCode: 500,
        errorMessage: e?.message || "Failed to load crypto payment page.",
        admin: req.session?.admin,
      });
    }
  },
);

// Endpoint to initialize a chosen gateway for an existing transaction
router.post(
  "/checkout/:transactionId/pay",
  manualProofUpload.single("manualScreenshot"),
  async (req: Request, res: Response) => {
    try {
      const transactionId = req.params.transactionId as string;
      const rawGateway = (req.body as any)?.gateway;
      const gateway = String(rawGateway || "")
        .trim()
        .toLowerCase() as GatewayName;
      if (!gateway) {
        if (expectsJson(req)) {
          throw new Error("Please choose a payment method.");
        }

        const tx = await Transaction.findOne({ transactionId }).lean();
        if (!tx) {
          throw new Error("Payment request not found or expired");
        }

        const project = await Project.findOne({
          projectId: tx.projectId,
        })
          .select("projectName projectId gateways successUrl failUrl cancelUrl")
          .lean();
        if (!project) {
          throw new Error("Project not found.");
        }

        const { valid } = getValidGatewayNames(project);
        const manualConfig = getManualPaymentInfo(
          (project as any)?.gateways?.manual,
        );
        return res.status(400).render("pages/checkout", {
          title: "Checkout",
          transaction: tx,
          project,
          checkoutBasePath: APP_PATHS.checkoutBase,
          gatewayOptions: getGatewayOptions(valid),
          manualConfig,
          isPending: tx.status === "pending",
          validationError: "Please select a payment gateway before continuing.",
        });
      }
      if (!SUPPORTED_GATEWAYS.includes(gateway)) {
        throw new Error("Invalid payment gateway selected.");
      }

      // Ensure the Transaction exists and is pending
      const tx = await Transaction.findOne({ transactionId }).lean();
      if (!tx) {
        throw new Error("Payment request not found or expired");
      }
      if (tx.status !== "pending") {
        throw new Error("Transaction already finalised");
      }

      const project = await Project.findOne({ projectId: tx.projectId }).select(
        "+gateways.sslcommerz.storePass +gateways.bkash.appSecret +gateways.bkash.password +gateways.stripe.secretKey +gateways.crypto.apiKey +gateways.crypto.ipnKey",
      );
      if (!project) {
        throw new Error("Project not found for this transaction");
      }

      try {
        GatewayFactory.getGateway(gateway, project as any);
      } catch (e: any) {
        throw new Error(
          e?.message || "Selected payment gateway is not configured",
        );
      }

      if (gateway === "manual") {
        const manualTransactionId = String(
          (req.body as any)?.manualTransactionId || "",
        ).trim();
        if (!manualTransactionId) {
          throw new Error("Manual transaction ID is required");
        }

        const uploadedFile = (req as any).file as
          | Express.Multer.File
          | undefined;
        const uploadedMedia = uploadedFile
          ? await uploadImageToMediaStorage(uploadedFile, "manual-payments")
          : null;
        const screenshotUrl = uploadedMedia?.url;

        const manualConfig = getManualPaymentInfo(
          (project as any)?.gateways?.manual,
        );

        await Transaction.updateOne(
          { transactionId, status: "pending" },
          {
            gateway: "manual",
            paymentData: {
              mode: "manual",
              displayName: manualConfig.displayName,
              paymentInfo: manualConfig.infoText,
              qrImageUrl: manualConfig.qrImageUrl,
              userSubmission: {
                transactionId: manualTransactionId,
                screenshotUrl,
                submittedAt: new Date().toISOString(),
              },
            },
            verificationData: {
              status: "awaiting_admin_approval",
              manualTransactionId,
              screenshotUrl,
              submittedAt: new Date(),
            },
          },
        );

        const pendingUrl = `${project.successUrl}?transactionId=${transactionId}&status=pending&gateway=manual`;

        if (expectsJson(req)) {
          return res.status(200).json({
            success: true,
            message:
              "Manual payment submitted. Your order is pending admin verification.",
            data: {
              transactionId,
              status: "pending",
              manualTransactionId,
              screenshotUrl,
              redirectUrl: pendingUrl,
            },
          });
        }

        return res.redirect(pendingUrl);
      }

      const cryptoPayCurrency = normalizeCryptoPayCurrency(
        (req.body as any)?.cryptoPayCurrency,
      );

      const init = await PaymentService.initializeGatewayForTransaction(
        transactionId,
        gateway,
        {
          cryptoPayCurrency,
        },
      );

      if (expectsJson(req)) {
        return res.status(200).json({
          success: true,
          message: "Gateway initialized successfully",
          data: init,
        });
      }

      // Redirect the user to the gateway URL
      return res.redirect(init.gatewayUrl);
    } catch (e: any) {
      const message = e?.message || "Failed to start payment.";

      if (!expectsJson(req)) {
        try {
          const transactionId = req.params.transactionId as string;
          const tx = await Transaction.findOne({ transactionId }).lean();

          if (tx) {
            const project = await Project.findOne({
              projectId: tx.projectId,
            })
              .select(
                "projectName projectId gateways successUrl failUrl cancelUrl",
              )
              .lean();

            if (project) {
              const { valid } = getValidGatewayNames(project);
              const manualConfig = getManualPaymentInfo(
                (project as any)?.gateways?.manual,
              );

              return res.status(400).render("pages/checkout", {
                title: "Checkout",
                transaction: tx,
                project,
                checkoutBasePath: APP_PATHS.checkoutBase,
                gatewayOptions: getGatewayOptions(valid),
                manualConfig,
                isPending: tx.status === "pending",
                validationError: message,
              });
            }
          }
        } catch {
          // Fall through to default error response if checkout context cannot be rebuilt.
        }
      }

      return sendErrorResponse(req, res, 400, message);
    }
  },
);

router.get("/login", (req: Request, res: Response) => {
  if (req.session?.admin) {
    return res.redirect("/dashboard");
  }
  res.render("pages/login", { title: "Login", error: null });
});

router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.render("pages/login", {
        title: "Login",
        error: "Email and password are required.",
      });
    }

    const authEngineBase = String(process.env.AUTH_ENGINE_BASE || "").trim();
    if (!authEngineBase) {
      return res.render("pages/login", {
        title: "Login",
        error: "AUTH_ENGINE_BASE is not configured.",
      });
    }

    const endpoint = `${authEngineBase.replace(/\/$/, "")}/api/v2/user/login`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        email: String(email).trim(),
        password: String(password),
      }),
    });

    const data = await response.json().catch(() => null);
    const user = data?.user;
    const accessToken = data?.access;
    const refreshToken = data?.refresh;

    if (!response.ok || !user || !accessToken || !refreshToken) {
      const message =
        data?.message || data?.detail || "Invalid email or password.";
      return res.render("pages/login", {
        title: "Login",
        error: String(message),
      });
    }

    const usersType = String(user?.users_type || "user").toLowerCase();
    const mappedRole: "admin" | "super_admin" | "user" =
      usersType === "super_admin"
        ? "super_admin"
        : usersType === "project_owner"
          ? "admin"
          : "user";

    req.session.admin = {
      userId: String(user?.id || ""),
      name:
        String(user?.full_name || "").trim() ||
        String(`${user?.first_name || ""} ${user?.last_name || ""}`).trim() ||
        String(user?.email || "User"),
      email: String(user?.email || email).trim(),
      role: mappedRole,
      usersType,
      projects: Array.isArray(user?.projects)
        ? user.projects.map((project: any) => ({
            id: String(project?.id || ""),
            name: String(project?.name || ""),
          }))
        : [],
      accessToken: String(accessToken),
      refreshToken: String(refreshToken),
    };

    res.redirect("/dashboard");
  } catch {
    res.render("pages/login", {
      title: "Login",
      error: "Something went wrong. Please try again.",
    });
  }
});

router.get("/logout", (req: Request, res: Response) => {
  (req as any).session = null;
  res.clearCookie("session");
  res.clearCookie("session.sig");

  return res.status(200).send(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Logging out...</title>
  </head>
  <body>
    <script>
      (function () {
        try {
          localStorage.clear();
        } catch (e) {}
        try {
          sessionStorage.clear();
        } catch (e) {}

        try {
          document.cookie.split(';').forEach(function (cookie) {
            var eqPos = cookie.indexOf('=');
            var name = (eqPos > -1 ? cookie.substr(0, eqPos) : cookie).trim();
            if (!name) return;
            document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';
          });
        } catch (e) {}

        window.location.replace('/login');
      })();
    </script>
  </body>
</html>`);
});

router.use(
  ["/projects", "/gateway-test"],
  sessionAuth,
  requireSidebarRestrictedAccess,
);

// *** Protected Pages **
router.get("/dashboard", sessionAuth, async (req: Request, res: Response) => {
  try {
    const sessionAdmin = req.session.admin;
    const usersType = String(sessionAdmin?.usersType || "").toLowerCase();
    const normalizedUserType =
      usersType === "project_ownder" ? "project_owner" : usersType;
    const licenseProjectId = String(
      process.env.LICENSE_PROJECT_ID || "",
    ).trim();
    const hasLicenseProjectAccess = Boolean(
      licenseProjectId &&
      Array.isArray(sessionAdmin?.projects) &&
      sessionAdmin.projects.some(
        (project: { id: string; name?: string }) =>
          String(project?.id || "") === licenseProjectId,
      ),
    );

    const isSuperAdmin = normalizedUserType === "super_admin";
    const isProjectOwner = normalizedUserType === "project_owner";
    const isRegularUser = normalizedUserType === "user";

    // Regular users: fetch detailed user info from auth engine and show it
    if (isRegularUser) {
      const message = hasLicenseProjectAccess
        ? "you are a member of payment engine"
        : "you r not user of payment engine";

      let fetchedUser: any = null;
      try {
        const authEngineBase = String(
          process.env.AUTH_ENGINE_BASE || "",
        ).trim();
        if (authEngineBase && req.session.admin?.accessToken) {
          const endpoint = `${authEngineBase.replace(/\/$/, "")}/api/users/me`;
          try {
            const r = await fetch(endpoint, {
              method: "GET",
              headers: {
                Authorization: `Bearer ${req.session.admin.accessToken}`,
                Accept: "application/json",
              },
            });
            if (r.ok) {
              fetchedUser = await r.json().catch(() => null);
            } else {
              console.warn("/api/users/me responded with", r.status);
            }
          } catch (err) {
            console.warn("Failed to fetch /api/users/me", err);
          }
        }
      } catch (e) {
        console.warn("Error preparing /api/users/me fetch", e);
      }
      

      return res.render("pages/dashboard", {
        title: "Dashboard",
        admin: req.session.admin,
        dashboardMode: hasLicenseProjectAccess ? "member" : "not-member",
        dashboardMessage: message,
        authEngineBase: String(process.env.AUTH_ENGINE_BASE || "").trim(),
        licenseProjectId,
        stats: {
          totalProjects: 0,
          totalPayments: 0,
          successPayments: 0,
          totalRevenue: 0,
        },
        recentPayments: [],
        fetchedUser,
      });
    }

    // Super admin and project_owner with license access can see full dashboard.
    const canAccessAll =
      isSuperAdmin || (isProjectOwner && hasLicenseProjectAccess);
    const projectFilter = canAccessAll ? {} : getProjectScopeFilter(req);

    const ownedProjects = await Project.find(projectFilter)
      .select("projectId")
      .lean();
    const ownedProjectIds = ownedProjects.map((project) => project.projectId);
    const paymentScope = canAccessAll
      ? {}
      : {
          projectId: {
            $in: ownedProjectIds.length ? ownedProjectIds : ["__none__"],
          },
        };

    const [totalProjects, totalPayments, successPayments, recentPayments] =
      await Promise.all([
        Project.countDocuments(projectFilter),
        Transaction.countDocuments(paymentScope),
        Transaction.countDocuments({ ...paymentScope, status: "success" }),
        Transaction.find(paymentScope).sort({ createdAt: -1 }).limit(10).lean(),
      ]);

    const totalRevenue = await Transaction.aggregate([
      { $match: { ...paymentScope, status: "success" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);

    res.render("pages/dashboard", {
      title: "Dashboard",
      admin: req.session.admin,
      dashboardMode: "full",
      dashboardMessage: null,
      authEngineBase: String(process.env.AUTH_ENGINE_BASE || "").trim(),
      licenseProjectId,
      stats: {
        totalProjects,
        totalPayments,
        successPayments,
        totalRevenue: totalRevenue[0]?.total || 0,
      },
      recentPayments,
    });
  } catch {
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: "Failed to load dashboard.",
      admin: req.session.admin,
    });
  }
});

// Project management
router.get("/projects", sessionAuth, async (req: Request, res: Response) => {
  try {
    const projects = await Project.find(getProjectScopeFilter(req))
      .select("-secretKey -secretKeyEncrypted -clientKey")
      .sort({ createdAt: -1 })
      .lean();

    res.render("pages/projects", {
      title: "Projects",
      admin: req.session.admin,
      projects,
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch {
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: "Failed to load projects.",
      admin: req.session.admin,
    });
  }
});

router.get("/projects/create", sessionAuth, (req: Request, res: Response) => {
  res.render("pages/project-create", {
    title: "Create Project",
    admin: req.session.admin,
    error: null,
    formData: {},
    process: process, // Pass process.env to template
  });
});

router.post(
  "/projects/create",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const projectName = body.projectName;
      const successUrl = body.successUrl;
      const failUrl = body.failUrl;
      const cancelUrl = body.cancelUrl;

      // Support both nested `gateways` (from modern form) and legacy flat fields
      const gw = body.gateways || {};
      const ssl = gw.sslcommerz || {};
      const bk = gw.bkash || {};
      const st = gw.stripe || {};
      const mn = gw.manual || {};
      const cr = gw.crypto || {};
      const manualQrImageUrls = toStringArray(
        mn.qrImageUrls ?? body.manualQrImageUrls,
      );
      const manualPrimaryQrImageUrl =
        String(mn.qrImageUrl ?? body.manualQrImageUrl ?? "").trim() ||
        manualQrImageUrls[0] ||
        "";

      const gateways: any = {
        sslcommerz: {
          enabled: isTruthy(ssl.enabled) || isTruthy(body.sslcommerzEnabled),
          storeId: ssl.storeId ?? body.sslStoreId,
          storePass: ssl.storePass ?? body.sslStorePass,
          paymentApi: ssl.paymentApi ?? body.sslPaymentApi,
          validationApi: ssl.validationApi ?? body.sslValidationApi,
        },
        bkash: {
          enabled: isTruthy(bk.enabled) || isTruthy(body.bkashEnabled),
          appKey: bk.appKey ?? body.bkashAppKey,
          appSecret: bk.appSecret ?? body.bkashAppSecret,
          username: bk.username ?? body.bkashUsername,
          password: bk.password ?? body.bkashPassword,
          callbackUrl: bk.callbackUrl ?? body.bkashCallbackUrl,
        },
        stripe: {
          enabled: isTruthy(st.enabled) || isTruthy(body.stripeEnabled),
          secretKey: st.secretKey ?? body.stripeSecretKey,
          webhookSecret: st.webhookSecret ?? body.stripeWebhookSecret,
          configVersion:
            (st.configVersion ?? body.stripeConfigVersion ?? "v1") === "v2"
              ? "v2"
              : "v1",
        },
        crypto: {
          enabled: isTruthy(cr.enabled) || isTruthy(body.cryptoEnabled),
          apiUrl:
            cr.apiUrl ??
            body.nowpaymentsApiUrl ??
            process.env.NOWPAYMENTS_API_URL,
          apiKey: cr.apiKey ?? body.nowpaymentsApiKey,
          publicKey: cr.publicKey ?? body.nowpaymentsPublicKey,
          ipnKey: cr.ipnKey ?? body.nowpaymentsIpnKey,
        },
        manual: {
          enabled: isTruthy(mn.enabled) || isTruthy(body.manualEnabled),
          displayName: mn.displayName ?? body.manualDisplayName ?? "Manual",
          qrImageUrl: manualPrimaryQrImageUrl || undefined,
          qrImageUrls: manualPrimaryQrImageUrl
            ? [
                manualPrimaryQrImageUrl,
                ...manualQrImageUrls.filter(
                  (url) => url !== manualPrimaryQrImageUrl,
                ),
              ]
            : manualQrImageUrls,
          walletNumber: mn.walletNumber ?? body.manualWalletNumber,
          bankName: mn.bankName ?? body.manualBankName,
          bankAccountNo: mn.bankAccountNo ?? body.manualBankAccountNo,
          routingNo: mn.routingNo ?? body.manualRoutingNo,
          instructions: mn.instructions ?? body.manualInstructions,
          paymentInfo: mn.paymentInfo ?? body.manualPaymentInfo,
        },
      };

      // If SSLCommerz fields provided as legacy fields, ensure it's enabled
      if (
        gateways.sslcommerz.enabled !== true &&
        (gateways.sslcommerz.storeId ||
          gateways.sslcommerz.storePass ||
          gateways.sslcommerz.paymentApi ||
          gateways.sslcommerz.validationApi)
      ) {
        gateways.sslcommerz.enabled = true;
      }

      // Extract user assignment fields
      const assignedUserEmail = body.assignedUserEmail;
      const assignedUserName = body.assignedUserName;
      const assignedUserId = body.assignedUserId;
      const packageName = body.packageName;
      const enabledGatewaysRaw = body.enabledGateways;
      let enabledGateways: string[] = [];

      if (enabledGatewaysRaw) {
        try {
          enabledGateways =
            typeof enabledGatewaysRaw === "string"
              ? JSON.parse(enabledGatewaysRaw)
              : enabledGatewaysRaw;
          if (!Array.isArray(enabledGateways)) enabledGateways = [];
        } catch {
          enabledGateways = [];
        }
      }

      // Get userId from session
      const adminUserId = req.session.admin!.userId;
      if (!adminUserId) {
        throw new Error(
          "Invalid admin user ID in session. Please log in again.",
        );
      }

      // Create ObjectId - use if valid, otherwise create empty
      let adminObjectId: Types.ObjectId;
      if (Types.ObjectId.isValid(adminUserId)) {
        adminObjectId = new Types.ObjectId(adminUserId);
      } else {
        adminObjectId = new Types.ObjectId();
      }

      const result = await ProjectServices.createProject(
        {
          projectName,
          gateways,
          successUrl,
          failUrl,
          cancelUrl,
          assignedUserEmail,
          assignedUserName,
          assignedUserId,
          packageName,
          enabledGateways,
        } as any,
        adminObjectId,
      );

      // Show the keys page
      res.render("pages/project-keys", {
        title: "Project Created",
        admin: req.session.admin,
        projectName: result.projectName,
        projectId: result.projectId,
      });
    } catch (err) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : "Failed to create project. Please check your inputs.";
      res.render("pages/project-create", {
        title: "Create Project",
        admin: req.session.admin,
        error: errorMsg,
        formData: req.body,
        process: process,
      });
    }
  },
);

router.get(
  "/projects/:id/edit",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const project = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      })
        .select("-secretKey -secretKeyEncrypted")
        .lean();

      if (!project) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session.admin,
        });
      }

      res.render("pages/project-edit", {
        title: "Edit Project",
        admin: req.session.admin,
        project,
        error: null,
        formData: {},
      });
    } catch {
      res.render("pages/error", {
        title: "Error",
        errorCode: 500,
        errorMessage: "Failed to load project.",
        admin: req.session.admin,
      });
    }
  },
);

router.post(
  "/projects/:id/edit",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const isNonEmpty = (v: any) =>
        typeof v === "string" && v.trim().length > 0;

      const existing = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      })
        .select(
          [
            "-secretKey",
            "-secretKeyEncrypted",
            "+gateways.sslcommerz.storePass",
            "+gateways.bkash.appSecret",
            "+gateways.bkash.password",
            "+gateways.stripe.secretKey",
            "+gateways.stripe.webhookSecret",
            "+gateways.crypto.apiKey",
            "+gateways.crypto.ipnKey",
          ].join(" "),
        )
        .lean();

      if (!existing) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session.admin,
        });
      }

      const {
        projectName,
        // SSLCommerz
        sslcommerzEnabled,
        sslStoreId,
        sslStorePass,
        sslPaymentApi,
        sslValidationApi,
        // bKash
        bkashEnabled,
        bkashAppKey,
        bkashAppSecret,
        bkashUsername,
        bkashPassword,
        bkashCallbackUrl,
        // Stripe
        stripeEnabled,
        stripeSecretKey,
        stripeWebhookSecret,
        stripeConfigVersion,
        cryptoEnabled,
        nowpaymentsApiUrl,
        nowpaymentsApiKey,
        nowpaymentsPublicKey,
        nowpaymentsIpnKey,
        manualEnabled,
        manualDisplayName,
        manualQrImageUrl,
        manualQrImageUrls,
        manualWalletNumber,
        manualBankName,
        manualBankAccountNo,
        manualRoutingNo,
        manualInstructions,
        manualPaymentInfo,
        successUrl,
        failUrl,
        cancelUrl,
      } = req.body;

      const normalizedManualQrImageUrls = toStringArray(manualQrImageUrls);
      const normalizedManualPrimaryQrImageUrl = isNonEmpty(manualQrImageUrl)
        ? manualQrImageUrl
        : (normalizedManualQrImageUrls[0] ?? "");

      if (projectName && projectName !== existing.projectName) {
        const dup = await Project.findOne({
          projectName,
          _id: { $ne: existing._id },
        }).lean();
        if (dup) {
          throw new Error("Project with the same name already exists");
        }
      }

      const mergedGateways: any = {
        sslcommerz: {
          ...(existing as any).gateways?.sslcommerz,
          enabled: isTruthy(sslcommerzEnabled),
          storeId: sslStoreId,
          paymentApi: sslPaymentApi,
          validationApi: sslValidationApi,
          storePass: isNonEmpty(sslStorePass)
            ? sslStorePass
            : (existing as any).gateways?.sslcommerz?.storePass,
        },
        bkash: {
          ...(existing as any).gateways?.bkash,
          enabled: isTruthy(bkashEnabled),
          appKey: bkashAppKey,
          username: bkashUsername,
          callbackUrl: bkashCallbackUrl,
          appSecret: isNonEmpty(bkashAppSecret)
            ? bkashAppSecret
            : (existing as any).gateways?.bkash?.appSecret,
          password: isNonEmpty(bkashPassword)
            ? bkashPassword
            : (existing as any).gateways?.bkash?.password,
        },
        stripe: {
          ...(existing as any).gateways?.stripe,
          enabled: isTruthy(stripeEnabled),
          secretKey: isNonEmpty(stripeSecretKey)
            ? stripeSecretKey
            : (existing as any).gateways?.stripe?.secretKey,
          webhookSecret: isNonEmpty(stripeWebhookSecret)
            ? stripeWebhookSecret
            : (existing as any).gateways?.stripe?.webhookSecret,
          configVersion:
            stripeConfigVersion === "v2"
              ? "v2"
              : stripeConfigVersion === "v1"
                ? "v1"
                : ((existing as any).gateways?.stripe?.configVersion ?? "v1"),
        },
        crypto: {
          ...(existing as any).gateways?.crypto,
          enabled: isTruthy(cryptoEnabled),
          apiUrl: isNonEmpty(nowpaymentsApiUrl)
            ? nowpaymentsApiUrl
            : ((existing as any).gateways?.crypto?.apiUrl ??
              process.env.NOWPAYMENTS_API_URL),
          apiKey: isNonEmpty(nowpaymentsApiKey)
            ? nowpaymentsApiKey
            : (existing as any).gateways?.crypto?.apiKey,
          publicKey: isNonEmpty(nowpaymentsPublicKey)
            ? nowpaymentsPublicKey
            : ((existing as any).gateways?.crypto?.publicKey ??
              process.env.NOWPAYMENTS_PUBLIC_KEY),
          ipnKey: isNonEmpty(nowpaymentsIpnKey)
            ? nowpaymentsIpnKey
            : (existing as any).gateways?.crypto?.ipnKey,
        },
        manual: {
          ...(existing as any).gateways?.manual,
          enabled: isTruthy(manualEnabled),
          displayName: isNonEmpty(manualDisplayName)
            ? manualDisplayName
            : ((existing as any).gateways?.manual?.displayName ?? "Manual"),
          qrImageUrl: isNonEmpty(normalizedManualPrimaryQrImageUrl)
            ? normalizedManualPrimaryQrImageUrl
            : ((existing as any).gateways?.manual?.qrImageUrl ?? ""),
          qrImageUrls: normalizedManualQrImageUrls.length
            ? [
                normalizedManualPrimaryQrImageUrl,
                ...normalizedManualQrImageUrls.filter(
                  (url) => url !== normalizedManualPrimaryQrImageUrl,
                ),
              ]
            : ((existing as any).gateways?.manual?.qrImageUrls ?? []),
          walletNumber: isNonEmpty(manualWalletNumber)
            ? manualWalletNumber
            : ((existing as any).gateways?.manual?.walletNumber ?? ""),
          bankName: isNonEmpty(manualBankName)
            ? manualBankName
            : ((existing as any).gateways?.manual?.bankName ?? ""),
          bankAccountNo: isNonEmpty(manualBankAccountNo)
            ? manualBankAccountNo
            : ((existing as any).gateways?.manual?.bankAccountNo ?? ""),
          routingNo: isNonEmpty(manualRoutingNo)
            ? manualRoutingNo
            : ((existing as any).gateways?.manual?.routingNo ?? ""),
          instructions: isNonEmpty(manualInstructions)
            ? manualInstructions
            : ((existing as any).gateways?.manual?.instructions ?? ""),
          paymentInfo: isNonEmpty(manualPaymentInfo)
            ? manualPaymentInfo
            : ((existing as any).gateways?.manual?.paymentInfo ?? ""),
        },
      };

      // Basic validation for enabled gateways
      if (mergedGateways.sslcommerz.enabled) {
        if (!mergedGateways.sslcommerz.storeId) {
          throw new Error("SSLCommerz Store ID is required when enabled");
        }
        if (!mergedGateways.sslcommerz.storePass) {
          throw new Error("SSLCommerz Store Password is required when enabled");
        }
        if (!mergedGateways.sslcommerz.paymentApi) {
          throw new Error(
            "SSLCommerz Payment API URL is required when enabled",
          );
        }
        if (!mergedGateways.sslcommerz.validationApi) {
          throw new Error(
            "SSLCommerz Validation API URL is required when enabled",
          );
        }
      }
      if (mergedGateways.bkash.enabled) {
        if (!mergedGateways.bkash.appKey) {
          throw new Error("bKash App Key is required when enabled");
        }
        if (!mergedGateways.bkash.appSecret) {
          throw new Error("bKash App Secret is required when enabled");
        }
        if (!mergedGateways.bkash.username) {
          throw new Error("bKash Username is required when enabled");
        }
        if (!mergedGateways.bkash.password) {
          throw new Error("bKash Password is required when enabled");
        }
      }
      if (mergedGateways.stripe.enabled) {
        if (!mergedGateways.stripe.secretKey) {
          throw new Error("Stripe Secret Key is required when enabled");
        }
      }
      if (mergedGateways.crypto.enabled) {
        if (!mergedGateways.crypto.apiKey && !process.env.NOWPAYMENTS_API_KEY) {
          throw new Error(
            "NOWPayments API Key is required when crypto is enabled",
          );
        }
      }

      await Project.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            projectName,
            gateways: mergedGateways,
            successUrl,
            failUrl,
            cancelUrl,
          },
        },
        { new: true },
      );

      res.redirect(`/projects/${existing._id}`);
    } catch (e: any) {
      const project = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      })
        .select("-secretKey -secretKeyEncrypted")
        .lean();

      if (!project) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session.admin,
        });
      }

      res.render("pages/project-edit", {
        title: "Edit Project",
        admin: req.session.admin,
        project,
        error: e?.message || "Failed to update project. Please check inputs.",
        formData: req.body,
      });
    }
  },
);

router.get(
  "/projects/:id",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const project = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      })
        .select(
          "-secretKey -secretKeyEncrypted -clientKey +gateways.stripe.webhookSecret",
        )
        .lean();

      if (!project) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session.admin,
        });
      }

      const payments = await Transaction.find({ projectId: project.projectId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      const stats = await Transaction.aggregate([
        { $match: { projectId: project.projectId } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            total: { $sum: "$amount" },
          },
        },
      ]);

      const stripeWebhookConfigured =
        !!project?.gateways?.stripe?.webhookSecret ||
        !!process.env.STRIPE_WEBHOOK_SECRET;

      // Never expose webhook secret value to templates
      if (project?.gateways?.stripe) {
        delete (project.gateways.stripe as any).webhookSecret;
      }

      res.render("pages/project-details", {
        title: project.projectName,
        admin: req.session.admin,
        project,
        payments,
        stats,
        stripeWebhookConfigured,
      });
    } catch {
      res.render("pages/error", {
        title: "Error",
        errorCode: 500,
        errorMessage: "Failed to load project details.",
        admin: req.session.admin,
      });
    }
  },
);

router.post(
  "/projects/:id/delete",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      await Project.findOneAndDelete({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      });
      res.redirect("/projects?success=Project deleted successfully");
    } catch {
      res.redirect("/projects?error=Failed to delete project");
    }
  },
);

router.post(
  "/projects/:id/toggle",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const project = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      });
      if (project) {
        project.isActive = !project.isActive;
        await project.save();
      }
      res.redirect(`/projects/${req.params.id}`);
    } catch {
      res.redirect("/projects?error=Failed to update project status");
    }
  },
);

router.post(
  "/projects/:id/gateways",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const { gatewayType } = req.body as any;

      const project = await Project.findOne({
        _id: req.params.id,
        ...getProjectScopeFilter(req),
      }).select(
        [
          "+gateways.sslcommerz.storePass",
          "+gateways.bkash.appSecret",
          "+gateways.bkash.password",
          "+gateways.stripe.secretKey",
          "+gateways.stripe.webhookSecret",
          "+gateways.crypto.apiKey",
          "+gateways.crypto.ipnKey",
        ].join(" "),
      );

      if (!project) {
        return res.render("pages/error", {
          title: "Not Found",
          errorCode: 404,
          errorMessage: "Project not found.",
          admin: req.session.admin,
        });
      }

      project.gateways = project.gateways || ({} as any);

      if (gatewayType === "sslcommerz") {
        const storeId = (req.body.sslStoreId || "").trim();
        const storePass = (req.body.sslStorePass || "").trim();
        const paymentApi = (req.body.sslPaymentApi || "").trim();
        const validationApi = (req.body.sslValidationApi || "").trim();

        if (!storeId || !storePass || !paymentApi || !validationApi) {
          throw new Error("All SSLCommerz fields are required");
        }

        project.gateways.sslcommerz = {
          enabled: true,
          storeId,
          storePass,
          paymentApi,
          validationApi,
        } as any;
      } else if (gatewayType === "bkash") {
        const appKey = (req.body.bkashAppKey || "").trim();
        const appSecret = (req.body.bkashAppSecret || "").trim();
        const username = (req.body.bkashUsername || "").trim();
        const password = (req.body.bkashPassword || "").trim();
        const callbackUrl = (req.body.bkashCallbackUrl || "").trim();

        if (!appKey || !appSecret || !username || !password) {
          throw new Error(
            "bKash App Key, Secret, Username and Password are required",
          );
        }

        project.gateways.bkash = {
          enabled: true,
          appKey,
          appSecret,
          username,
          password,
          callbackUrl: callbackUrl || undefined,
        } as any;
      } else if (gatewayType === "stripe") {
        const secretKey = (req.body.stripeSecretKey || "").trim();
        const webhookSecret = (req.body.stripeWebhookSecret || "").trim();
        const configVersion =
          String(req.body.stripeConfigVersion || "v1").trim() === "v2"
            ? "v2"
            : "v1";

        if (!secretKey) {
          throw new Error("Stripe Secret Key is required");
        }

        project.gateways.stripe = {
          enabled: true,
          secretKey,
          webhookSecret: webhookSecret || undefined,
          configVersion,
        } as any;
      } else if (gatewayType === "crypto") {
        const apiUrl = (req.body.nowpaymentsApiUrl || "").trim();
        const apiKey = (req.body.nowpaymentsApiKey || "").trim();
        const publicKey = (req.body.nowpaymentsPublicKey || "").trim();
        const ipnKey = (req.body.nowpaymentsIpnKey || "").trim();

        if (!apiKey && !process.env.NOWPAYMENTS_API_KEY) {
          throw new Error("NOWPayments API key is required");
        }

        project.gateways.crypto = {
          enabled: true,
          apiUrl: apiUrl || process.env.NOWPAYMENTS_API_URL,
          apiKey: apiKey || process.env.NOWPAYMENTS_API_KEY || undefined,
          publicKey:
            publicKey || process.env.NOWPAYMENTS_PUBLIC_KEY || undefined,
          ipnKey: ipnKey || process.env.NOWPAYMENTS_IPN_KEY || undefined,
        } as any;
      } else if (gatewayType === "manual") {
        const displayName = (req.body.manualDisplayName || "Manual").trim();
        const qrImageUrl = (req.body.manualQrImageUrl || "").trim();
        const qrImageUrls = toStringArray(req.body.manualQrImageUrls);
        const primaryQrImageUrl = qrImageUrl || qrImageUrls[0] || "";
        const walletNumber = (req.body.manualWalletNumber || "").trim();
        const bankName = (req.body.manualBankName || "").trim();
        const bankAccountNo = (req.body.manualBankAccountNo || "").trim();
        const routingNo = (req.body.manualRoutingNo || "").trim();
        const instructions = (req.body.manualInstructions || "").trim();
        const paymentInfo = (req.body.manualPaymentInfo || "").trim();

        project.gateways.manual = {
          enabled: true,
          displayName: displayName || "Manual",
          qrImageUrl: primaryQrImageUrl || undefined,
          qrImageUrls: primaryQrImageUrl
            ? [
                primaryQrImageUrl,
                ...qrImageUrls.filter((url) => url !== primaryQrImageUrl),
              ]
            : qrImageUrls,
          walletNumber: walletNumber || undefined,
          bankName: bankName || undefined,
          bankAccountNo: bankAccountNo || undefined,
          routingNo: routingNo || undefined,
          instructions: instructions || undefined,
          paymentInfo: paymentInfo || undefined,
        } as any;
      } else {
        throw new Error("Invalid gateway type");
      }

      await project.save();
      res.redirect(`/projects/${req.params.id}`);
    } catch (e: any) {
      res.redirect(
        `/projects/${req.params.id}?error=${encodeURIComponent(e?.message || "Failed to add gateway")}`,
      );
    }
  },
);

// ** Payments **

router.get("/payments", sessionAuth, async (req: Request, res: Response) => {
  try {
    const {
      canFilterByProject,
      isSuperAdmin,
      projects: scopedProjects,
      projectIds,
    } = await getPaymentsScope(req);
    const requestedProjectId = canFilterByProject
      ? String(req.query.projectId || "").trim()
      : "";

    if (
      requestedProjectId &&
      !isSuperAdmin &&
      !projectIds.includes(requestedProjectId)
    ) {
      return res.status(403).render("pages/error", {
        title: "Forbidden",
        errorCode: 403,
        errorMessage:
          "You do not have permission to view payments for this project.",
        admin: req.session.admin,
      });
    }

    const safeProjectId =
      !canFilterByProject ||
      !requestedProjectId ||
      isSuperAdmin ||
      projectIds.includes(requestedProjectId)
        ? requestedProjectId || undefined
        : "__none__";

    const paymentProjectIds = isSuperAdmin ? undefined : projectIds;

    const [result, paymentsProjects] = await Promise.all([
      PaymentService.getPaymentsWithFilters({
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
        status: req.query.status as string | undefined,
        projectId: safeProjectId,
        projectIds: paymentProjectIds,
        customerName: req.query.customerName as string | undefined,
        customerPhone: req.query.customerPhone as string | undefined,
        transactionId: req.query.transactionId as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
      Promise.resolve(scopedProjects),
    ]);

    res.render("pages/payments", {
      title: "Payments",
      admin: req.session.admin,
      payments: result.payments,
      projects: paymentsProjects,
      canFilterByProject,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      filters: req.query,
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch (e) {
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: "Failed to load payments.",
      admin: req.session.admin,
    });
  }
});

router.post(
  "/payments/:transactionId/approve-manual",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const transactionId = String(req.params.transactionId || "").trim();
      if (!transactionId) throw new Error("Transaction ID is required");

      const payment = await Transaction.findOne({ transactionId });
      if (!payment) throw new Error("Transaction not found");

      if (req.session.admin?.role !== USER_ROLE.SUPER_ADMIN) {
        const adminUserId = req.session.admin?.userId;
        if (!adminUserId) {
          throw new Error(
            "Invalid admin user ID in session. Please log in again.",
          );
        }

        let adminObjectId: Types.ObjectId;
        if (Types.ObjectId.isValid(adminUserId)) {
          adminObjectId = new Types.ObjectId(adminUserId);
        } else {
          adminObjectId = new Types.ObjectId();
        }

        const ownedProject = await Project.findOne({
          projectId: payment.projectId,
          createdBy: adminObjectId,
        }).lean();

        if (!ownedProject) {
          throw new Error("You do not have permission to approve this payment");
        }
      }

      if (payment.status !== "pending") {
        throw new Error("Only pending payments can be approved");
      }
      if (payment.gateway !== "manual") {
        throw new Error(
          "Only manual payments can be approved from this action",
        );
      }

      await Transaction.updateOne(
        { transactionId, status: "pending", gateway: "manual" },
        {
          status: "success",
          paidAt: new Date(),
          $set: {
            "verificationData.status": "approved",
            "verificationData.approvedAt": new Date(),
            "verificationData.approvedBy": req.session?.admin?.email,
          },
        },
      );

      if (expectsJson(req)) {
        return res.status(200).json({
          success: true,
          message: "Manual payment approved successfully",
        });
      }

      return res.redirect(
        "/payments?success=Manual payment approved successfully",
      );
    } catch (e: any) {
      if (expectsJson(req)) {
        return res.status(400).json({
          success: false,
          message: e?.message || "Failed to approve manual payment",
        });
      }

      return res.redirect(
        `/payments?error=${encodeURIComponent(e?.message || "Failed to approve manual payment")}`,
      );
    }
  },
);

// Gateway testing interface for admins to quickly verify configured gateways
router.get(
  "/gateway-test",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const projects = await Project.find(getProjectScopeFilter(req))
        .select("projectName projectId gateways")
        .lean();

      res.render("pages/gateway-test", {
        title: "Gateway Test",
        admin: req.session.admin,
        projects,
        testResult: null,
        error: null,
        formData: {
          projectId: "",
          amount: "100",
          customerName: "Test User",
          customerEmail: "test@example.com",
          customerPhone: "01700000000",
        },
      });
    } catch (e: any) {
      res.render("pages/error", {
        title: "Error",
        errorCode: 500,
        errorMessage: e?.message || "Failed to load gateway test.",
        admin: req.session.admin,
      });
    }
  },
);

router.post(
  "/gateway-test/create",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const { projectId, amount, customerName, customerEmail, customerPhone } =
        req.body as any;

      const cleanProjectId = String(projectId || "").trim();
      const cleanName = String(customerName || "").trim();
      const cleanEmail = String(customerEmail || "").trim();
      const cleanPhone = String(customerPhone || "").trim();
      const parsedAmount = Number.parseFloat(String(amount || ""));

      if (!cleanProjectId) throw new Error("Project is required");
      if (!Types.ObjectId.isValid(cleanProjectId)) {
        throw new Error("Invalid project selection");
      }
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error("Amount must be a valid positive number");
      }
      if (!cleanName) throw new Error("Customer name is required");
      if (!cleanEmail || !isValidEmail(cleanEmail)) {
        throw new Error("A valid customer email is required");
      }
      if (!cleanPhone) throw new Error("Customer phone is required");

      const project = await Project.findOne({
        _id: cleanProjectId,
        ...getProjectScopeFilter(req),
      }).select(
        "+gateways.sslcommerz.storePass +gateways.bkash.appSecret +gateways.bkash.password +gateways.stripe.secretKey",
      );
      if (!project) throw new Error("Project not found");

      const { valid, invalidReasons } = getValidGatewayNames(project);
      if (valid.length === 0) {
        const detail =
          invalidReasons.length > 0
            ? ` Details: ${invalidReasons.join(" | ")}`
            : " Enable and configure at least one gateway in project settings.";
        throw new Error(
          `No valid payment gateway is configured for this project.${detail}`,
        );
      }

      const input = {
        amount: parsedAmount,
        currency: "BDT",
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
      } as any;

      const created = await PaymentService.createPayment(input, project as any);

      if (expectsJson(req)) {
        return res.status(200).json({
          success: true,
          message: "Test payment created successfully",
          data: created,
        });
      }

      // Redirect admin to the checkout page so they can pick gateway and complete payment
      return res.redirect(created.checkoutUrl);
    } catch (e: any) {
      const projects = await Project.find(getProjectScopeFilter(req))
        .select("projectName projectId gateways")
        .lean();

      if (expectsJson(req)) {
        return res.status(400).json({
          success: false,
          message: e?.message || "Failed to create test payment",
        });
      }

      return res.render("pages/gateway-test", {
        title: "Gateway Test",
        admin: req.session.admin,
        projects,
        testResult: null,
        error: e?.message || "Failed to create test payment",
        formData: {
          projectId: String((req.body as any)?.projectId || ""),
          amount: String((req.body as any)?.amount || "100"),
          customerName: String((req.body as any)?.customerName || "Test User"),
          customerEmail: String(
            (req.body as any)?.customerEmail || "test@example.com",
          ),
          customerPhone: String(
            (req.body as any)?.customerPhone || "01700000000",
          ),
        },
      });
    }
  },
);

// ** Admin Management (super_admin only) **

router.get("/admins", sessionAuth, async (req: Request, res: Response) => {
  try {
    const role = req.session.admin?.role as USER_ROLE | undefined;
    if (![USER_ROLE.SUPER_ADMIN, USER_ROLE.ADMIN].includes(role as USER_ROLE)) {
      return res.status(403).render("pages/error", {
        title: "Forbidden",
        errorCode: 403,
        errorMessage: "You do not have permission to access this resource.",
        admin: req.session?.admin,
      });
    }

    const users = await AdminServices.getUsersForManagement({
      userId: req.session.admin!.userId,
      role: req.session.admin!.role as USER_ROLE,
      email: req.session.admin!.email,
    });

    res.render("pages/admins", {
      title: "User Management",
      admin: req.session.admin,
      users,
      canAssignPrivilegedRoles: role === USER_ROLE.SUPER_ADMIN,
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch {
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: "Failed to load users.",
      admin: req.session.admin,
    });
  }
});

export const ViewRoutes = router;
