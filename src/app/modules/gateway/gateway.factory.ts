import AppError from "../../ErrorHalper/AppError";
import { IPaymentGateway } from "./gateway.interface";
import { IProject } from "../project/project.interface";
import { GatewayName } from "../transaction/transaction.interface";
import { GATEWAY_CATALOG } from "./gateway.catalog";

export const GatewayFactory = {
  getGateway(gatewayName: GatewayName, project: IProject): IPaymentGateway {
    if (!project.gateways) {
      throw new AppError(400, "No gateway configuration found for project");
    }

    const entry = GATEWAY_CATALOG[gatewayName];
    if (!entry) {
      throw new AppError(400, "Unsupported payment gateway");
    }

    return entry.createGateway(project);
  },
};
