'use client';

import { useEffect } from 'react';

export default function SessionPersistence() {
  useEffect(() => {
    try {
      window.localStorage.removeItem('zzzstream:session-backup:v1');
    } catch {
      // Some browser profiles block localStorage.
    }
  }, []);
  return null;
}
