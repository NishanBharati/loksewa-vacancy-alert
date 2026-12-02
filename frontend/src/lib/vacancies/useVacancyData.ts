"use client";

import { useEffect, useState, useCallback } from "react";
import { getFirebaseClient } from "@/lib/firebase/client";
import {
  fetchApprovedNotices,
  fetchPublishedVacancies,
} from "@/lib/firebase/firestore";
import { SAMPLE_NOTICES, SAMPLE_VACANCIES } from "@/data/sampleData";
import type { NoticeRecord, VacancyRecord } from "@/types/vacancy";

export function useVacancyData() {
  const [vacancies, setVacancies] = useState<VacancyRecord[]>(SAMPLE_VACANCIES);
  const [notices, setNotices] = useState<NoticeRecord[]>(SAMPLE_NOTICES);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [usingSampleData, setUsingSampleData] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    const { db, configured } = getFirebaseClient();
    if (!configured || !db) {
      setVacancies(SAMPLE_VACANCIES);
      setNotices(SAMPLE_NOTICES);
      setUsingSampleData(true);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [liveVacancies, liveNotices] = await Promise.all([
        fetchPublishedVacancies(db),
        fetchApprovedNotices(db),
      ]);

      if (liveVacancies.length === 0) {
        setVacancies(SAMPLE_VACANCIES);
        setUsingSampleData(true);
      } else {
        setVacancies(liveVacancies);
        setUsingSampleData(false);
      }

      if (liveNotices.length === 0) {
        setNotices(SAMPLE_NOTICES);
      } else {
        setNotices(liveNotices);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to query Firestore vacancies."
      );
      setVacancies(SAMPLE_VACANCIES);
      setNotices(SAMPLE_NOTICES);
      setUsingSampleData(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return {
    vacancies,
    notices,
    loading,
    error,
    usingSampleData,
    reload: loadData,
  };
}
