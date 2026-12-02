import { Suspense } from "react";
import { VacancyListingView } from "@/components/vacancies/VacancyListingView";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

export default function LocalVacanciesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <LoadingSkeleton count={4} />
        </div>
      }
    >
      <VacancyListingView
        titleEn="Local-Level Vacancies"
        titleNp="स्थानीय तह विज्ञापनहरू"
        subtitleEn="Filter vacancies published by Municipalities (नगरपालिका) and Rural Municipalities (गाउँपालिका) by province and district."
        subtitleNp="नगरपालिका तथा गाउँपालिकाद्वारा प्रकाशित विज्ञापनहरू प्रदेश, जिल्ला र स्थानीय तह अनुसार छान्नुहोस्।"
        lockGovernmentLevel="local"
        showMunicipalityFilter
      />
    </Suspense>
  );
}
