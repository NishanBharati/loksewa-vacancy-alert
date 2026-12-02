import { describe, expect, it } from "vitest";
import { SAMPLE_VACANCIES } from "../src/data/sampleData";
import {
  DEFAULT_VACANCY_FILTERS,
  filterVacancies,
  getDaysRemaining,
  paginateItems,
} from "../src/lib/vacancies/filters";

describe("vacancy filters & pagination", () => {
  it("filters by government level and target position", () => {
    const res = filterVacancies(SAMPLE_VACANCIES, {
      ...DEFAULT_VACANCY_FILTERS,
      governmentLevel: "provincial",
      position: "computer_operator",
      status: "all",
    });

    expect(res.length).toBeGreaterThan(0);
    expect(
      res.every(
        (v) =>
          v.government_level === "provincial" &&
          v.target_position === "computer_operator"
      )
    ).toBe(true);
  });

  it("filters by province and district", () => {
    const res = filterVacancies(SAMPLE_VACANCIES, {
      ...DEFAULT_VACANCY_FILTERS,
      province: "Bagmati Province",
      district: "Lalitpur",
      status: "verified",
    });

    expect(res).toHaveLength(1);
    expect(res[0].id).toBe("sample-local-lalitpur-aco-04");
  });

  it("computes remaining days accurately", () => {
    const ref = new Date("2026-12-02T10:00:00");
    expect(getDaysRemaining("2026-12-10", ref)).toBe(8);
    expect(getDaysRemaining("2026-12-02", ref)).toBe(0);
    expect(getDaysRemaining("2026-11-30", ref)).toBe(-2);
  });

  it("paginates slices cleanly", () => {
    const paged = paginateItems([1, 2, 3, 4, 5], 2, 2);
    expect(paged.items).toEqual([3, 4]);
    expect(paged.totalPages).toBe(3);
    expect(paged.currentPage).toBe(2);
  });
});
