import dotenv from "dotenv";

dotenv.config();

interface TEnvConfig {
  PORT: number;
  DB_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
}

const loadEnvVariables = (): TEnvConfig => {
  return {
    PORT: Number(process.env.PORT) as number,
    DB_URL: process.env.DB_URL as string,
    JWT_SECRET: process.env.JWT_SECRET as string,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN as string,
  };
};

export const envVars = loadEnvVariables();
