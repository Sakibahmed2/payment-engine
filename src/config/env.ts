import dotenv from "dotenv";

dotenv.config();

interface TEnvConfig {
  PORT: number;
  DB_URL: string;
}

const loadEnvVariables = (): TEnvConfig => {
  return {
    PORT: Number(process.env.PORT) as number,
    DB_URL: process.env.DB_URL as string,
  };
};

export const envVars = loadEnvVariables();
