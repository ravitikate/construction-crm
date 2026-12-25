'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import AppearanceSettings from '@/components/AppearanceSettings';
import SearchableSelect from '@/components/SearchableSelect';
import { apiGet, apiPut } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';

export default function DisplaySettingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canPagination = !!(user?.is_admin || hasPerm(user, 'display_settings', 'pagination') || hasPerm(user, 'display_settings', 'manage'));
  const canAnyAppearance = !!(
    user?.is_admin
    || hasPerm(user, 'display_settings', 'background')
    || hasPerm(user, 'display_settings', 'palette')
    || hasPerm(user, 'display_settings', 'typography')
    || hasPerm(user, 'display_settings', 'reset')
    || hasPerm(user, 'display_settings', 'manage')
  );
  const [pageSize, setPageSize] = useState('');
  const [options, setOptions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');

  const load = useCallback(async () => {
    try {
      const settings = await apiGet('/settings/display');
      setPageSize(String(settings.pagination_page_size));
      setOptions(settings.page_size_options || []);
    } catch (error) { toast(errMsg(error), 'err'); }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const updatePageSize = async (event) => {
    const nextPageSize = event.target.value;
    if (nextPageSize === pageSize) return;

    const previousPageSize = pageSize;
    setPageSize(nextPageSize);
    setSaving(true);
    setSaveStatus('Saving…');
    try {
      const settings = await apiPut('/settings/display', { pagination_page_size: Number(nextPageSize) });
      setPageSize(String(settings.pagination_page_size));
      setSaveStatus('Saved automatically.');
    } catch (error) {
      setPageSize(previousPageSize);
      setSaveStatus('');
      toast(errMsg(error), 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Display Settings</b></>}>
      <div className="page-head">
        <div>
          <h1>Display Settings</h1>
          <span className="sub">Choose the default number of rows shown on each paginated list.</span>
        </div>
      </div>
      {canPagination && (
        <div className="card card-pad" style={{ maxWidth: 620 }}>
          <div className="field">
            <label htmlFor="pagination-page-size">Default rows per page</label>
            <SearchableSelect
              id="pagination-page-size"
              className="input"
              value={pageSize}
              onChange={updatePageSize}
              disabled={saving || !pageSize}
              placeholder="Select rows per page"
            >
              {options.map((size) => <option key={size} value={size}>{size} rows</option>)}
            </SearchableSelect>
            {saveStatus && <div className="hint mt8" role="status" aria-live="polite">{saveStatus}</div>}
            <div className="hint mt8">
              Applies to project, member, client, vendor, work-order, budget, bill, purchase-order, approval, activity and notification lists.
            </div>
          </div>
        </div>
      )}
      {canAnyAppearance && (
        <div className="card card-pad display-appearance-card">
          <AppearanceSettings />
        </div>
      )}
      {!canPagination && !canAnyAppearance && (
        <div className="card card-pad empty">You do not have permission to edit any Display Settings sections.</div>
      )}
    </AppShell>
  );
}
