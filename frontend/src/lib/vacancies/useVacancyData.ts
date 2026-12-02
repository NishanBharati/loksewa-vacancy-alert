"use client";

import { useEffect, useState, useCallback } from "react";
import { getFirebaseClient } from "@/lib/firebase/client";
import {
  fetchApprovedNotices,
  fetchPublishedVacancies,
} from "@/lib/firebase/firestore";
import { SAMPLE_NOTICES, SAMPLE_VACANCIES } from "@/data/sampleData";
import type { NoticeRecord, VacancyRecord } from "@/types/vacancy";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes to protect Firestore Spark 50K/day read quota
const SESSION_CACHE_KEY = "nlva_public_feed_cache_v1";

interface CachedFeed {
  fetchedAt: number;
  vacancies: VacancyRecord[];
  notices: NoticeRecord[];
  usingSampleData: boolean;
}

let memoryCache: CachedFeed | null = null;

function readValidCache(): CachedFeed | null {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return memoryCache;
  }
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedFeed;
        if (parsed && now - parsed.fetchedAt < CACHE_TTL_MS) {
          memoryCache = parsed;
          return parsed;
        }
      }
    } catch {
      // Ignore invalid sessionStorage cache
    }
  }
  return null;
}

function writeCache(entry: CachedFeed): void {
  memoryCache = entry;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(entry));
    } catch {
      // Ignore quota/storage errors
    }
  }
}

export function clearVacancyDataCache(): void {
  memoryCache = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(SESSION_CACHE_KEY);
    } catch {
      // Ignore
    }
  }
}

export function useVacancyData() {
  const [vacancies, setVacancies] = useState<VacancyRecord[]>(SAMPLE_VACANCIES);
  const [notices, setNotices] = useState<NoticeRecord[]>(SAMPLE_NOTICES);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [usingSampleData, setUsingSampleData] = useState<boolean>(true);

  const loadData = useCallback(async (forceRefresh = false) => {
    const { db, configured } = getFirebaseClient();
    if (!configured || !db) {
      setVacancies(SAMPLE_VACANCIES);
      setNotices(SAMPLE_NOTICES);
      setUsingSampleData(true);
      setLoading(false);
      setError(null);
      return;
    }

    if (!forceRefresh) {
      const cached = readValidCache();
      if (cached) {
        setVacancies(cached.vacancies);
        setNotices(cached.notices);
        setUsingSampleData(cached.usingSampleData);
        setLoading(false);
        setError(null);
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      const [liveVacancies, liveNotices] = await Promise.all([
        fetchPublishedVacancies(db),
        fetchApprovedNotices(db),
      ]);

      const nextVacancies =
        liveVacancies.length === 0 ? SAMPLE_VACANCIES : liveVacancies;
      const nextUsingSample = liveVacancies.length === 0;
      const nextNotices =
        liveNotices.length === 0 ? SAMPLE_NOTICES : liveNotices;

      setVacancies(nextVacancies);
      setUsingSampleData(nextUsingSample);
      setNotices(nextNotices);

      writeCache({
        fetchedAt: Date.now(),
        vacancies: nextVacancies,
        notices: nextNotices,
        usingSampleData: nextUsingSample,
      });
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
    void loadData(false);
  }, [loadData]);

  return {
    vacancies,
    notices,
    loading,
    error,
    usingSampleData,
    reload: () => loadData(true),
  };
}
