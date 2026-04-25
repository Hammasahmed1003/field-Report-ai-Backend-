const express = require("express");
const { asyncHandler } = require("../../utils/async-handler");
const { requireAuth } = require("../../middleware/auth.middleware");
const authController = require("./auth.controller");

const router = express.Router();

router.post("/signup", asyncHandler(authController.signup));
router.post("/verify-signup-otp", asyncHandler(authController.verifySignupOtp));
router.post("/resend-signup-otp", asyncHandler(authController.resendSignupOtp));
router.post("/signin", asyncHandler(authController.signin));
router.post("/social-signin/:provider", asyncHandler(authController.socialSignin));
router.post("/forgot-password", asyncHandler(authController.forgotPassword));
router.post("/reset-password", asyncHandler(authController.resetPassword));
router.patch("/profile", requireAuth, asyncHandler(authController.updateProfile));
router.post("/logout", requireAuth, asyncHandler(authController.logout));
router.delete("/account", requireAuth, asyncHandler(authController.deleteUser));

module.exports = router;
