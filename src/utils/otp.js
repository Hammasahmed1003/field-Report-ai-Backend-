const crypto = require("crypto");
const { env } = require("../config/env");

const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const getOtpExpiryDate = () => {
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + env.OTP_EXPIRY_MINUTES);
  return expiresAt;
};

module.exports = {
  generateOtp,
  hashOtp,
  getOtpExpiryDate,
};
