const { sendSuccess } = require("../../utils/response");
const reportService = require("./report.service");

const generateReport = async (req, res) => {
  const data = await reportService.createIncidentReport({
    userId: req.user.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: "Incident report generated and saved successfully.",
    data,
  });
};

const getMyReports = async (req, res) => {
  const data = await reportService.listUserReports({
    userId: req.user.id,
    status: req.query.status,
  });

  return sendSuccess(res, {
    message: "Reports fetched successfully.",
    data,
  });
};

const getMyReportById = async (req, res) => {
  const data = await reportService.getUserReportById({
    userId: req.user.id,
    reportId: req.params.id,
  });

  return sendSuccess(res, {
    message: "Report fetched successfully.",
    data,
  });
};

const deleteMyReport = async (req, res) => {
  await reportService.deleteUserReport({
    userId: req.user.id,
    reportId: req.params.id,
  });

  return sendSuccess(res, {
    message: "Report deleted successfully.",
    data: null,
  });
};

module.exports = {
  generateReport,
  getMyReports,
  getMyReportById,
  deleteMyReport,
};
