import AppError from "../../ErrorHalper/AppError";
import { Users } from "./user.model";
import bcrypt from "bcryptjs";
import { generateToken } from "../../utils/jwt";
import { USER_ROLE } from "./user.interface";
import { Types } from "mongoose";
import { Project } from "../project/project.model";
import { Transaction } from "../transaction/transaction.model";

const loginAdmin = async (email: string, password: string) => {
  const admin = await Users.findOne({ email }).select("+password");

  if (!admin) {
    throw new AppError(401, "Invalid email or password");
  }

  const isMatch = await bcrypt.compare(password, admin.password);

  if (!isMatch) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = generateToken({
    userId: admin._id,
    email: admin.email,
    role: admin.role,
  });

  return {
    token,
    user: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
    },
  };
};

type AuthUser = {
  userId: string;
  role: USER_ROLE;
  email: string;
};

const canManageTargetRole = (
  actorRole: USER_ROLE,
  targetRole: USER_ROLE,
): boolean => {
  if (actorRole === USER_ROLE.SUPER_ADMIN) return true;
  if (actorRole === USER_ROLE.ADMIN) return targetRole === USER_ROLE.USER;
  return false;
};

const createUser = async (
  payload: {
    name: string;
    email: string;
    password: string;
    role?: USER_ROLE;
  },
  actor: AuthUser,
) => {
  const role = payload.role ?? USER_ROLE.USER;

  if (!canManageTargetRole(actor.role, role)) {
    throw new AppError(403, "You are not allowed to create this role");
  }

  const existing = await Users.findOne({ email: payload.email });
  if (existing) {
    throw new AppError(409, "User with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(payload.password, 12);

  const created = (await Users.create({
    name: payload.name,
    email: payload.email,
    password: hashedPassword,
    role,
    createdBy: new Types.ObjectId(actor.userId),
  })) as any;

  return {
    id: created._id,
    name: created.name,
    email: created.email,
    role: created.role,
    createdAt: created.createdAt,
  };
};

const getUsersForManagement = async (actor: AuthUser) => {
  if (actor.role === USER_ROLE.SUPER_ADMIN) {
    return Users.find()
      .select("name email role createdAt createdBy")
      .sort({ createdAt: -1 })
      .lean();
  }

  if (actor.role === USER_ROLE.ADMIN) {
    return Users.find({ role: USER_ROLE.USER })
      .select("name email role createdAt createdBy")
      .sort({ createdAt: -1 })
      .lean();
  }

  throw new AppError(403, "You are not allowed to manage users");
};

const getUserById = async (userId: string, actor: AuthUser) => {
  const target = await Users.findById(userId)
    .select("name email role createdAt updatedAt createdBy")
    .lean();

  if (!target) {
    throw new AppError(404, "User not found");
  }

  if (!canManageTargetRole(actor.role, target.role)) {
    if (String(target._id) !== actor.userId) {
      throw new AppError(403, "You are not allowed to view this user");
    }
  }

  const ownedProjects = await Project.find({
    createdBy: new Types.ObjectId(String(target._id)),
  })
    .select("projectId")
    .lean();

  const projectIds = ownedProjects.map((project) => project.projectId);

  let transactionCount = 0;
  let totalTransactionAmount = 0;

  if (projectIds.length > 0) {
    const transactionSummary = await Transaction.aggregate([
      { $match: { projectId: { $in: projectIds } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          totalAmount: { $sum: "$amount" },
        },
      },
    ]);

    transactionCount = transactionSummary[0]?.count ?? 0;
    totalTransactionAmount = transactionSummary[0]?.totalAmount ?? 0;
  }

  return {
    ...target,
    projectCount: ownedProjects.length,
    transactionCount,
    totalTransactionAmount,
  };
};

const deleteUser = async (targetUserId: string, actor: AuthUser) => {
  if (targetUserId === actor.userId) {
    throw new AppError(400, "You cannot delete yourself");
  }

  const target = await Users.findById(targetUserId).lean();
  if (!target) {
    throw new AppError(404, "User not found");
  }

  if (!canManageTargetRole(actor.role, target.role)) {
    throw new AppError(403, "You are not allowed to delete this user");
  }

  await Users.findByIdAndDelete(targetUserId);
  return { deleted: true };
};

const getMyProjects = async (actor: AuthUser) => {
  return Project.find({ createdBy: new Types.ObjectId(actor.userId) })
    .select(
      [
        "-secretKey",
        "-gateways.sslcommerz.storePass",
        "-gateways.bkash.appSecret",
        "-gateways.bkash.password",
        "-gateways.stripe.secretKey",
        "-gateways.stripe.webhookSecret",
        "-gateways.crypto.apiKey",
        "-gateways.crypto.ipnKey",
      ].join(" "),
    )
    .sort({ createdAt: -1 })
    .lean();
};

const getMyTransactions = async (actor: AuthUser) => {
  const myProjects = await Project.find({
    createdBy: new Types.ObjectId(actor.userId),
  })
    .select("projectId")
    .lean();

  const projectIds = myProjects.map((item) => item.projectId);
  if (projectIds.length === 0) return [];

  return Transaction.find({ projectId: { $in: projectIds } })
    .sort({ createdAt: -1 })
    .lean();
};

export const AdminServices = {
  loginAdmin,
  createUser,
  getUsersForManagement,
  getUserById,
  deleteUser,
  getMyProjects,
  getMyTransactions,
};
