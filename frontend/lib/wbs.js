'use client';

import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';

/**
 * WBS codes set up for a tower in Settings → Heads & WBS, in tree order.
 * Forms offer them as suggestions; the list is empty when none are set up
 * or the settings module is off, and the fields stay plain inputs.
 */
export function useWbsCodes(subprojectId, refreshKey = 0) {
  const [codes, setCodes] = useState([]);

  useEffect(() => {
    let active = true;
    setCodes([]);
    if (subprojectId) {
      apiGet(`/settings/wbs?subproject_id=${subprojectId}`)
        .then((result) => { if (active) setCodes(result.codes); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [subprojectId, refreshKey]);

  return codes;
}
