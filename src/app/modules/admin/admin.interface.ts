export interface IAdmin {
  name: string;
  email: string;
  password: string;
  role: "admin" | "super_admin";
}
