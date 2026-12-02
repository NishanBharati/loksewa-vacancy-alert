/**
 * Email preference matching and consent/verification checks.
 * Ensures Telegram and Email preferences stay completely independent,
 * and never triggers new_vacancy emails for exam schedules, centres, or results.
 */

export const ALL_NOTICE_ALERT_TYPES = [
  "new_vacancy",
  "exam_schedule",
  "exam_centre",
  "result",
  "recommendation",
  "deadline_reminder",
];

/**
 * Map a Firestore notice classification/type into canonical alert categories.
 * Returns null for non-alert administrative chatter (OTHER_NOTICE, UNCERTAIN).
 */
export function resolveNoticeAlertType(notice) {
  const raw = String(
    notice.classification || notice.noticeType || ""
  )
    .trim()
    .toUpperCase();

  if (raw === "NEW_VACANCY" || raw === "NEW VACANCY" || raw === "VACANCY") {
    return "new_vacancy";
  }
  if (raw === "EXAM_SCHEDULE" || raw === "EXAM SCHEDULE" || raw === "ROUTINE") {
    return "exam_schedule";
  }
  if (raw === "EXAM_CENTRE" || raw === "EXAM_CENTER" || raw === "EXAM CENTER") {
    return "exam_centre";
  }
  if (raw === "RESULT") {
    return "result";
  }
  if (raw === "RECOMMENDATION") {
    return "recommendation";
  }
  return null;
}

/**
 * Determine whether a subscriber is eligible to receive email notifications.
 * Enforces: active subscription, email opt-in, explicit consent, and verified email.
 */
export function isEmailSubscriberEligible(sub) {
  if (!sub || sub.isActive === false) return false;
  if (sub.emailEnabled !== true) return false;
  if (sub.emailConsent !== true) return false;
  if (sub.emailVerified !== true) return false;
  const email = String(sub.email || "").trim();
  return email.includes("@") && email.includes(".");
}

/**
 * Match a vacancy/notice payload against subscriber position, government level,
 * province, and selected notice type preferences.
 */
export function matchesEmailSubscription(item, sub, alertType) {
  if (!isEmailSubscriberEligible(sub)) return false;

  const allowedTypes =
    Array.isArray(sub.preferredNoticeTypes) &&
    sub.preferredNoticeTypes.length > 0
      ? sub.preferredNoticeTypes
      : ALL_NOTICE_ALERT_TYPES;
  if (!allowedTypes.includes(alertType)) {
    return false;
  }

  const preferredPositions = sub.preferredPositions || [];
  const itemPos = item.positionType || resolveTargetPositionFromNotice(item);
  if (preferredPositions.length > 0 && itemPos && !preferredPositions.includes(itemPos)) {
    return false;
  }
  if (
    preferredPositions.length > 0 &&
    !itemPos &&
    alertType === "new_vacancy"
  ) {
    return false;
  }

  const preferredLevels = sub.preferredGovernmentLevels || [];
  const itemLevel =
    item.governmentLevel || item.employingGovernmentLevel || null;
  if (
    preferredLevels.length > 0 &&
    itemLevel &&
    !preferredLevels.includes(itemLevel)
  ) {
    return false;
  }

  const preferredProvinces = sub.preferredProvinces || [];
  const itemProvince = item.province || null;
  if (
    preferredProvinces.length > 0 &&
    itemProvince &&
    !preferredProvinces.includes(itemProvince)
  ) {
    return false;
  }

  return true;
}

function resolveTargetPositionFromNotice(notice) {
  const fields = notice.extractedFields || {};
  const targets = fields.target_positions || notice.detectedTargetPositions || [];
  if (Array.isArray(targets) && targets.length > 0) {
    return targets[0];
  }
  const combined = `${notice.title || ""} ${notice.titleNepali || ""}`.toLowerCase();
  if (
    combined.includes("assistant computer operator") ||
    combined.includes("सहायक कम्प्युटर अपरेटर")
  ) {
    return "assistant_computer_operator";
  }
  if (
    combined.includes("computer operator") ||
    combined.includes("कम्प्युटर अपरेटर")
  ) {
    return "computer_operator";
  }
  return null;
}
