import { Suspense } from "react";
import { VacancyListingView } from "@/components/vacancies/VacancyListingView";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

export default function ProvincialVacanciesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <LoadingSkeleton count={4} />
        </div>
      }
    >
      <VacancyListingView
        titleEn="Provincial Vacancies (All 7 Provinces)"
        titleNp="प्रदेश लोक सेवा विज्ञापनहरू (सबै ७ प्रदेश)"
        subtitleEn="Filter Computer Operator and Assistant Computer Operator openings across all seven Provincial PSCs."
        subtitleNp="सातै प्रदेश लोक सेवा आयोगका कम्प्युटर अपरेटर तथा सहायक कम्प्युटर अपरेटर विज्ञापनहरू।"
        lockGovernmentLevel="provincial"
        showProvinceQuickTabs
        showMunicipalityFilter={false}
      />
    </Suspense>
  );
}
