import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { AdminServices } from "./user.service";
import { sendResponse } from "../../utils/sendResponse";
import { USER_ROLE } from "./user.interface";

const expectsJson = (req: Request): boolean => {
  const accept = String(req.headers.accept || "").toLowerCase();
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  const requestedWith = String(
    req.headers["x-requested-with"] || "",
  ).toLowerCase();

  return (
    requestedWith === "xmlhttprequest" ||
    accept.includes("application/json") ||
    contentType.includes("application/json")
  );
};

const getAuthUser = (req: Request) => {
  const authUser = (req as any).admin as
    | { userId: string; role: USER_ROLE; email: string }
    | undefined;

  if (!authUser) {
    throw new Error("Unauthorized");
  }

  return authUser;
};

const loginAdmin = catchAsync(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const result = await AdminServices.loginAdmin(email, password);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Login successful!",
    data: result,
  });
});

const createUser = catchAsync(async (req: Request, res: Response) => {
  try {
    const actor = getAuthUser(req);
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      const message = "Name, email and password are required";
      if (!expectsJson(req)) {
        return res.redirect(`/admins?error=${encodeURIComponent(message)}`);
      }
      return sendResponse(res, {
        statusCode: 400,
        success: false,
        message,
        data: null,
      });
    }

    const created = await AdminServices.createUser(
      { name, email, password, role },
      actor,
    );

    if (!expectsJson(req)) {
      return res.redirect("/admins?success=User created successfully");
    }

    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: "User created successfully",
      data: created,
    });
  } catch (error: any) {
    if (!expectsJson(req)) {
      const message = error?.message || "Failed to create user";
      return res.redirect(`/admins?error=${encodeURIComponent(message)}`);
    }
    throw error;
  }
});

const getUsers = catchAsync(async (req: Request, res: Response) => {
  const actor = getAuthUser(req);
  const users = await AdminServices.getUsersForManagement(actor);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Users retrieved successfully",
    data: users,
  });
});

const getUserById = catchAsync(async (req: Request, res: Response) => {
  const actor = getAuthUser(req);
  const userId = String(req.params.id || "").trim();
  const user = await AdminServices.getUserById(userId, actor);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "User retrieved successfully",
    data: user,
  });
});

const deleteUser = catchAsync(async (req: Request, res: Response) => {
  try {
    const actor = getAuthUser(req);
    const userId = String(req.params.id || "").trim();
    await AdminServices.deleteUser(userId, actor);

    if (!expectsJson(req)) {
      return res.redirect("/admins?success=User deleted successfully");
    }

    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "User deleted successfully",
      data: null,
    });
  } catch (error: any) {
    if (!expectsJson(req)) {
      const message = error?.message || "Failed to delete user";
      return res.redirect(`/admins?error=${encodeURIComponent(message)}`);
    }
    throw error;
  }
});

const getMyProjects = catchAsync(async (req: Request, res: Response) => {
  const actor = getAuthUser(req);
  const projects = await AdminServices.getMyProjects(actor);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Projects retrieved successfully",
    data: projects,
  });
});

const getMyTransactions = catchAsync(async (req: Request, res: Response) => {
  const actor = getAuthUser(req);
  const transactions = await AdminServices.getMyTransactions(actor);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Transactions retrieved successfully",
    data: transactions,
  });
});

export const AdminControllers = {
  loginAdmin,
  createUser,
  getUsers,
  getUserById,
  deleteUser,
  getMyProjects,
  getMyTransactions,
};
