const bcrypt = require("bcryptjs");
const { query } = require("../../config/db");
const { env } = require("../../config/env");
const { getFirebaseAdmin } = require("../../config/firebase");
const { sendOtpEmail } = require("../../config/mailer");
const { AppError } = require("../../utils/app-error");
const { createToken } = require("../../utils/jwt");
const { generateOtp, getOtpExpiryDate, hashOtp } = require("../../utils/otp");
const { mapUserResponse } = require("../../utils/user");

const OTP_PURPOSES = {
  SIGNUP: "signup",
  FORGOT_PASSWORD: "forgot_password",
};

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());

const validatePassword = (password) => String(password || "").trim().length >= 6;

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const buildDevOtpData = (otp) =>
  env.NODE_ENV === "production"
    ? {}
    : {
        otp,
      };

const saveOtp = async ({ email, otp, purpose }) => {
  const otpHash = hashOtp(otp);
  const expiresAt = getOtpExpiryDate();

  await query(
    `
      INSERT INTO user_otps (email, purpose, otp_hash, expires_at)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        otp_hash = VALUES(otp_hash),
        expires_at = VALUES(expires_at),
        updated_at = CURRENT_TIMESTAMP
    `,
    [email, purpose, otpHash, expiresAt]
  );

  return expiresAt;
};

const assertOtp = async ({ email, otp, purpose }) => {
  const otpRows = await query(
    "SELECT * FROM user_otps WHERE email = ? AND purpose = ? LIMIT 1",
    [email, purpose]
  );

  if (!otpRows.length) {
    throw new AppError("OTP not found. Please request a new OTP.", 400, "OTP_NOT_FOUND");
  }

  const otpRow = otpRows[0];
  const isExpired = new Date(otpRow.expires_at).getTime() < Date.now();

  if (isExpired) {
    throw new AppError("OTP has expired. Please request a new OTP.", 400, "OTP_EXPIRED");
  }

  if (hashOtp(otp) !== otpRow.otp_hash) {
    throw new AppError("Invalid OTP", 400, "INVALID_OTP");
  }
};

const deleteOtp = async ({ email, purpose }) => {
  await query("DELETE FROM user_otps WHERE email = ? AND purpose = ?", [email, purpose]);
};

const getUserByEmail = async (email) => {
  const users = await query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
  return users[0] || null;
};

const getUserById = async (userId) => {
  const users = await query("SELECT * FROM users WHERE id = ? LIMIT 1", [userId]);
  return users[0] || null;
};

const createAuthPayload = (user) => {
  const token = createToken({
    userId: user.id,
    email: user.email,
  });

  return {
    token,
    user: mapUserResponse(user),
  };
};

const sendOtpFlow = async ({ email, purpose }) => {
  const otp = generateOtp();
  await saveOtp({ email, otp, purpose });

  const emailSubject =
    purpose === OTP_PURPOSES.SIGNUP ? "Verify your account" : "Reset your password";

  const sentOnEmail = await sendOtpEmail({
    to: email,
    subject: emailSubject,
    otp,
    purpose,
  });

  return {
    emailSent: sentOnEmail,
    ...buildDevOtpData(otp),
  };
};

const signup = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  if (!validateEmail(normalizedEmail)) {
    throw new AppError("A valid email is required", 400, "VALIDATION_ERROR");
  }

  if (!validatePassword(password)) {
    throw new AppError("Password must be at least 6 characters long", 400, "VALIDATION_ERROR");
  }

  const existingUser = await getUserByEmail(normalizedEmail);

  if (existingUser?.is_verified) {
    throw new AppError("User already exists. Please sign in instead.", 409, "USER_ALREADY_EXISTS");
  }

  const passwordHash = await bcrypt.hash(password, 10);

  if (existingUser) {
    await query(
      `
        UPDATE users
        SET password_hash = ?, is_verified = 0, is_profile_complete = IF(name IS NULL OR name = '', 0, 1)
        WHERE id = ?
      `,
      [passwordHash, existingUser.id]
    );
  } else {
    await query(
      `
        INSERT INTO users (email, password_hash, is_verified, is_profile_complete)
        VALUES (?, ?, 0, 0)
      `,
      [normalizedEmail, passwordHash]
    );
  }

  const user = await getUserByEmail(normalizedEmail);
  const otpData = await sendOtpFlow({
    email: normalizedEmail,
    purpose: OTP_PURPOSES.SIGNUP,
  });

  return {
    user: mapUserResponse(user),
    isVerified: false,
    isProfileComplete: Boolean(user.is_profile_complete),
    ...otpData,
  };
};

const verifySignupOtp = async ({ email, otp, fcmToken }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  await assertOtp({
    email: normalizedEmail,
    otp,
    purpose: OTP_PURPOSES.SIGNUP,
  });

  await deleteOtp({ email: normalizedEmail, purpose: OTP_PURPOSES.SIGNUP });
  await query(
    `
      UPDATE users
      SET is_verified = 1, fcm_token = ?
      WHERE id = ?
    `,
    [fcmToken || null, user.id]
  );

  const updatedUser = await getUserById(user.id);
  return createAuthPayload(updatedUser);
};

const resendSignupOtp = async ({ email }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (user.is_verified) {
    throw new AppError("User is already verified", 400, "USER_ALREADY_VERIFIED");
  }

  return sendOtpFlow({
    email: normalizedEmail,
    purpose: OTP_PURPOSES.SIGNUP,
  });
};

const signin = async ({ email, password, fcmToken }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user || !user.password_hash) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);

  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  if (!user.is_verified) {
    throw new AppError("Account is not verified. Please verify OTP first.", 403, "ACCOUNT_NOT_VERIFIED");
  }

  await query("UPDATE users SET fcm_token = ? WHERE id = ?", [fcmToken || null, user.id]);

  const updatedUser = await getUserById(user.id);
  return createAuthPayload(updatedUser);
};

const verifyFirebaseIdentityToken = async (identityToken, provider) => {
  const firebaseAdmin = getFirebaseAdmin();

  if (!firebaseAdmin) {
    throw new AppError(
      "Firebase admin is not configured on the server",
      500,
      "FIREBASE_NOT_CONFIGURED"
    );
  }

  const decoded = await firebaseAdmin.auth().verifyIdToken(identityToken);
  const signInProvider = decoded.firebase?.sign_in_provider;

  if (provider === "google" && signInProvider !== "google.com") {
    throw new AppError("identityToken is not from Google sign-in", 400, "INVALID_SOCIAL_PROVIDER");
  }

  if (provider === "apple" && signInProvider !== "apple.com") {
    throw new AppError("identityToken is not from Apple sign-in", 400, "INVALID_SOCIAL_PROVIDER");
  }

  if (!decoded.email) {
    throw new AppError("Email was not found in identityToken", 400, "EMAIL_NOT_FOUND");
  }

  return decoded;
};

const socialSignin = async ({ provider, identityToken, fcmToken }) => {
  if (!["google", "apple"].includes(provider)) {
    throw new AppError(
      "Only google and apple social sign in are supported",
      400,
      "INVALID_SOCIAL_PROVIDER"
    );
  }

  if (!identityToken) {
    throw new AppError("identityToken is required", 400, "VALIDATION_ERROR");
  }

  const decoded = await verifyFirebaseIdentityToken(identityToken, provider);
  const email = normalizeEmail(decoded.email);
  const user = await getUserByEmail(email);

  const providerColumn = provider === "google" ? "google_uid" : "apple_uid";
  const providedName = decoded.name ? String(decoded.name).trim() : null;

  if (user) {
    await query(
      `
        UPDATE users
        SET ${providerColumn} = ?, is_verified = 1, fcm_token = ?, name = COALESCE(name, ?)
        WHERE id = ?
      `,
      [decoded.uid, fcmToken || null, providedName, user.id]
    );
  } else {
    await query(
      `
        INSERT INTO users (
          email,
          name,
          ${providerColumn},
          is_verified,
          is_profile_complete,
          fcm_token
        )
        VALUES (?, ?, ?, 1, ?, ?)
      `,
      [email, providedName, decoded.uid, providedName ? 1 : 0, fcmToken || null]
    );
  }

  const updatedUser = await getUserByEmail(email);
  return createAuthPayload(updatedUser);
};

const forgotPassword = async ({ email }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const otpData = await sendOtpFlow({
    email: normalizedEmail,
    purpose: OTP_PURPOSES.FORGOT_PASSWORD,
  });

  return {
    email: normalizedEmail,
    ...otpData,
  };
};

const resetPassword = async ({ email, otp, newPassword }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (!validatePassword(newPassword)) {
    throw new AppError("New password must be at least 6 characters long", 400, "VALIDATION_ERROR");
  }

  await assertOtp({
    email: normalizedEmail,
    otp,
    purpose: OTP_PURPOSES.FORGOT_PASSWORD,
  });

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, user.id]);
  await deleteOtp({ email: normalizedEmail, purpose: OTP_PURPOSES.FORGOT_PASSWORD });

  return {
    email: normalizedEmail,
  };
};

const updateProfile = async ({ userId, name }) => {
  const trimmedName = String(name || "").trim();

  if (!trimmedName) {
    throw new AppError("Name is required", 400, "VALIDATION_ERROR");
  }

  await query(
    `
      UPDATE users
      SET name = ?, is_profile_complete = 1
      WHERE id = ?
    `,
    [trimmedName, userId]
  );

  const updatedUser = await getUserById(userId);

  return {
    user: mapUserResponse(updatedUser),
  };
};

const logout = async ({ userId }) => {
  await query("UPDATE users SET fcm_token = NULL WHERE id = ?", [userId]);
};

const deleteUser = async ({ userId }) => {
  const user = await getUserById(userId);

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  await query("DELETE FROM user_otps WHERE email = ?", [user.email]);
  await query("DELETE FROM users WHERE id = ?", [userId]);
};

const listUsers = async () => {
  const users = await query(
    `
      SELECT id, email, name, is_verified, is_profile_complete, fcm_token, created_at, updated_at
      FROM users
      ORDER BY id DESC
    `
  );

  return users.map((user) => ({
    ...mapUserResponse(user),
    hasFcmToken: Boolean(user.fcm_token),
  }));
};

module.exports = {
  signup,
  verifySignupOtp,
  resendSignupOtp,
  signin,
  socialSignin,
  forgotPassword,
  resetPassword,
  updateProfile,
  logout,
  deleteUser,
  listUsers,
};
