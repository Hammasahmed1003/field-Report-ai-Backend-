const { sendSuccess } = require("../../utils/response");
const { listUsers } = require("../auth/auth.service");
const { listAllReports, updateReportStatus } = require("../reports/report.service");

const getUsers = async (req, res) => {
  const data = await listUsers();

  return sendSuccess(res, {
    message: "Users fetched successfully.",
    data,
  });
};

module.exports = {
  getUsers,
  getReports: async (req, res) => {
    const data = await listAllReports({
      status: req.query.status,
    });

    return sendSuccess(res, {
      message: "Reports fetched successfully.",
      data,
    });
  },
  updateReportStatus: async (req, res) => {
    const data = await updateReportStatus({
      reportId: req.params.id,
      status: req.body.status,
    });

    return sendSuccess(res, {
      message: "Report status updated successfully.",
      data,
    });
  },
};
