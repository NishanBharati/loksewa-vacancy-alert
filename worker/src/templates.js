/**
 * Responsive HTML and plain-text email templates for Nepal Loksewa Vacancy Alert.
 * Never invents missing fields; gracefully omits absent location or deadline fields.
 */

const PLATFORM_NAME = "Nepal Loksewa Vacancy Alert";
const PLATFORM_NAME_NP = "नेपाल लोकसेवा रिक्त पद सूचना";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanField(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function formatPositionLabel(positionType, fallbackText = "") {
  if (positionType === "computer_operator") {
    return "Computer Operator (कम्प्युटर अपरेटर)";
  }
  if (positionType === "assistant_computer_operator") {
    return "Assistant Computer Operator (सहायक कम्प्युटर अपरेटर)";
  }
  return cleanField(fallbackText);
}

function formatLevelLabel(level, province, district) {
  const parts = [];
  if (level) {
    parts.push(level.charAt(0).toUpperCase() + level.slice(1));
  }
  if (province) parts.push(province);
  if (district) parts.push(district);
  return parts.join(" • ");
}

function resolveAlertHeading(alertType, daysRemaining) {
  switch (alertType) {
    case "new_vacancy":
      return {
        badge: "NEW VERIFIED VACANCY",
        badgeBg: "#0f294a",
        headline: "New Loksewa Vacancy Alert",
      };
    case "deadline_reminder":
      return {
        badge:
          typeof daysRemaining === "number" && daysRemaining <= 0
            ? "LAST DAY TO APPLY"
            : `DEADLINE REMINDER (${daysRemaining ?? ""} DAYS LEFT)`,
        badgeBg: "#b45309",
        headline: "Application Deadline Reminder",
      };
    case "exam_schedule":
      return {
        badge: "EXAM SCHEDULE NOTICE",
        badgeBg: "#1d4ed8",
        headline: "Verified Examination Schedule Notice",
      };
    case "exam_centre":
      return {
        badge: "EXAM CENTRE NOTICE",
        badgeBg: "#4338ca",
        headline: "Verified Examination Centre Notice",
      };
    case "result":
      return {
        badge: "RESULT NOTICE",
        badgeBg: "#0f766e",
        headline: "Verified Examination Result Notice",
      };
    case "recommendation":
      return {
        badge: "RECOMMENDATION NOTICE",
        badgeBg: "#15803d",
        headline: "Verified Candidate Recommendation Notice",
      };
    default:
      return {
        badge: "VERIFIED NOTICE",
        badgeBg: "#334155",
        headline: "Verified Loksewa Official Notice",
      };
  }
}

export function renderAlertEmail({
  alertType,
  record,
  recordId,
  publicSiteUrl,
  daysRemaining = null,
}) {
  const base = cleanField(publicSiteUrl || "https://loksewa-vacancy-alert.web.app").replace(
    /\/+$/,
    ""
  );
  const heading = resolveAlertHeading(alertType, daysRemaining);

  const titleEn = cleanField(record.titleEnglish || record.title || "Official Notice");
  const titleNp = cleanField(record.titleNepali);
  const organization = cleanField(record.organization);
  const level = cleanField(
    record.governmentLevel || record.employingGovernmentLevel
  );
  const province = cleanField(record.province);
  const district = cleanField(record.district);
  const locationText = formatLevelLabel(level, province, district);
  const positionText = formatPositionLabel(
    cleanField(record.positionType),
    cleanField(record.positionName)
  );
  const adNo = cleanField(record.advertisementNumber);
  const pubBs = cleanField(record.publishedDateBS);
  const pubAd = cleanField(record.publishedDateAD);
  const pubDate = [pubBs ? `BS ${pubBs}` : "", pubAd ? `AD ${pubAd}` : ""]
    .filter(Boolean)
    .join(" / ");
  const dlBs = cleanField(record.applicationDeadlineBS);
  const dlAd = cleanField(record.applicationDeadlineAD);
  const deadline = [dlBs ? `BS ${dlBs}` : "", dlAd ? `AD ${dlAd}` : ""]
    .filter(Boolean)
    .join(" / ");

  const websiteUrl =
    alertType === "new_vacancy" || alertType === "deadline_reminder"
      ? `${base}/vacancies/detail?id=${encodeURIComponent(recordId)}`
      : `${base}/notices`;
  const pdfUrl = cleanField(record.pdfUrl || record.originalSourceUrl);
  const preferencesUrl = `${base}/preferences`;
  const unsubscribeUrl = `${base}/preferences?action=unsubscribe`;

  const detailRows = [
    ["Title (Nepali)", titleNp],
    ["Organization", organization],
    ["Government Level", locationText],
    ["Position", positionText],
    ["Advertisement No.", adNo],
    ["Verified Publication Date", pubDate],
    ["Application Deadline", deadline],
  ].filter(([, val]) => Boolean(val));

  const subjectPrefix =
    alertType === "deadline_reminder"
      ? `[Reminder${typeof daysRemaining === "number" ? `: ${daysRemaining}d left` : ""}]`
      : `[${heading.badge}]`;
  const subject = `${subjectPrefix} ${titleEn}${adNo ? ` (Ad ${adNo})` : ""} — ${PLATFORM_NAME}`;

  const textLines = [
    `${PLATFORM_NAME} (${PLATFORM_NAME_NP})`,
    `${heading.headline}`,
    "--------------------------------------------------",
    `Notice Title: ${titleEn}`,
    ...detailRows.map(([k, v]) => `${k}: ${v}`),
    "",
    `View on Website: ${websiteUrl}`,
    ...(pdfUrl ? [`Official PDF / Source: ${pdfUrl}`] : []),
    "",
    `Manage Preferences: ${preferencesUrl}`,
    `Unsubscribe from Email Alerts: ${unsubscribeUrl}`,
    "",
    "Note: This alert was sent only after administrator verification of an official PSC source.",
  ];
  const text = textLines.join("\n");

  const rowsHtml = detailRows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:38%;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Inter,'Noto Sans Devanagari',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #cbd5e1;">
          <tr>
            <td style="background-color:#0f294a;padding:18px 24px;color:#ffffff;">
              <div style="font-size:16px;font-weight:700;letter-spacing:-0.01em;">${PLATFORM_NAME}</div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">${PLATFORM_NAME_NP}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 24px 12px;">
              <span style="display:inline-block;background-color:${heading.badgeBg};color:#ffffff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;letter-spacing:0.04em;">${escapeHtml(heading.badge)}</span>
              <h1 style="margin:12px 0 6px;font-size:19px;line-height:1.35;color:#0f172a;">${escapeHtml(titleEn)}</h1>
              ${titleNp ? `<p style="margin:0 0 14px;font-size:14px;color:#334155;">${escapeHtml(titleNp)}</p>` : ""}
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e2e8f0;margin-top:8px;">
                ${rowsHtml}
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:20px;">
                <tr>
                  <td style="padding-right:10px;">
                    <a href="${escapeHtml(websiteUrl)}" style="display:inline-block;background-color:#0f294a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 16px;border-radius:8px;">View Verified Notice</a>
                  </td>
                  ${
                    pdfUrl
                      ? `<td>
                    <a href="${escapeHtml(pdfUrl)}" style="display:inline-block;background-color:#f8fafc;color:#0f294a;border:1px solid #cbd5e1;text-decoration:none;font-size:13px;font-weight:600;padding:10px 16px;border-radius:8px;">Official PDF</a>
                  </td>`
                      : ""
                  }
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px 20px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;line-height:1.5;">
              This alert was dispatched only after administrator verification. Never rely on unverified third-party posts.<br/>
              <a href="${escapeHtml(preferencesUrl)}" style="color:#0f294a;font-weight:600;">Notification Preferences</a>
              &nbsp;|&nbsp;
              <a href="${escapeHtml(unsubscribeUrl)}" style="color:#b91c1c;font-weight:600;">Unsubscribe from Emails</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export function buildTemplatePreview(alertType = "new_vacancy", publicSiteUrl) {
  const sampleMap = {
    new_vacancy: {
      titleEnglish: "Computer Operator — Open & Inclusive Vacancy",
      titleNepali: "कम्प्युटर अपरेटर पदको खुला प्रतियोगितात्मक विज्ञापन",
      organization: "Public Service Commission, Central Office",
      governmentLevel: "federal",
      province: "Bagmati",
      district: "Kathmandu",
      positionType: "computer_operator",
      advertisementNumber: "12051/082-83",
      publishedDateBS: "2083-02-01",
      publishedDateAD: "2026-05-15",
      applicationDeadlineBS: "2083-02-21",
      applicationDeadlineAD: "2026-06-04",
      pdfUrl: "https://psc.gov.np/uploads/sample.pdf",
    },
    deadline_reminder: {
      titleEnglish: "Assistant Computer Operator — Application Closing Soon",
      titleNepali: "सहायक कम्प्युटर अपरेटर विज्ञापन म्याद रिमाइन्डर",
      organization: "Province Public Service Commission, Gandaki",
      governmentLevel: "provincial",
      province: "Gandaki",
      district: "Kaski",
      positionType: "assistant_computer_operator",
      advertisementNumber: "45/082-83",
      publishedDateBS: "2083-01-20",
      publishedDateAD: "2026-05-03",
      applicationDeadlineBS: "2083-02-10",
      applicationDeadlineAD: "2026-05-24",
      pdfUrl: "https://ppsc.gandaki.gov.np/uploads/sample.pdf",
    },
    exam_schedule: {
      titleEnglish: "Written Examination Schedule — Computer Operator",
      titleNepali: "कम्प्युटर अपरेटर पदको लिखित परीक्षा कार्यक्रम",
      organization: "Public Service Commission, Koshi",
      governmentLevel: "provincial",
      province: "Koshi",
      positionType: "computer_operator",
      advertisementNumber: "18/082-83",
      publishedDateBS: "2083-02-04",
      publishedDateAD: "2026-05-18",
      pdfUrl: "https://psc.koshi.gov.np/uploads/schedule.pdf",
    },
    result: {
      titleEnglish: "Written Exam Result Published — Assistant Computer Operator",
      titleNepali: "सहायक कम्प्युटर अपरेटर लिखित परीक्षाको नतिजा प्रकाशन",
      organization: "Public Service Commission, Bagmati",
      governmentLevel: "provincial",
      province: "Bagmati",
      positionType: "assistant_computer_operator",
      advertisementNumber: "33/082-83",
      publishedDateBS: "2083-02-05",
      publishedDateAD: "2026-05-19",
      pdfUrl: "https://ppsc.bagamati.gov.np/uploads/result.pdf",
    },
  };

  return renderAlertEmail({
    alertType,
    record: sampleMap[alertType] || sampleMap.new_vacancy,
    recordId: "preview-sample",
    publicSiteUrl,
    daysRemaining: alertType === "deadline_reminder" ? 3 : null,
  });
}
