
require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    // Start the server without MongoDB for now
    if (process.env.CONNECT_DB === "true") {
      await connectDB();
    } else {
      console.log("MongoDB connection skipped (development mode)");
    }

    app.listen(PORT, () => {
      console.log(`CMEAZ API running at http://localhost:${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

start();
