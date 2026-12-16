'use client';

import { useSyncExternalStore } from 'react';
import type { Report } from '@/lib/doctor/types';

// The visitor's own recent checks, kept in this browser only.

export interface RecentCheck {
  host: string;
  grade: Report['score']['grade'];
  score: number;
  at: string;
  link: string;
}

const KEY = 'aiconnect-doctor:recent';
const EVENT = 'aiconnect-doctor:recent-change';
const EMPTY: RecentCheck[] = [];
let cache: { raw: string | null; list: RecentCheck[] } = { raw: null, list: EMPTY };

function read(): RecentCheck[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.list;
  let list: RecentCheck[] = EMPTY;
  try {
    const parsed = JSON.parse(raw ?? '[]');
    if (Array.isArray(parsed)) {
      list = parsed.filter((r) => r && typeof r.host === 'string' && typeof r.link === 'string' && r.link.startsWith('/doctor/r#')).slice(0, 8);
    }
  } catch { /* start fresh */ }
  cache = { raw, list };
  return list;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener('storage', onChange); };
}

export function useRecentChecks(): RecentCheck[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function rememberCheck(entry: RecentCheck) {
  const list = [entry, ...read().filter((r) => r.host !== entry.host)].slice(0, 8);
  window.localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function forgetChecks() {
  window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}
