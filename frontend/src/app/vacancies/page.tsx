import { Suspense } from "react";
import { VacancyListingView } from "@/components/vacancies/VacancyListingView";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

export default function AllVacanciesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <LoadingSkeleton count={4} />
        </div>
      }
    >
      <VacancyListingView
        titleEn="All Vacancies"
        titleNp="सबै विज्ञापनहरू"
        subtitleEn="Search and filter Computer Operator & Assistant Computer Operator notices across Federal, Provincial, and Local bodies."
        subtitleNp="संघीय, प्रदेश र स्थानीय तहका कम्प्युटर अपरेटर तथा सहायक कम्प्युटर अपरेटर विज्ञापनहरू खोज्नुहोस्।"
        readQueryParams
      />
    </Suspense>
  );
}
