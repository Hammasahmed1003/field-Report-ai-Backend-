const express = require("express");
const { requireAuth } = require("../../middleware/auth.middleware");
const { asyncHandler } = require("../../utils/async-handler");
const reportController = require("./report.controller");

const router = express.Router();

router.post("/generate", requireAuth, asyncHandler(reportController.generateReport));
router.get("/", requireAuth, asyncHandler(reportController.getMyReports));
router.get("/:id", requireAuth, asyncHandler(reportController.getMyReportById));
router.delete("/:id", requireAuth, asyncHandler(reportController.deleteMyReport));

module.exports = router;
