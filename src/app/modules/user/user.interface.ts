import { Types } from "mongoose";

export enum USER_ROLE {
  ADMIN = "admin",
  SUPER_ADMIN = "super_admin",
  USER = "user",
}

export interface IUser {
  name: string;
  email: string;
  password: string;
  role: USER_ROLE;
  createdBy?: Types.ObjectId;
}
