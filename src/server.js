
require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5000;

function validateConfig() {
  for (const name of ["JWT_SECRET", "OTP_SECRET"]) {
    if (!process.env[name] || process.env[name].length < 32) {
      throw new Error(`${name} must be set to a random value with at least 32 characters`);
    }
  }
  const ttl = Number(process.env.OTP_TTL_SECONDS || 30);
  const resendCooldown = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 60);
  if (!Number.isInteger(ttl) || ttl < 10 || ttl > 1800) throw new Error("OTP_TTL_SECONDS must be a whole number between 10 and 1800");
  if (!Number.isInteger(resendCooldown) || resendCooldown < 1 || resendCooldown > 3600) throw new Error("OTP_RESEND_COOLDOWN_SECONDS must be a whole number between 1 and 3600");
  if (process.env.NODE_ENV === "production" && process.env.CONNECT_DB !== "true") throw new Error("CONNECT_DB=true is required in production");
  if (process.env.NODE_ENV === "production" && !process.env.CLIENT_ORIGIN) throw new Error("CLIENT_ORIGIN is required in production");
}

async function start() {
  try {
    validateConfig();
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
