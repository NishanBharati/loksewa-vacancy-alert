"use client";

import { FlaskConical } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export function SampleDataBanner() {
  const { t } = useLanguage();

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs sm:text-sm text-indigo-950">
      <div className="flex items-start gap-2.5">
        <FlaskConical
          className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700"
          aria-hidden="true"
        />
        <div>
          <span className="font-semibold">
            {t("Sample UI Data Preview (Module 2):", "नमुना UI डेटा पूर्वावलोकन (मोड्युल २):")}
          </span>{" "}
          {t(
            "Items labeled SAMPLE are demonstration placeholders only — not real recruitment announcements. Live notices will load automatically from Firestore once the Python crawler pipeline runs.",
            "SAMPLE / नमुना चिन्ह भएका विवरणहरू केवल डिजाइन परीक्षणका लागि हुन् — वास्तविक विज्ञापन होइनन्। पाइथन क्रलर जडान भएपछि वास्तविक सूचनाहरू Firestore बाट लोड हुनेछन्।"
          )}
        </div>
      </div>
    </div>
  );
}
