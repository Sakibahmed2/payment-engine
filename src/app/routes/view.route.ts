import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { Project } from "../modules/project/project.model";
import { Transaction } from "../modules/transaction/transaction.model";
import { Types } from "mongoose";
import {
  sessionAuth,
  superAdminOnly,
} from "../middlewares/session.auth.middleware";
import { ProjectServices } from "../modules/project/project.service";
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

      const gateways: any = {
        sslcommerz: {
          enabled: sslcommerzEnabled === "on" || sslcommerzEnabled === true,
          storeId: sslStoreId,
          storePass: sslStorePass,
          paymentApi: sslPaymentApi,
          validationApi: sslValidationApi,
        },
        bkash: {
          enabled: bkashEnabled === "on" || bkashEnabled === true,
          appKey: bkashAppKey,
          appSecret: bkashAppSecret,
          username: bkashUsername,
          password: bkashPassword,
          callbackUrl: bkashCallbackUrl,
        },
        stripe: {
          enabled: stripeEnabled === "on" || stripeEnabled === true,
          secretKey: stripeSecretKey,
          webhookSecret: stripeWebhookSecret,
        },
      };

      // If SSLCommerz was previously required, default-enable when fields present
      if (
        gateways.sslcommerz.enabled !== true &&
        (sslStoreId || sslStorePass || sslPaymentApi || sslValidationApi)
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

// ** Payments **

router.get("/payments", sessionAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = 25;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query.status && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    if (req.query.projectId) {
      filter.projectId = req.query.projectId;
    }

    const [payments, total, projects] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Transaction.countDocuments(filter),
      Project.find().select("projectId projectName").lean(),
    ]);

    res.render("pages/payments", {
      title: "Payments",
      admin: req.session.admin,
      payments,
      projects,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      filters: req.query,
    });
  } catch {
    res.render("pages/error", {
      title: "Error",
      errorCode: 500,
      errorMessage: "Failed to load payments.",
      admin: req.session.admin,
    });
  }
});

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
