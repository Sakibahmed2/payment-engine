import AppError from "../ErrorHalper/AppError";
import { Admin } from "../models/admin.model";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/jwt";

const loginAdmin = async (email: string, password: string) => {
  const isAdminExist = await Admin.findOne({ email });

  if (!isAdminExist) {
    throw new AppError(404, "Admin not found!");
  }

  const matchPassword = await bcrypt.compare(password, isAdminExist.password);

  if (!matchPassword) {
    throw new AppError(403, "Password is incorrect!");
  }

  const payload = {
    userId: isAdminExist._id,
    email: isAdminExist.email,
  };

  const token = generateToken(payload);

  return token;
};

export const AdminServices = {
  loginAdmin,
};
