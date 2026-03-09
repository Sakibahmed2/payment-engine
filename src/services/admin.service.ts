import AppError from "../ErrorHalper/AppError";
import { Admin } from "../models/admin.model";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/jwt";

const loginAdmin = async (email: string, password: string) => {
  const admin = await Admin.findOne({ email }).select("+password");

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

  return { token };
};

export const AdminServices = {
  loginAdmin,
};
