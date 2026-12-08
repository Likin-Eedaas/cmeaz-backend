const crypto = require("crypto");

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(otp) {
  return crypto
    .createHmac("sha256", process.env.OTP_SECRET)
    .update(String(otp))
    .digest("hex");
}

function safeHashMatch(candidate, storedHash) {
  const candidateBuffer = Buffer.from(hashOtp(candidate), "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");
  return candidateBuffer.length === storedBuffer.length &&
    crypto.timingSafeEqual(candidateBuffer, storedBuffer);
}

module.exports = { generateOtp, hashOtp, safeHashMatch };
