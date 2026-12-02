"use client";

import { useState } from "react";
import {
  ExternalLink,
  Plus,
  Play,
  Edit3,
  Power,
  AlertCircle,
} from "lucide-react";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import {
  validateSourceForm,
  type SourceFormInput,
} from "@/lib/admin/adminActions";
import type { GovernmentLevel, SourceRecord } from "@/types/vacancy";
import { useLanguage } from "@/context/LanguageContext";

interface SourceManagementPanelProps {
  sources: SourceRecord[];
  busy: boolean;
  onSaveSource: (input: SourceFormInput) => Promise<void>;
  onToggleSource: (sourceId: string, enabled: boolean) => Promise<void>;
  onTriggerCheck: (sourceId: string) => Promise<void>;
}

const EMPTY_SOURCE_FORM: SourceFormInput = {
  sourceId: "",
  sourceName: "",
  sourceUrl: "",
  noticePageUrl: "",
  governmentLevel: "provincial",
  province: "",
  crawlerType: "custom_portal",
  monitoringInterval: 180,
  enabled: true,
};

export function SourceManagementPanel({
  sources,
  busy,
  onSaveSource,
  onToggleSource,
  onTriggerCheck,
}: SourceManagementPanelProps) {
  const { t } = useLanguage();
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<SourceFormInput>(EMPTY_SOURCE_FORM);
  const [errors, setErrors] = useState<string[]>([]);

  const startEdit = (src: SourceRecord) => {
    setErrors([]);
    setForm({
      sourceId: src.id,
      sourceName: src.name_en,
      sourceUrl: src.url,
      noticePageUrl: src.notice_page_url ?? src.url,
      governmentLevel: src.government_level,
      province: src.province ?? "",
      crawlerType: src.crawler_type ?? "custom_portal",
      monitoringInterval: src.monitoring_interval ?? 180,
      enabled: src.enabled ?? src.status !== "paused",
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateSourceForm(form);
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    setErrors([]);
    await onSaveSource(form);
    setForm(EMPTY_SOURCE_FORM);
    setFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {t("Official Portal Source Registry", "आधिकारिक स्रोत वेबसाइट व्यवस्थापन")}
          </h2>
          <p className="text-xs text-slate-600">
            {t(
              "Add or edit official PSC portals, toggle monitoring, inspect errors, and queue secure backend checks.",
              "स्रोत पोर्टल थप्नुहोस्, URL सम्पादन गर्नुहोस्, सक्रिय/निष्क्रिय पार्नुहोस् र जाँच अनुरोध पठाउनुहोस्।"
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_SOURCE_FORM);
            setErrors([]);
            setFormOpen((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f294a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173b68]"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("Add Official Source", "नयाँ स्रोत थप्नुहोस्")}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
        >
          {errors.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 sm:col-span-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errors.join(" ")}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Source ID *", "स्रोत ID *")}
            </label>
            <input
              type="text"
              required
              value={form.sourceId}
              onChange={(e) => setForm({ ...form, sourceId: e.target.value })}
              placeholder="e.g. kathmandu_metro"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Source Name *", "स्रोत नाम *")}
            </label>
            <input
              type="text"
              required
              value={form.sourceName}
              onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Base URL *", "मुख्य URL *")}
            </label>
            <input
              type="url"
              required
              value={form.sourceUrl}
              onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Notice Page URL *", "सूचना पृष्ठ URL *")}
            </label>
            <input
              type="url"
              required
              value={form.noticePageUrl}
              onChange={(e) =>
                setForm({ ...form, noticePageUrl: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Government Level", "सरकारी तह")}
            </label>
            <select
              value={form.governmentLevel}
              onChange={(e) =>
                setForm({
                  ...form,
                  governmentLevel: e.target.value as GovernmentLevel,
                })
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
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="">None / Federal</option>
              {NEPAL_PROVINCES.map((p) => (
                <option key={p.id} value={p.name_en}>
                  {p.name_en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Crawler Type", "क्रलर प्रकार")}
            </label>
            <input
              type="text"
              value={form.crawlerType}
              onChange={(e) =>
                setForm({ ...form, crawlerType: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Interval (minutes)", "अन्तराल (मिनेट)")}
            </label>
            <input
              type="number"
              min={15}
              value={form.monitoringInterval}
              onChange={(e) =>
                setForm({
                  ...form,
                  monitoringInterval: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center justify-between sm:col-span-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="h-4 w-4 accent-[#0f294a]"
              />
              {t("Enabled for scheduled monitoring", "नियमित निगरानी सक्रिय")}
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                {t("Cancel", "रद्द")}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#0f294a] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173b68]"
              >
                {t("Save Source", "स्रोत सुरक्षित गर्नुहोस्")}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">{t("Portal & Notice URL", "स्रोत पोर्टल")}</th>
                <th className="px-4 py-3">{t("Level", "तह")}</th>
                <th className="px-4 py-3">{t("Health & Last Error", "अवस्था र त्रुटि")}</th>
                <th className="px-4 py-3">{t("Last Successful", "पछिल्लो सफल जाँच")}</th>
                <th className="px-4 py-3 text-right">{t("Controls", "नियन्त्रण")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sources.map((src) => {
                const isEnabled = src.enabled ?? src.status !== "paused";
                return (
                  <tr key={src.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {src.name_en}
                      </div>
                      <a
                        href={src.notice_page_url ?? src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0f294a] hover:underline"
                      >
                        {src.notice_page_url ?? src.url}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700">
                      {src.government_level}
                      {src.province ? ` • ${src.province}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          src.status === "active"
                            ? "bg-emerald-50 text-emerald-800"
                            : src.status === "error"
                              ? "bg-rose-50 text-rose-800"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {src.status}
                      </span>
                      {src.last_error && (
                        <div
                          className="mt-1 max-w-xs truncate text-[11px] text-rose-700"
                          title={src.last_error}
                        >
                          {src.last_error}
                        </div>
                      )}
                      {src.check_requested_at && (
                        <div className="mt-0.5 text-[11px] text-indigo-700">
                          Check queued: {src.check_requested_at}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{src.last_successful_at ?? "—"}</div>
                      <div className="text-[11px] text-slate-400">
                        Checked: {src.last_checked_at}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEdit(src)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" />
                          {t("Edit", "सम्पादन")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onToggleSource(src.id, !isEnabled)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Power className="h-3 w-3" />
                          {isEnabled
                            ? t("Disable", "बन्द")
                            : t("Enable", "सक्रिय")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onTriggerCheck(src.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0f294a] px-2.5 py-1 font-semibold text-white hover:bg-[#173b68]"
                        >
                          <Play className="h-3 w-3" />
                          {t("Check Now", "जाँच")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
