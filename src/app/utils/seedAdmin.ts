import { Admin } from "../modules/admin/admin.model";
import bcrypt from "bcryptjs";

export const seedAdmin = async () => {
  try {
    const existingAdmin = await Admin.findOne({
      email: process.env.ADMIN_EMAIL,
    });

    if (existingAdmin) {
      console.log("Admin already exists. Skipping seeding.");
      return;
    }

    const hashPassword = await bcrypt.hash(
      process.env.ADMIN_PASSWORD as string,
      12,
    );

    await Admin.create({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: hashPassword,
      role: "super_admin",
    });

    console.log("Default admin seeded successfully.");
  } catch (err) {
    console.error("Error during seed admin: ", err);
  }
};
