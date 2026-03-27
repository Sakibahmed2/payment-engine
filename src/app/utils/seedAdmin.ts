import { Users } from "../modules/user/user.model";
import bcrypt from "bcryptjs";

export const seedAdmin = async () => {
  try {
    const existingAdmin = await Users.findOne({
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

    await Users.create({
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
