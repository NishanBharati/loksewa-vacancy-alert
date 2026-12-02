import type { VacancyFilterState, VacancyRecord } from "@/types/vacancy";

export const DEFAULT_VACANCY_FILTERS: VacancyFilterState = {
  query: "",
  position: "all",
  governmentLevel: "all",
  province: "",
  district: "",
  municipality: "",
  organization: "",
  publishedFrom: "",
  deadlineBefore: "",
  status: "verified",
};

export function filterVacancies(
  vacancies: VacancyRecord[],
  filters: VacancyFilterState
): VacancyRecord[] {
  const normalizedQuery = filters.query.trim().toLowerCase();
  const normalizedOrg = filters.organization.trim().toLowerCase();
  const normalizedMunicipality = filters.municipality.trim().toLowerCase();

  return vacancies.filter((item) => {
    if (filters.status !== "all" && item.verification_status !== filters.status) {
      return false;
    }

    if (filters.position !== "all" && item.target_position !== filters.position) {
      return false;
    }

    if (
      filters.governmentLevel !== "all" &&
      item.government_level !== filters.governmentLevel
    ) {
      return false;
    }

    if (filters.province && item.province !== filters.province) {
      return false;
    }

    if (filters.district && item.district !== filters.district) {
      return false;
    }

    if (
      normalizedMunicipality &&
      !(item.municipality ?? "").toLowerCase().includes(normalizedMunicipality)
    ) {
      return false;
    }

    if (
      normalizedOrg &&
      !item.organization_en.toLowerCase().includes(normalizedOrg) &&
      !item.organization_np.toLowerCase().includes(normalizedOrg)
    ) {
      return false;
    }

    if (
      filters.publishedFrom &&
      item.published_date.ad < filters.publishedFrom
    ) {
      return false;
    }

    if (
      filters.deadlineBefore &&
      item.application_deadline.ad > filters.deadlineBefore
    ) {
      return false;
    }

    if (normalizedQuery) {
      const searchable = [
        item.title_en,
        item.title_np,
        item.advertisement_number,
        item.organization_en,
        item.organization_np,
        item.position,
        item.service_group,
        item.province ?? "",
        item.district ?? "",
        item.municipality ?? "",
      ]
        .join(" ")
        .toLowerCase();

      if (!searchable.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });
}

export function getDaysRemaining(
  deadlineAd: string,
  referenceDate: Date = new Date()
): number {
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const target = new Date(`${deadlineAd}T00:00:00`);
  const diffMs = target.getTime() - startOfToday.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  items: T[];
  totalPages: number;
  currentPage: number;
} {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    totalPages,
    currentPage,
  };
}
