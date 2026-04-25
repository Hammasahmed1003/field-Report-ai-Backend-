const { sendSuccess } = require("../../utils/response");
const authService = require("./auth.service");

const signup = async (req, res) => {
  const data = await authService.signup(req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: "Signup successful. OTP sent for verification.",
    data,
  });
};

const verifySignupOtp = async (req, res) => {
  const data = await authService.verifySignupOtp(req.body);

  return sendSuccess(res, {
    message: "OTP verified successfully.",
    data,
  });
};

const resendSignupOtp = async (req, res) => {
  const data = await authService.resendSignupOtp(req.body);

  return sendSuccess(res, {
    message: "OTP resent successfully.",
    data,
  });
};

const signin = async (req, res) => {
  const data = await authService.signin(req.body);

  return sendSuccess(res, {
    message: "Signin successful.",
    data,
  });
};

const socialSignin = async (req, res) => {
  const data = await authService.socialSignin({
    provider: req.params.provider,
    ...req.body,
  });

  return sendSuccess(res, {
    message: `${req.params.provider} signin successful.`,
    data,
  });
};

const forgotPassword = async (req, res) => {
  const data = await authService.forgotPassword(req.body);

  return sendSuccess(res, {
    message: "Password reset OTP sent successfully.",
    data,
  });
};

const resetPassword = async (req, res) => {
  const data = await authService.resetPassword(req.body);

  return sendSuccess(res, {
    message: "Password reset successful.",
    data,
  });
};

const updateProfile = async (req, res) => {
  const data = await authService.updateProfile({
    userId: req.user.id,
    ...req.body,
  });

  return sendSuccess(res, {
    message: "Profile updated successfully.",
    data,
  });
};

const logout = async (req, res) => {
  await authService.logout({ userId: req.user.id });

  return sendSuccess(res, {
    message: "Logout successful.",
    data: null,
  });
};

const deleteUser = async (req, res) => {
  await authService.deleteUser({ userId: req.user.id });

  return sendSuccess(res, {
    message: "User deleted successfully.",
    data: null,
  });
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
};
