const { query } = require("../../config/db");
const { env } = require("../../config/env");
const { getOpenAIClient } = require("../../config/openai");
const { AppError } = require("../../utils/app-error");
const { mapIncidentReport } = require("../../utils/report");

const REPORT_STATUSES = ["submitted", "approved", "critical"];
const SEVERITY_LEVELS = ["low", "medium", "critical"];

const validateReportStatus = (status) => !status || status === "all" || REPORT_STATUSES.includes(status);

const normalizeSeverityLevel = (severityLevel) => String(severityLevel || "").trim().toLowerCase();

const validateRequiredString = (value) => String(value || "").trim().length > 0;

const getReportById = async (reportId) => {
  const reports = await query("SELECT * FROM incident_reports WHERE id = ? LIMIT 1", [reportId]);
  return reports[0] || null;
};

const assertValidPayload = (payload) => {
  const requiredFields = [
    ["incidentType", payload.incidentType],
    ["reportTitle", payload.reportTitle],
    ["severityLevel", payload.severityLevel],
    ["whoWasInvolved", payload.whoWasInvolved],
    ["whatHappened", payload.whatHappened],
    ["whereItHappened", payload.whereItHappened],
    ["whenDate", payload.whenDate],
    ["whenTime", payload.whenTime],
    ["whyDidItHappen", payload.whyDidItHappen],
    ["howDidItHappen", payload.howDidItHappen],
  ];

  const missingFields = requiredFields
    .filter(([, value]) => !validateRequiredString(value))
    .map(([field]) => field);

  if (missingFields.length) {
    throw new AppError("Missing required report fields", 400, "VALIDATION_ERROR", {
      missingFields,
    });
  }

  const severityLevel = normalizeSeverityLevel(payload.severityLevel);

  if (!SEVERITY_LEVELS.includes(severityLevel)) {
    throw new AppError(
      "severityLevel must be one of low, medium, or critical",
      400,
      "VALIDATION_ERROR"
    );
  }

  return {
    ...payload,
    severityLevel,
  };
};

const generateAiIncidentSections = async (payload) => {
  const client = getOpenAIClient();

  if (!client) {
    throw new AppError(
      "OpenAI is not configured. Add OPENAI_API_KEY to your .env file.",
      500,
      "OPENAI_NOT_CONFIGURED"
    );
  }

  const response = await client.responses.create({
    model: env.OPENAI_MODEL,
    reasoning: { effort: "low" },
    input: [
      {
        role: "developer",
        content: [
          {
            type: "input_text",
            text:
              "Generate a professional incident report in JSON. Keep it factual, concise, and safety-oriented. Do not invent laws from a specific country. If legal guidance is unclear, write general compliance and reporting actions.",
          },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: JSON.stringify({
              incidentType: payload.incidentType,
              reportTitle: payload.reportTitle,
              severityLevel: payload.severityLevel,
              whoWasInvolved: payload.whoWasInvolved,
              whatHappened: payload.whatHappened,
              whereItHappened: payload.whereItHappened,
              whenDate: payload.whenDate,
              whenTime: payload.whenTime,
              additionalTimeContext: payload.additionalTimeContext || "",
              whyDidItHappen: payload.whyDidItHappen,
              howDidItHappen: payload.howDidItHappen,
            }),
          },
        ],
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "incident_report_result",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            incidentType: { type: "string" },
            who: { type: "string" },
            what: { type: "string" },
            where: { type: "string" },
            when: { type: "string" },
            why: { type: "string" },
            how: { type: "string" },
            summary: { type: "string" },
            officerResponse: { type: "string" },
            supportingActions: { type: "string" },
            conclusion: { type: "string" },
          },
          required: [
            "incidentType",
            "who",
            "what",
            "where",
            "when",
            "why",
            "how",
            "summary",
            "officerResponse",
            "supportingActions",
            "conclusion",
          ],
        },
      },
    },
  });

  const textOutput = response.output_text;

  if (!textOutput) {
    throw new AppError("OpenAI did not return report content", 502, "OPENAI_EMPTY_RESPONSE");
  }

  try {
    return JSON.parse(textOutput);
  } catch (error) {
    throw new AppError("Failed to parse OpenAI report response", 502, "OPENAI_PARSE_ERROR");
  }
};

const shouldSkipAiGeneration = (error) => {
  if (error instanceof AppError && String(error.code || "").startsWith("OPENAI_")) {
    return true;
  }

  if (error?.status || error?.statusCode) {
    return true;
  }

  if (["insufficient_quota", "rate_limit_exceeded"].includes(error?.code)) {
    return true;
  }

  return false;
};

const createIncidentReport = async ({ userId, payload }) => {
  const validatedPayload = assertValidPayload(payload);
  let aiReport = null;

  try {
    aiReport = await generateAiIncidentSections(validatedPayload);
  } catch (error) {
    if (!shouldSkipAiGeneration(error)) {
      throw error;
    }

    aiReport = null;
  }

  const result = await query(
    `
      INSERT INTO incident_reports (
        user_id,
        incident_type,
        stepper,
        report_title,
        severity_level,
        who_was_involved,
        what_happened,
        where_it_happened,
        when_date,
        when_time,
        additional_time_context,
        why_did_it_happen,
        how_did_it_happen,
        generated_summary,
        officer_response,
        supporting_actions,
        conclusion_text,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')
    `,
    [
      userId,
      validatedPayload.incidentType.trim(),
      validatedPayload.stepper ? String(validatedPayload.stepper).trim() : null,
      validatedPayload.reportTitle.trim(),
      validatedPayload.severityLevel,
      validatedPayload.whoWasInvolved.trim(),
      validatedPayload.whatHappened.trim(),
      validatedPayload.whereItHappened.trim(),
      validatedPayload.whenDate.trim(),
      validatedPayload.whenTime.trim(),
      validatedPayload.additionalTimeContext ? validatedPayload.additionalTimeContext.trim() : null,
      validatedPayload.whyDidItHappen.trim(),
      validatedPayload.howDidItHappen.trim(),
      aiReport?.summary || null,
      aiReport?.officerResponse || null,
      aiReport?.supportingActions || null,
      aiReport?.conclusion || null,
    ]
  );

  const savedReport = await getReportById(result.insertId);
  return mapIncidentReport(savedReport);
};

const listUserReports = async ({ userId, status }) => {
  if (!validateReportStatus(status)) {
    throw new AppError("Invalid status filter", 400, "VALIDATION_ERROR");
  }

  const params = [userId];
  let sql = "SELECT * FROM incident_reports WHERE user_id = ?";

  if (status && status !== "all") {
    sql += " AND status = ?";
    params.push(status);
  }

  sql += " ORDER BY id DESC";

  const reports = await query(sql, params);
  return reports.map(mapIncidentReport);
};

const getUserReportById = async ({ userId, reportId }) => {
  const reports = await query(
    "SELECT * FROM incident_reports WHERE id = ? AND user_id = ? LIMIT 1",
    [reportId, userId]
  );

  if (!reports.length) {
    throw new AppError("Report not found", 404, "REPORT_NOT_FOUND");
  }

  return mapIncidentReport(reports[0]);
};

const deleteUserReport = async ({ userId, reportId }) => {
  const report = await getReportById(reportId);

  if (!report || Number(report.user_id) !== Number(userId)) {
    throw new AppError("Report not found", 404, "REPORT_NOT_FOUND");
  }

  if (report.status === "approved") {
    throw new AppError("Approved reports cannot be deleted", 400, "REPORT_DELETE_NOT_ALLOWED");
  }

  await query("DELETE FROM incident_reports WHERE id = ?", [reportId]);
};

const listAllReports = async ({ status }) => {
  if (!validateReportStatus(status)) {
    throw new AppError("Invalid status filter", 400, "VALIDATION_ERROR");
  }

  const params = [];
  let sql = "SELECT * FROM incident_reports";

  if (status && status !== "all") {
    sql += " WHERE status = ?";
    params.push(status);
  }

  sql += " ORDER BY id DESC";

  const reports = await query(sql, params);
  return reports.map(mapIncidentReport);
};

const updateReportStatus = async ({ reportId, status }) => {
  const normalizedStatus = String(status || "").trim().toLowerCase();

  if (!REPORT_STATUSES.includes(normalizedStatus)) {
    throw new AppError(
      "status must be one of submitted, approved, or critical",
      400,
      "VALIDATION_ERROR"
    );
  }

  const report = await getReportById(reportId);

  if (!report) {
    throw new AppError("Report not found", 404, "REPORT_NOT_FOUND");
  }

  await query("UPDATE incident_reports SET status = ? WHERE id = ?", [normalizedStatus, reportId]);
  const updatedReport = await getReportById(reportId);
  return mapIncidentReport(updatedReport);
};

module.exports = {
  createIncidentReport,
  listUserReports,
  getUserReportById,
  deleteUserReport,
  listAllReports,
  updateReportStatus,
};
