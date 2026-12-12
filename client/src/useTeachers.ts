import { useEffect, useState } from 'react';
import type { TeacherSummary } from '../../shared/types';
import { api } from './api';

let cache: TeacherSummary[] | null = null;

export function useTeachers() {
  const [teachers, setTeachers] = useState<TeacherSummary[] | null>(cache);
  useEffect(() => {
    if (cache) return;
    api<TeacherSummary[]>('/teachers').then((t) => {
      cache = t;
      setTeachers(t);
    });
  }, []);
  return teachers;
}
