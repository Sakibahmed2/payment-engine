import mongoose from "mongoose";
import { Server } from "http";
import app from "./app";
import { seedAdmin } from "./utils/seedAdmin";

let server: Server;

const startServer = async () => {
  try {
    await mongoose.connect(process.env.DB_URL as string);

    console.log("Connected to DB");

    server = app.listen(process.env.PORT, () => {
      console.log(`Server is running on port ${process.env.PORT}`);
    });
  } catch (err) {
    console.log("Failed to start server: ", err);
  }
};

(async () => {
  startServer();
  seedAdmin();
})();
