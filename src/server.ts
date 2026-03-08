import mongoose from "mongoose";
import { envVars } from "./config/env";
import { Server } from "http";
import app from "./app";
import { seedAdmin } from "./utils/seedAdmin";

let server: Server;

const startServer = async () => {
  try {
    await mongoose.connect(envVars.DB_URL);

    console.log("Connected to DB");

    server = app.listen(envVars.PORT, () => {
      console.log(`Server is running on port ${envVars.PORT}`);
    });
  } catch (err) {
    console.log("Failed to start server: ", err);
  }
};

(async () => {
  startServer();
  seedAdmin();
})();
