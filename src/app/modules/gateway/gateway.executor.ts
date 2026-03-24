import { GatewayName } from "../transaction/transaction.interface";

interface RunGatewayActionParams<T> {
  gatewayName: GatewayName;
  action: "initialize" | "verify" | "webhook-verify";
  transactionId?: string;
  execute: () => Promise<T>;
}

const formatMeta = (params: RunGatewayActionParams<unknown>): string => {
  const parts = [`gateway=${params.gatewayName}`, `action=${params.action}`];
  if (params.transactionId) {
    parts.push(`transactionId=${params.transactionId}`);
  }
  return parts.join(" ");
};

export const runGatewayAction = async <T>(
  params: RunGatewayActionParams<T>,
): Promise<T> => {
  const meta = formatMeta(params);
  console.log(`[Gateway] start ${meta}`);

  try {
    const result = await params.execute();
    console.log(`[Gateway] success ${meta}`);
    return result;
  } catch (error: any) {
    console.error(
      `[Gateway] failed ${meta}: ${error?.message || "unknown error"}`,
    );
    throw error;
  }
};
