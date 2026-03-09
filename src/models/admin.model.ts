import mongoose, { Schema } from "mongoose";
import { IAdmin } from "../interfaces/admin.interface";

const adminSchema = new Schema<IAdmin>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["admin", "super_admin"],
      default: "admin",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Admin = mongoose.model<IAdmin>("Admin", adminSchema);
