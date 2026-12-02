"use client";

import { useState } from "react";
import {
  X,
  ExternalLink,
  Check,
  XCircle,
  RefreshCw,
  Copy,
  Save,
  AlertTriangle,
  FileText,
  Tag,
} from "lucide-react";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import type {
  FirestoreNoticeDoc,
  NoticeClassificationType,
} from "@/types/firestore";
import type { GovernmentLevel, TargetPosition } from "@/types/vacancy";
import { useLanguage } from "@/context/LanguageContext";

const CLASSIFICATIONS: NoticeClassificationType[] = [
  "NEW_VACANCY",
  "EXAM_SCHEDULE",
  "EXAM_CENTRE",
  "RESULT",
  "RECOMMENDATION",
  "SYLLABUS",
  "OTHER_NOTICE",
  "UNCERTAIN",
];

interface DocumentReviewModalProps {
  notice: FirestoreNoticeDoc;
  busy: boolean;
  onClose: () => void;
  onApprove: (notice: FirestoreNoticeDoc, notes: string) => Promise<void>;
  onReject: (notice: FirestoreNoticeDoc, notes: string) => Promise<void>;
  onSaveEdits: (
    notice: FirestoreNoticeDoc,
    updates: Partial<FirestoreNoticeDoc>,
    notes: string
  ) => Promise<void>;
  onReclassify: (
    notice: FirestoreNoticeDoc,
    nextClassification: NoticeClassificationType,
    notes: string
  ) => Promise<void>;
  onMarkDuplicate: (
    notice: FirestoreNoticeDoc,
    duplicateOf: string,
    notes: string
  ) => Promise<void>;
  onRequestReprocess: (
    notice: FirestoreNoticeDoc,
    notes: string
  ) => Promise<void>;
}

export function DocumentReviewModal({
  notice,
  busy,
  onClose,
  onApprove,
  onReject,
  onSaveEdits,
  onReclassify,
  onMarkDuplicate,
  onRequestReprocess,
}: DocumentReviewModalProps) {
  const { t } = useLanguage();
  const fields = notice.extractedFields ?? {};

  const [title, setTitle] = useState(notice.title);
  const [positionType, setPositionType] = useState<TargetPosition>(
    fields.target_positions?.[0] === "assistant_computer_operator"
      ? "assistant_computer_operator"
      : "computer_operator"
  );
  const [govLevel, setGovLevel] = useState<GovernmentLevel>(
    fields.employing_government_level ?? notice.governmentLevel ?? "federal"
  );
  const [province, setProvince] = useState(
    fields.province ?? notice.province ?? ""
  );
  const [district, setDistrict] = useState(fields.district ?? "");
  const [municipality, setMunicipality] = useState(fields.municipality ?? "");
  const [organization, setOrganization] = useState(
    fields.recruiting_organization ?? notice.organization
  );
  const [adNumber, setAdNumber] = useState(
    fields.advertisement_number ?? notice.advertisementNumber ?? ""
  );
  const [service, setService] = useState(fields.service ?? "Miscellaneous");
  const [group, setGroup] = useState(fields.group ?? "Computer");
  const [totalSeats, setTotalSeats] = useState(
    String(fields.total_advertised_seats ?? 1)
  );
  const [pubBS, setPubBS] = useState(
    fields.publication_date?.bs ?? notice.publishedDateBS ?? ""
  );
  const [pubAD, setPubAD] = useState(
    fields.publication_date?.ad ?? notice.publishedDateAD ?? ""
  );
  const [deadlineBS, setDeadlineBS] = useState(
    fields.application_deadline?.bs ?? ""
  );
  const [deadlineAD, setDeadlineAD] = useState(
    fields.application_deadline?.ad ?? ""
  );
  const [doubleFeeBS, setDoubleFeeBS] = useState(
    fields.double_fee_deadline?.bs ?? ""
  );
  const [doubleFeeAD, setDoubleFeeAD] = useState(
    fields.double_fee_deadline?.ad ?? ""
  );
  const [qualifications, setQualifications] = useState(
    (fields.qualification_details ?? []).join("\n")
  );
  const [classification, setClassification] =
    useState<NoticeClassificationType>(notice.classification ?? "UNCERTAIN");
  const [duplicateTargetId, setDuplicateTargetId] = useState(
    notice.duplicateOf ?? ""
  );
  const [reviewNotes, setReviewNotes] = useState("");

  const buildUpdatedNoticePayload = (): Partial<FirestoreNoticeDoc> => ({
    title: title.trim(),
    organization: organization.trim(),
    governmentLevel: govLevel,
    employingGovernmentLevel: govLevel,
    province: province.trim() || null,
    advertisementNumber: adNumber.trim() || null,
    publishedDateBS: pubBS.trim() || null,
    publishedDateAD: pubAD.trim() || null,
    extractedFields: {
      ...fields,
      position_name_en:
        positionType === "assistant_computer_operator"
          ? "Assistant Computer Operator"
          : "Computer Operator",
      position_name_np:
        positionType === "assistant_computer_operator"
          ? "सहायक कम्प्युटर अपरेटर"
          : "कम्प्युटर अपरेटर",
      target_positions: [positionType],
      employing_government_level: govLevel,
      province: province.trim() || null,
      district: district.trim() || null,
      municipality: municipality.trim() || null,
      recruiting_organization: organization.trim(),
      advertisement_number: adNumber.trim() || null,
      service: service.trim() || null,
      group: group.trim() || null,
      total_advertised_seats: Math.max(1, Number(totalSeats) || 1),
      publication_date: {
        ...fields.publication_date,
        bs: pubBS.trim() || null,
        ad: pubAD.trim() || null,
        is_ambiguous: false,
      },
      application_deadline: {
        ...fields.application_deadline,
        bs: deadlineBS.trim() || null,
        ad: deadlineAD.trim() || null,
        is_ambiguous: false,
      },
      double_fee_deadline: {
        ...fields.double_fee_deadline,
        bs: doubleFeeBS.trim() || null,
        ad: doubleFeeAD.trim() || null,
        is_ambiguous: false,
      },
      qualification_details: qualifications
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    },
    missingFields: [],
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Document Review Workspace", "कागजात समीक्षा कार्यक्षेत्र")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0f294a] px-5 py-4 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
              <span className="rounded bg-white/15 px-2 py-0.5 font-mono">
                {notice.processingStatus}
              </span>
              <span className="rounded bg-white/15 px-2 py-0.5 font-semibold">
                {notice.classification ?? "UNCERTAIN"}
              </span>
              {notice.confidenceScore !== undefined && (
                <span>
                  {t("Confidence:", "विश्वसनीयता:")}{" "}
                  {Math.round(notice.confidenceScore * 100)}% (
                  {notice.confidenceLevel ?? "low"})
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-bold">{notice.title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close review modal", "बन्द गर्नुहोस्")}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left column: PDF Preview + Extracted Text + Diagnostics */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <a
                href={notice.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#0f294a] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t("Official Source URL", "आधिकारिक स्रोत लिङ्क")}
              </a>
              <a
                href={notice.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
              >
                <FileText className="h-3.5 w-3.5" />
                {t("Open Original PDF", "मूल PDF खोल्नुहोस्")}
              </a>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <iframe
                title="Original Notice PDF"
                src={notice.pdfUrl}
                className="h-72 w-full bg-white"
              />
            </div>

            {/* Warnings, Keywords & Duplicate info */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
              {(notice.reviewReasons?.length || notice.missingFields?.length) ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {t("Extraction Warnings & Missing Fields", "चेतावनी र अपूरा विवरणहरू")}
                  </div>
                  {notice.missingFields && notice.missingFields.length > 0 && (
                    <p className="mt-1">
                      <strong>{t("Missing:", "नभेटिएका:")}</strong>{" "}
                      {notice.missingFields.join(", ")}
                    </p>
                  )}
                  {notice.reviewReasons && notice.reviewReasons.length > 0 && (
                    <ul className="mt-1 list-disc pl-4">
                      {notice.reviewReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              <div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Tag className="h-3.5 w-3.5" />
                  {t("Matched Keywords", "मिलेका मुख्य शब्दहरू")}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {notice.detectedKeywords.length > 0 ? (
                    notice.detectedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {kw}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">{t("None", "कुनै छैन")}</span>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2">
                <strong>{t("Duplicate Detection:", "दोहोरिएको जाँच:")}</strong>{" "}
                {notice.duplicateStatus ?? "NEW"}
                {notice.duplicateOf ? ` (ref: ${notice.duplicateOf})` : ""}
                {notice.sourceReferences && notice.sourceReferences.length > 1 && (
                  <div className="mt-1 text-slate-600">
                    {t("Also seen at:", "अन्य स्रोतहरू:")}{" "}
                    {notice.sourceReferences.map((r) => r.source_url).join(", ")}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1 font-semibold text-slate-800">
                  {t("Extracted Text", "निकालिएको पाठ")} (
                  {notice.extractionStatus ?? "unknown"})
                </div>
                <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
                  {notice.extractedText || t("No embedded text extracted.", "पाठ निकाल्न सकिएन।")}
                </pre>
              </div>
            </div>
          </div>

          {/* Right column: Editable Fields + Reclassify + Duplicate + Actions */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                {t("Edit Extracted Fields & Add Missing Information", "विवरण सम्पादन तथा थप्नुहोस्")}
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Notice Title", "सूचना शीर्षक")}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0f294a] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Target Position", "लक्षित पद")}
                  </label>
                  <select
                    value={positionType}
                    onChange={(e) =>
                      setPositionType(e.target.value as TargetPosition)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="computer_operator">Computer Operator</option>
                    <option value="assistant_computer_operator">
                      Assistant Computer Operator
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Employing Government Level", "सरकारी तह")}
                  </label>
                  <select
                    value={govLevel}
                    onChange={(e) =>
                      setGovLevel(e.target.value as GovernmentLevel)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="federal">Federal</option>
                    <option value="provincial">Provincial</option>
                    <option value="local">Local</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Province", "प्रदेश")}
                  </label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">{t("None / Federal", "कुनै होइन / संघीय")}</option>
                    {NEPAL_PROVINCES.map((p) => (
                      <option key={p.id} value={p.name_en}>
                        {p.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Advertisement Number", "विज्ञापन नं.")}
                  </label>
                  <input
                    type="text"
                    value={adNumber}
                    onChange={(e) => setAdNumber(e.target.value)}
                    placeholder="e.g. 16701/083-84"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Recruiting Organization", "नियुक्त गर्ने निकाय")}
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("District", "जिल्ला")}
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Municipality", "नगर/गाउँपालिका")}
                  </label>
                  <input
                    type="text"
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Service", "सेवा")}
                  </label>
                  <input
                    type="text"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Group", "समूह")} &amp; {t("Total Seats", "कुल पद")}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={group}
                      onChange={(e) => setGroup(e.target.value)}
                      className="w-2/3 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={totalSeats}
                      onChange={(e) => setTotalSeats(e.target.value)}
                      className="w-1/3 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Published BS / AD", "प्रकाशित मिति (बि.सं. / ई.सं.)")}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pubBS}
                      onChange={(e) => setPubBS(e.target.value)}
                      placeholder="2083-08-16"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={pubAD}
                      onChange={(e) => setPubAD(e.target.value)}
                      placeholder="2026-12-02"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Deadline BS / AD", "अन्तिम म्याद (बि.सं. / ई.सं.)")}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={deadlineBS}
                      onChange={(e) => setDeadlineBS(e.target.value)}
                      placeholder="2083-09-07"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={deadlineAD}
                      onChange={(e) => setDeadlineAD(e.target.value)}
                      placeholder="2026-12-23"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Double-Fee Deadline BS / AD (Optional)", "दोब्बर दस्तुर म्याद")}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={doubleFeeBS}
                      onChange={(e) => setDoubleFeeBS(e.target.value)}
                      placeholder="2083-09-14"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={doubleFeeAD}
                      onChange={(e) => setDoubleFeeAD(e.target.value)}
                      placeholder="2026-12-30"
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("Qualification Details", "शैक्षिक योग्यता विवरण")}
                  </label>
                  <textarea
                    rows={2}
                    value={qualifications}
                    onChange={(e) => setQualifications(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onSaveEdits(
                    notice,
                    buildUpdatedNoticePayload(),
                    reviewNotes
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {t("Save Extracted Edits", "सम्पादित विवरण सुरक्षित गर्नुहोस्")}
              </button>
            </div>

            {/* Reclassify & Duplicate Actions */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  {t("Reclassify Notice", "वर्गीकरण परिवर्तन")}
                </label>
                <div className="flex gap-2">
                  <select
                    value={classification}
                    onChange={(e) =>
                      setClassification(
                        e.target.value as NoticeClassificationType
                      )
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {CLASSIFICATIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onReclassify(notice, classification, reviewNotes)
                    }
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
                  >
                    {t("Apply", "लागू")}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  {t("Mark as Duplicate", "दोहोरिएको चिन्ह लगाउनुहोस्")}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={duplicateTargetId}
                    onChange={(e) => setDuplicateTargetId(e.target.value)}
                    placeholder="Original notice/vacancy ID"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy || !duplicateTargetId.trim()}
                    onClick={() =>
                      void onMarkDuplicate(
                        notice,
                        duplicateTargetId,
                        reviewNotes
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("Mark", "चिन्ह")}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {t("Admin Review Notes", "प्रशासनिक टिप्पणी")}
                </label>
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={t(
                    "Optional audit note recorded in admin_reviews",
                    "admin_reviews मा सुरक्षित हुने टिप्पणी"
                  )}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            {/* Final Moderation Decision Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onRequestReprocess(notice, reviewNotes)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t("Request Reprocessing", "पुनः प्रशोधन अनुरोध")}
              </button>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onReject(notice, reviewNotes)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                >
                  <XCircle className="h-4 w-4" />
                  {t("Reject Notice", "अस्वीकृत गर्नुहोस्")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onApprove(notice, reviewNotes)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {t("Approve & Publish Vacancy", "स्वीकृत गरी प्रकाशित गर्नुहोस्")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
