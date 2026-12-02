import { NoticeListingView } from "@/components/vacancies/NoticeListingView";

export default function ResultsPage() {
  return (
    <NoticeListingView
      titleEn="Examination Results & Recommendations"
      titleNp="परीक्षा नतिजा तथा सिफारिस सूचनाहरू"
      subtitleEn="Written exam results, interview call notices, and final merit recommendations."
      subtitleNp="लिखित परीक्षाको नतिजा, अन्तर्वार्ता सूचना र अन्तिम योग्यताक्रम सिफारिसहरू।"
      allowedCategories={["result", "recommendation"]}
    />
  );
}
