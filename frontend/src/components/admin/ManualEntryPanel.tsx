"use client";

import { useState } from "react";
import { PlusCircle, FileUp, AlertCircle, CheckCircle2 } from "lucide-react";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import {
  validateManualNoticeForm,
  validateManualVacancyForm,
  type ManualNoticeFormInput,
  type ManualVacancyFormInput,
} from "@/lib/admin/adminActions";
import type { GovernmentLevel, TargetPosition } from "@/types/vacancy";
import { useLanguage } from "@/context/LanguageContext";

interface ManualEntryPanelProps {
  busy: boolean;
  onCreateVacancy: (
    input: ManualVacancyFormInput,
    publishImmediately: boolean
  ) => Promise<void>;
  onCreateNotice: (input: ManualNoticeFormInput) => Promise<void>;
}

const INITIAL_VACANCY_FORM: ManualVacancyFormInput = {
  titleNepali: "",
  titleEnglish: "",
  positionType: "computer_operator",
  governmentLevel: "federal",
  province: "",
  district: "",
  municipality: "",
  organization: "",
  advertisementNumber: "",
  service: "Miscellaneous",
  group: "Computer",
  totalVacancies: 1,
  publishedDateBS: "",
  publishedDateAD: "",
  applicationDeadlineBS: "",
  applicationDeadlineAD: "",
  doubleFeeDeadlineBS: "",
  doubleFeeDeadlineAD: "",
  originalSourceUrl: "",
  pdfUrl: "",
  qualifications: "",
};

const INITIAL_NOTICE_FORM: ManualNoticeFormInput = {
  title: "",
  noticeType: "advertisement",
  governmentLevel: "federal",
  province: "",
  organization: "",
  advertisementNumber: "",
  publishedDateBS: "",
  publishedDateAD: "",
  sourceUrl: "",
  pdfUrl: "",
  extractedText: "",
};

export function ManualEntryPanel({
  busy,
  onCreateVacancy,
  onCreateNotice,
}: ManualEntryPanelProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"vacancy" | "notice">("vacancy");
  const [vacForm, setVacForm] =
    useState<ManualVacancyFormInput>(INITIAL_VACANCY_FORM);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [noticeForm, setNoticeForm] =
    useState<ManualNoticeFormInput>(INITIAL_NOTICE_FORM);
  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleVacancySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    const validationErrors = validateManualVacancyForm(vacForm);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    try {
      await onCreateVacancy(vacForm, publishImmediately);
      setVacForm(INITIAL_VACANCY_FORM);
      setSuccessMsg(
        publishImmediately
          ? t(
              "Manual vacancy validated and published.",
              "विज्ञापन सफलतापूर्वक प्रकाशित गरियो।"
            )
          : t(
              "Manual vacancy saved as PENDING_REVIEW.",
              "विज्ञापन PENDING_REVIEW मा सुरक्षित गरियो।"
            )
      );
    } catch (err) {
      setErrors([
        err instanceof Error ? err.message : "Failed to save manual vacancy.",
      ]);
    }
  };

  const handleNoticeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    const validationErrors = validateManualNoticeForm(noticeForm);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    try {
      await onCreateNotice(noticeForm);
      setNoticeForm(INITIAL_NOTICE_FORM);
      setSuccessMsg(
        t(
          "Official notice linked and queued in PENDING_REVIEW.",
          "आधिकारिक सूचना PENDING_REVIEW मा सुरक्षित गरियो।"
        )
      );
    } catch (err) {
      setErrors([
        err instanceof Error ? err.message : "Failed to save manual notice.",
      ]);
    }
  };

  const handleLocalTextFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".txt")) {
      const content = await file.text();
      setNoticeForm((prev) => ({
        ...prev,
        extractedText: content.slice(0, 15000),
      }));
    } else {
      setNoticeForm((prev) => ({
        ...prev,
        extractedText:
          prev.extractedText ||
          `Attached local reference filename: ${file.name} (${Math.round(
            file.size / 1024
          )} KB). Paste official PDF URL above for public linking.`,
      }));
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {t("Manual Vacancy & Notice Entry", "म्यानुअल विज्ञापन तथा सूचना प्रविष्टि")}
          </h2>
          <p className="text-xs text-slate-600">
            {t(
              "Add a verified vacancy directly or link an official notice into the review queue.",
              "सीधै विज्ञापन थप्नुहोस् वा आधिकारिक सूचना समीक्षा सूचीमा पठाउनुहोस्।"
            )}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("vacancy");
              setErrors([]);
              setSuccessMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              mode === "vacancy"
                ? "bg-[#0f294a] text-white"
                : "text-slate-700 hover:bg-white"
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            {t("Manual Vacancy", "विज्ञापन थप्नुहोस्")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("notice");
              setErrors([]);
              setSuccessMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              mode === "notice"
                ? "bg-[#0f294a] text-white"
                : "text-slate-700 hover:bg-white"
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            {t("Link / Upload Notice", "सूचना लिङ्क गर्नुहोस्")}
          </button>
        </div>
      </div>

      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {t("Please fix the following:", "कृपया निम्न त्रुटि सच्याउनुहोस्:")}
          </div>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {mode === "vacancy" ? (
        <form onSubmit={handleVacancySubmit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Title (English) *", "शीर्षक (अंग्रेजी) *")}
            </label>
            <input
              type="text"
              required
              value={vacForm.titleEnglish}
              onChange={(e) =>
                setVacForm({ ...vacForm, titleEnglish: e.target.value })
              }
              placeholder="Computer Operator (Level 5)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Title (Nepali)", "शीर्षक (नेपाली)")}
            </label>
            <input
              type="text"
              value={vacForm.titleNepali}
              onChange={(e) =>
                setVacForm({ ...vacForm, titleNepali: e.target.value })
              }
              placeholder="कम्प्युटर अपरेटर (पाँचौँ तह)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Position *", "पद *")}
            </label>
            <select
              value={vacForm.positionType}
              onChange={(e) =>
                setVacForm({
                  ...vacForm,
                  positionType: e.target.value as TargetPosition,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="computer_operator">Computer Operator</option>
              <option value="assistant_computer_operator">
                Assistant Computer Operator
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Government Level *", "सरकारी तह *")}
            </label>
            <select
              value={vacForm.governmentLevel}
              onChange={(e) =>
                setVacForm({
                  ...vacForm,
                  governmentLevel: e.target.value as GovernmentLevel,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
              value={vacForm.province}
              onChange={(e) =>
                setVacForm({ ...vacForm, province: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
              {t("Organization *", "निकाय *")}
            </label>
            <input
              type="text"
              required
              value={vacForm.organization}
              onChange={(e) =>
                setVacForm({ ...vacForm, organization: e.target.value })
              }
              placeholder="Public Service Commission"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Advertisement Number *", "विज्ञापन नं. *")}
            </label>
            <input
              type="text"
              required
              value={vacForm.advertisementNumber}
              onChange={(e) =>
                setVacForm({ ...vacForm, advertisementNumber: e.target.value })
              }
              placeholder="16701/083-84"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Vacancy Count *", "पद सङ्ख्या *")}
            </label>
            <input
              type="number"
              required
              min={1}
              value={vacForm.totalVacancies}
              onChange={(e) =>
                setVacForm({
                  ...vacForm,
                  totalVacancies: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Publication Date (BS & AD) *", "प्रकाशन मिति (बि.सं. र ई.सं.) *")}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={vacForm.publishedDateBS}
                onChange={(e) =>
                  setVacForm({ ...vacForm, publishedDateBS: e.target.value })
                }
                placeholder="2083-08-16"
                className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={vacForm.publishedDateAD}
                onChange={(e) =>
                  setVacForm({ ...vacForm, publishedDateAD: e.target.value })
                }
                placeholder="2026-12-02"
                className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Application Deadline (BS & AD) *", "अन्तिम म्याद (बि.सं. र ई.सं.) *")}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={vacForm.applicationDeadlineBS}
                onChange={(e) =>
                  setVacForm({
                    ...vacForm,
                    applicationDeadlineBS: e.target.value,
                  })
                }
                placeholder="2083-09-07"
                className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={vacForm.applicationDeadlineAD}
                onChange={(e) =>
                  setVacForm({
                    ...vacForm,
                    applicationDeadlineAD: e.target.value,
                  })
                }
                placeholder="2026-12-23"
                className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Official Source URL *", "आधिकारिक स्रोत URL *")}
            </label>
            <input
              type="url"
              required
              value={vacForm.originalSourceUrl}
              onChange={(e) =>
                setVacForm({ ...vacForm, originalSourceUrl: e.target.value })
              }
              placeholder="https://psc.gov.np/file/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Official PDF URL *", "आधिकारिक PDF लिङ्क *")}
            </label>
            <input
              type="url"
              required
              value={vacForm.pdfUrl}
              onChange={(e) =>
                setVacForm({ ...vacForm, pdfUrl: e.target.value })
              }
              placeholder="https://psc.gov.np/site_uploads/files/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Qualifications / Notes (Optional)", "योग्यता / विवरण")}
            </label>
            <textarea
              rows={2}
              value={vacForm.qualifications}
              onChange={(e) =>
                setVacForm({ ...vacForm, qualifications: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800 sm:col-span-2">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
              className="h-4 w-4 accent-[#0f294a]"
            />
            {t(
              "Approve & Publish immediately (uncheck to save as PENDING_REVIEW)",
              "तुरुन्त प्रमाणित गरी प्रकाशित गर्नुहोस्"
            )}
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0f294a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
            >
              {t("Save Manual Vacancy", "विज्ञापन सुरक्षित गर्नुहोस्")}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleNoticeSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Official Notice Title *", "सूचना शीर्षक *")}
            </label>
            <input
              type="text"
              required
              value={noticeForm.title}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, title: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Notice Type", "सूचना प्रकार")}
            </label>
            <select
              value={noticeForm.noticeType}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, noticeType: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="advertisement">Advertisement</option>
              <option value="exam_notice">Exam Notice</option>
              <option value="result">Result</option>
              <option value="recommendation">Recommendation</option>
              <option value="general_notice">General Notice</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Government Level", "सरकारी तह")}
            </label>
            <select
              value={noticeForm.governmentLevel}
              onChange={(e) =>
                setNoticeForm({
                  ...noticeForm,
                  governmentLevel: e.target.value as GovernmentLevel,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="federal">Federal</option>
              <option value="provincial">Provincial</option>
              <option value="local">Local</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Organization *", "निकाय *")}
            </label>
            <input
              type="text"
              required
              value={noticeForm.organization}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, organization: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Province (Optional)", "प्रदेश")}
            </label>
            <select
              value={noticeForm.province}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, province: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">None</option>
              {NEPAL_PROVINCES.map((p) => (
                <option key={p.id} value={p.name_en}>
                  {p.name_en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Official Source URL *", "स्रोत URL *")}
            </label>
            <input
              type="url"
              required
              value={noticeForm.sourceUrl}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, sourceUrl: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("PDF URL *", "PDF URL *")}
            </label>
            <input
              type="url"
              required
              value={noticeForm.pdfUrl}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, pdfUrl: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Optional Local Text/PDF Reference File", "स्थानीय फाइल वा पाठ संलग्न")}
            </label>
            <input
              type="file"
              accept=".txt,.pdf"
              onChange={(e) => void handleLocalTextFile(e)}
              className="block w-full text-xs text-slate-600"
            />
            <textarea
              rows={3}
              value={noticeForm.extractedText}
              onChange={(e) =>
                setNoticeForm({ ...noticeForm, extractedText: e.target.value })
              }
              placeholder={t(
                "Paste notice text or upload a .txt file for review",
                "सूचना पाठ यहाँ राख्नुहोस्"
              )}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0f294a] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
            >
              {t("Queue Official Notice", "सूचना समीक्षा सूचीमा थप्नुहोस्")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
