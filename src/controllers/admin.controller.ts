import { Request, Response } from "express";
import { catchAsync } from "../utils/catchAsync";
import { AdminServices } from "../services/admin.service";
import { sendResponse } from "../utils/sendResponse";

const loginAdmin = catchAsync(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const result = await AdminServices.loginAdmin(email, password);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Admin logged in successfully!",
    data: result,
  });
});

export const AdminControllers = {
  loginAdmin,
};
