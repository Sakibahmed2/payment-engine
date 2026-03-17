import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { Project } from "../modules/project/project.model";
import { Transaction } from "../modules/transaction/transaction.model";
import { Types } from "mongoose";
import { GatewayFactory } from "../modules/gateway/gateway.factory";
import {
  sessionAuth,
  superAdminOnly,
} from "../middlewares/session.auth.middleware";
import { ProjectServices } from "../modules/project/project.service";
import { PaymentService } from "../modules/payment/payment.service";
import { decryptProjectSecret } from "../utils/secretVault";
import { Admin } from "../modules/admin/admin.model";

const router = Router();

// Public Pages

router.get("/", (req: Request, res: Response) => {
  const isLoggedIn = !!req.session?.admin;

  res.render("pages/landing", { title: "Payment Engine", isLoggedIn });
});

router.get("/docs", (req: Request, res: Response) => {
  res.render("pages/docs", { title: "Documentation - Payment Engine" });
});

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

    const enabled: string[] = [];
    if (project.gateways?.sslcommerz?.enabled) enabled.push("sslcommerz");
    if (project.gateways?.bkash?.enabled) enabled.push("bkash");
    if (project.gateways?.stripe?.enabled) enabled.push("stripe");

    res.render("pages/checkout", {
      title: "Checkout",
      transaction: tx,
      project,
      gateways: enabled,
      isPending: tx.status === "pending",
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

// Endpoint to initialize a chosen gateway for an existing transaction
router.post(
  "/checkout/:transactionId/pay",
  async (req: Request, res: Response) => {
    try {
      const transactionId = req.params.transactionId as string;
      const { gateway } = req.body as any;
      if (!gateway) return res.redirect(`/checkout/${transactionId}`);

      // Ensure the Transaction exists and is pending
      const tx = await Transaction.findOne({ transactionId }).lean();
      if (!tx) {
        throw new Error("Payment request not found or expired");
      }
      if (tx.status !== "pending") {
        throw new Error("Transaction already finalised");
      }

      const init = await PaymentService.initializeGatewayForTransaction(
        transactionId,
        gateway,
      );
      // Redirect the user to the gateway URL
      res.redirect(init.gatewayUrl);
    } catch (e: any) {
      res.render("pages/error", {
        title: "Error",
        errorCode: 400,
        errorMessage: e?.message || "Failed to start payment.",
        admin: req.session?.admin,
      });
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

    const admin = await Admin.findOne({ email }).select("+password");
    if (!admin) {
      return res.render("pages/login", {
        title: "Login",
        error: "Invalid email or password.",
      });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.render("pages/login", {
        title: "Login",
        error: "Invalid email or password.",
      });
    }

    req.session.admin = {
      userId: (admin._id as any).toString(),
      name: admin.name,
      email: admin.email,
      role: admin.role,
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
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

// *** Protected Pages **
router.get("/dashboard", sessionAuth, async (req: Request, res: Response) => {
  try {
    const [totalProjects, totalPayments, successPayments, recentPayments] =
      await Promise.all([
        Project.countDocuments(),
        Transaction.countDocuments(),
        Transaction.countDocuments({ status: "success" }),
        Transaction.find().sort({ createdAt: -1 }).limit(10).lean(),
      ]);

    const totalRevenue = await Transaction.aggregate([
      { $match: { status: "success" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);

    res.render("pages/dashboard", {
      title: "Dashboard",
      admin: req.session.admin,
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
    const projects = await Project.find()
      .select("-secretKey")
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
  });
});

router.post(
  "/projects/create",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const projectName = body.projectName;
      const defaultGateway = body.defaultGateway;
      const successUrl = body.successUrl;
      const failUrl = body.failUrl;
      const cancelUrl = body.cancelUrl;

      // Support both nested `gateways` (from modern form) and legacy flat fields
      const gw = body.gateways || {};
      const ssl = gw.sslcommerz || {};
      const bk = gw.bkash || {};
      const st = gw.stripe || {};

      const parseEnabled = (v: any) => v === "on" || v === true || v === "true";

      const gateways: any = {
        sslcommerz: {
          enabled:
            parseEnabled(ssl.enabled) || parseEnabled(body.sslcommerzEnabled),
          storeId: ssl.storeId ?? body.sslStoreId,
          storePass: ssl.storePass ?? body.sslStorePass,
          paymentApi: ssl.paymentApi ?? body.sslPaymentApi,
          validationApi: ssl.validationApi ?? body.sslValidationApi,
        },
        bkash: {
          enabled: parseEnabled(bk.enabled) || parseEnabled(body.bkashEnabled),
          appKey: bk.appKey ?? body.bkashAppKey,
          appSecret: bk.appSecret ?? body.bkashAppSecret,
          username: bk.username ?? body.bkashUsername,
          password: bk.password ?? body.bkashPassword,
          callbackUrl: bk.callbackUrl ?? body.bkashCallbackUrl,
        },
        stripe: {
          enabled: parseEnabled(st.enabled) || parseEnabled(body.stripeEnabled),
          secretKey: st.secretKey ?? body.stripeSecretKey,
          webhookSecret: st.webhookSecret ?? body.stripeWebhookSecret,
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

      const result = await ProjectServices.createProject(
        {
          projectName,
          gateways,
          defaultGateway: defaultGateway || undefined,
          successUrl,
          failUrl,
          cancelUrl,
        } as any,
        new Types.ObjectId(req.session.admin!.userId),
      );

      // Show the keys page
      res.render("pages/project-keys", {
        title: "Project Created",
        admin: req.session.admin,
        projectName: result.projectName,
        projectId: result.projectId,
        clientKey: result.clientKey,
        secretKey: result.secretKey,
      });
    } catch {
      res.render("pages/project-create", {
        title: "Create Project",
        admin: req.session.admin,
        error: "Failed to create project. Please check your inputs.",
        formData: req.body,
      });
    }
  },
);

router.get(
  "/projects/:id/edit",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const project = await Project.findById(req.params.id)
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
      const parseEnabled = (v: any) => v === "on" || v === true;
      const isNonEmpty = (v: any) =>
        typeof v === "string" && v.trim().length > 0;

      const existing = await Project.findById(req.params.id)
        .select(
          [
            "-secretKey",
            "-secretKeyEncrypted",
            "+gateways.sslcommerz.storePass",
            "+gateways.bkash.appSecret",
            "+gateways.bkash.password",
            "+gateways.stripe.secretKey",
            "+gateways.stripe.webhookSecret",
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
        defaultGateway,
        successUrl,
        failUrl,
        cancelUrl,
      } = req.body;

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
          enabled: parseEnabled(sslcommerzEnabled),
          storeId: sslStoreId,
          paymentApi: sslPaymentApi,
          validationApi: sslValidationApi,
          storePass: isNonEmpty(sslStorePass)
            ? sslStorePass
            : (existing as any).gateways?.sslcommerz?.storePass,
        },
        bkash: {
          ...(existing as any).gateways?.bkash,
          enabled: parseEnabled(bkashEnabled),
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
          enabled: parseEnabled(stripeEnabled),
          secretKey: isNonEmpty(stripeSecretKey)
            ? stripeSecretKey
            : (existing as any).gateways?.stripe?.secretKey,
          webhookSecret: isNonEmpty(stripeWebhookSecret)
            ? stripeWebhookSecret
            : (existing as any).gateways?.stripe?.webhookSecret,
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

      const enabled: string[] = [];
      if (mergedGateways.sslcommerz.enabled) enabled.push("sslcommerz");
      if (mergedGateways.bkash.enabled) enabled.push("bkash");
      if (mergedGateways.stripe.enabled) enabled.push("stripe");

      if (defaultGateway && !enabled.includes(defaultGateway)) {
        throw new Error("Default gateway must be enabled (or choose Auto)");
      }

      const computedDefaultGateway =
        defaultGateway ||
        (enabled.length === 1
          ? enabled[0]
          : enabled.includes("sslcommerz")
            ? "sslcommerz"
            : enabled[0]);

      await Project.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            projectName,
            gateways: mergedGateways,
            defaultGateway: computedDefaultGateway || undefined,
            successUrl,
            failUrl,
            cancelUrl,
          },
        },
        { new: true },
      );

      res.redirect(`/projects/${existing._id}`);
    } catch (e: any) {
      const project = await Project.findById(req.params.id)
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
      const project = await Project.findById(req.params.id)
        .select("-secretKey +secretKeyEncrypted +gateways.stripe.webhookSecret")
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

      const projectSecretKey = project?.secretKeyEncrypted
        ? decryptProjectSecret(project.secretKeyEncrypted)
        : null;

      // Never expose encrypted blob to templates
      delete (project as any).secretKeyEncrypted;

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
        projectSecretKey,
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
      await Project.findByIdAndDelete(req.params.id);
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
      const project = await Project.findById(req.params.id);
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

      const project = await Project.findById(req.params.id).select(
        [
          "+gateways.sslcommerz.storePass",
          "+gateways.bkash.appSecret",
          "+gateways.bkash.password",
          "+gateways.stripe.secretKey",
          "+gateways.stripe.webhookSecret",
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

        if (!secretKey) {
          throw new Error("Stripe Secret Key is required");
        }

        project.gateways.stripe = {
          enabled: true,
          secretKey,
          webhookSecret: webhookSecret || undefined,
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
    const [result, projects] = await Promise.all([
      PaymentService.getPaymentsWithFilters({
        page: req.query.page ? parseInt(req.query.page as string, 1) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 20) : 20,
        status: req.query.status as string | undefined,
        projectId: req.query.projectId as string | undefined,
        customerName: req.query.customerName as string | undefined,
        customerPhone: req.query.customerPhone as string | undefined,
        transactionId: req.query.transactionId as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
      Project.find().select("projectId projectName").lean(),
    ]);

    res.render("pages/payments", {
      title: "Payments",
      admin: req.session.admin,
      payments: result.payments,
      projects,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      filters: req.query,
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

// Gateway testing interface for admins to quickly verify configured gateways
router.get(
  "/gateway-test",
  sessionAuth,
  async (req: Request, res: Response) => {
    try {
      const projects = await Project.find()
        .select("projectName projectId gateways")
        .lean();

      res.render("pages/gateway-test", {
        title: "Gateway Test",
        admin: req.session.admin,
        projects,
        testResult: null,
        error: null,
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
      if (!projectId) throw new Error("Project is required");
      const project = await Project.findById(projectId).select(
        "+gateways.sslcommerz.storePass +gateways.bkash.appSecret +gateways.bkash.password +gateways.stripe.secretKey",
      );
      if (!project) throw new Error("Project not found");

      const input = {
        amount: parseFloat(amount) || 1,
        currency: "BDT",
        customerName: customerName || "Test User",
        customerEmail: customerEmail || "test@example.com",
        customerPhone: customerPhone || "01700000000",
      } as any;

      const created = await PaymentService.createPayment(input, project as any);

      // Redirect admin to the checkout page so they can pick gateway and complete payment
      return res.redirect(created.checkoutUrl);
    } catch (e: any) {
      const projects = await Project.find()
        .select("projectName projectId gateways")
        .lean();

      res.render("pages/gateway-test", {
        title: "Gateway Test",
        admin: req.session.admin,
        projects,
        testResult: null,
        error: e?.message || "Failed to create test payment",
      });
    }
  },
);

// ** Admin Management (super_admin only) **

router.get(
  "/admins",
  sessionAuth,
  superAdminOnly,
  async (req: Request, res: Response) => {
    try {
      const admins = await Admin.find().sort({ createdAt: -1 }).lean();
      res.render("pages/admins", {
        title: "Admin Management",
        admin: req.session.admin,
        admins,
        success: req.query.success || null,
        error: req.query.error || null,
      });
    } catch {
      res.render("pages/error", {
        title: "Error",
        errorCode: 500,
        errorMessage: "Failed to load admins.",
        admin: req.session.admin,
      });
    }
  },
);

router.post(
  "/admins/create",
  sessionAuth,
  superAdminOnly,
  async (req: Request, res: Response) => {
    try {
      const { name, email, password, role } = req.body;

      const existing = await Admin.findOne({ email });
      if (existing) {
        return res.redirect(
          "/admins?error=Admin with this email already exists",
        );
      }

      const hashed = await bcrypt.hash(password, 12);
      await Admin.create({
        name,
        email,
        password: hashed,
        role: role || "admin",
      });

      res.redirect("/admins?success=Admin created successfully");
    } catch {
      res.redirect("/admins?error=Failed to create admin");
    }
  },
);

router.post(
  "/admins/:id/delete",
  sessionAuth,
  superAdminOnly,
  async (req: Request, res: Response) => {
    try {
      if (req.params.id === req.session.admin!.userId) {
        return res.redirect("/admins?error=You cannot delete yourself");
      }
      await Admin.findByIdAndDelete(req.params.id);
      res.redirect("/admins?success=Admin deleted successfully");
    } catch {
      res.redirect("/admins?error=Failed to delete admin");
    }
  },
);

export const ViewRoutes = router;
