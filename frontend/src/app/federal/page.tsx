import { Suspense } from "react";
import { VacancyListingView } from "@/components/vacancies/VacancyListingView";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

export default function FederalVacanciesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <LoadingSkeleton count={4} />
        </div>
      }
    >
      <VacancyListingView
        titleEn="Federal Government Vacancies"
        titleNp="संघीय सरकारी विज्ञापनहरू"
        subtitleEn="Recruitment advertisements published by the Federal Public Service Commission (psc.gov.np)."
        subtitleNp="संघीय लोक सेवा आयोग (psc.gov.np) द्वारा प्रकाशित विज्ञापनहरू।"
        lockGovernmentLevel="federal"
        hideProvinceFilter
        showMunicipalityFilter={false}
      />
    </Suspense>
  );
}
