import { Admin } from "../models/admin.model";
import bcrypt from "bcryptjs";

const adminCredentials = {
  name: "Admin User",
  email: "admin@gmail.com",
  password: "12345678",
};

export const seedAdmin = async () => {
  try {
    // Check if admin already exists
    const existingAdmin = await Admin.findOne({
      email: adminCredentials.email,
    });

    if (existingAdmin) {
      console.log("Admin already exists. Skipping seeding.");
      return;
    }

    console.log("Trying to create admin");

    const hashPassword = await bcrypt.hash(adminCredentials.password, 10);

    const adminPayload = {
      name: adminCredentials.name,
      email: adminCredentials.email,
      password: hashPassword,
    };

    const admin = await Admin.create(adminPayload);

    console.log("Admin created successfully: ", admin);
  } catch (err) {
    console.log("Error during seed admin: ", err);
  }
};
