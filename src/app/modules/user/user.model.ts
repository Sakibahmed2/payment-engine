import mongoose, { Schema } from "mongoose";
import { IUser, USER_ROLE } from "./user.interface";

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: USER_ROLE,
      default: USER_ROLE.USER,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "Users", required: false },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Users = mongoose.model<IUser>("Users", userSchema);
