const express = require("express");
const { asyncHandler } = require("../../utils/async-handler");
const adminController = require("./admin.controller");

const router = express.Router();

router.get("/users", asyncHandler(adminController.getUsers));
router.get("/reports", asyncHandler(adminController.getReports));
router.patch("/reports/:id/status", asyncHandler(adminController.updateReportStatus));

module.exports = router;
