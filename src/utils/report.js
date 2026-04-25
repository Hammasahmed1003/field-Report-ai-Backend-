const mapIncidentReport = (report) => {
  const baseGeneratedReport = {
    incidentType: report.incident_type,
    who: report.who_was_involved,
    what: report.what_happened,
    where: report.where_it_happened,
    when: [report.when_date, report.when_time, report.additional_time_context]
      .filter(Boolean)
      .join(" | "),
    why: report.why_did_it_happen,
    how: report.how_did_it_happen,
  };

  const hasAiContent =
    Boolean(report.generated_summary) ||
    Boolean(report.officer_response) ||
    Boolean(report.supporting_actions) ||
    Boolean(report.conclusion_text);

  return {
    id: report.id,
    userId: report.user_id,
    incidentType: report.incident_type,
    stepper: report.stepper,
    reportTitle: report.report_title,
    severityLevel: report.severity_level,
    whoWasInvolved: report.who_was_involved,
    whatHappened: report.what_happened,
    whereItHappened: report.where_it_happened,
    whenDate: report.when_date,
    whenTime: report.when_time,
    additionalTimeContext: report.additional_time_context,
    whyDidItHappen: report.why_did_it_happen,
    howDidItHappen: report.how_did_it_happen,
    status: report.status,
    aiGenerated: hasAiContent,
    generatedReport: hasAiContent
      ? {
          ...baseGeneratedReport,
          summaryai: report.generated_summary,
          officerResponseai: report.officer_response,
          supportingactionsai: report.supporting_actions,
          conclusion: report.conclusion_text,
        }
      : baseGeneratedReport,
    createdAt: report.created_at,
    updatedAt: report.updated_at,
  };
};

module.exports = {
  mapIncidentReport,
};
