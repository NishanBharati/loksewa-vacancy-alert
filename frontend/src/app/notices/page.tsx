import { NoticeListingView } from "@/components/vacancies/NoticeListingView";

export default function ExamNoticesPage() {
  return (
    <NoticeListingView
      titleEn="Examination Notices & Routines"
      titleNp="परीक्षा तालिका तथा परीक्षा केन्द्र सूचनाहरू"
      subtitleEn="Official written and practical exam schedules, hall allocations, and routines."
      subtitleNp="लिखित तथा प्रयोगात्मक परीक्षा तालिका, परीक्षा केन्द्र र सम्बन्धित सूचनाहरू।"
      allowedCategories={["exam_schedule", "exam_center", "routine"]}
    />
  );
}
