'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import MasterList from '@/components/MasterList';
import { useOptions } from '@/lib/options';
import { IcChevron, IcMenu, IcX } from '@/components/Icons';

const GROUPS = [
  { label: 'General', lists: [
    { type: 'location', label: 'Locations', one: 'location', hint: 'Shown in the Location dropdown on projects, towers and clients' },
    { type: 'timezone', label: 'Time Zones', one: 'time zone', kind: 'meta', hint: 'Dates and times across the app (including timelines and logs) display in the active time zone. Stored key must be a valid IANA zone, e.g. Asia/Kolkata or UTC. Turning one ON automatically turns the others OFF.' },
    { type: 'building_type', label: 'Building Types', one: 'building type', hint: 'e.g. Residential, Commercial, Mixed-Use, Industrial — map default budget heads in Heads & WBS' },
    { type: 'construction_type', label: 'Construction Types', one: 'construction type', hint: 'e.g. Conventional, Mivan / Aluminium Formwork, Precast, Composite' },
    { type: 'unit', label: 'Units', one: 'unit', hint: 'Shown in Unit dropdowns on budgets and BOQ lines' },
    { type: 'gst_rate', label: 'GST %', one: 'GST rate', kind: 'percent', hint: 'Shown in the GST % dropdown on BOQ lines' },
    { type: 'retention_rate', label: 'Retention %', one: 'retention rate', kind: 'percent', hint: 'Shown in the Retention % dropdown on BOQ lines' },
    { type: 'tds_rate', label: 'TDS %', one: 'TDS rate', kind: 'percent', hint: 'Shown in the TDS % dropdown on WBS codes and budget lines' },
  ] },
  { label: 'Work order / PO', lists: [
    { type: 'billing_cycle', label: 'Billing Cycle', one: 'billing cycle', hint: 'Billing cycle choices on work orders and purchase orders' },
    { type: 'payment_cycle', label: 'Payment Cycle', one: 'payment cycle', hint: 'Payment duration choices on work orders and purchase orders' },
    { type: 'category', label: 'Category', one: 'category', kind: 'meta', hint: 'Vendor category on work orders. The name is shown, the key is stored (e.g. contractor / consultant)' },
    { type: 'category_type', label: 'Category Type', one: 'category type', kind: 'meta', hint: 'Work type: material, labour or material + labour' },
  ] },
  { label: 'Billing', lists: [
    { type: 'bill_status', label: 'Bill Approval Status', one: 'bill status', hint: 'Bill approval statuses shown on bills (e.g. Approved, Unapproved, Partially Paid, Paid)' },
    { type: 'debit_head', label: 'Debit Details', one: 'debit item', hint: 'Debit items available in the Debit Details popup on bills (Steel, Cement, Electricity, Safety, Quality, …)' },
    { href: '/settings/wbs', label: 'Budget Heads & WBS' },
  ] },
];

export default function SettingsMastersPage() {
  const options = useOptions();
  const [open, setOpen] = useState(GROUPS[0].lists[0]);
  const [navOpen, setNavOpen] = useState(false);

  const selectList = (list) => {
    setOpen(list);
    setNavOpen(false);
  };

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Masters</b></>}>
      <div className="page-head">
        <div>
          <h1>Dropdown Masters</h1>
          <span className="sub">The choices offered in dropdowns across the app. Each list can also be extended from the “＋” button inside the dropdown itself.</span>
        </div>
      </div>

      <div className="project-workspace">
        <button
          type="button"
          className="project-subnav-toggle"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(true)}
        >
          <span className="toggle-left">
            <IcMenu />
            <span>Masters Menu</span>
          </span>
          <span className="toggle-current">
            {open.label}{options[open.type] ? ` (${options[open.type].length})` : ''}
          </span>
        </button>

        {navOpen && <div className="project-subnav-backdrop" onClick={() => setNavOpen(false)} />}

        <aside className={`project-subnav${navOpen ? ' open' : ''}`} aria-label="Dropdown lists">
          <div className="project-subnav-mobile-head">
            <strong>Dropdown Masters</strong>
            <button type="button" className="close-btn" aria-label="Close menu" onClick={() => setNavOpen(false)}>
              <IcX />
            </button>
          </div>
          {GROUPS.map((group) => (
            <Fragment key={group.label}>
              <div className="project-subnav-group">{group.label}</div>
              {group.lists.map((list) => (list.href ? (
                <Link key={list.href} href={list.href} className="project-subnav-item" onClick={() => setNavOpen(false)}>
                  <span className="subnav-label">{list.label}</span>
                  <IcChevron />
                </Link>
              ) : (
                <button
                  key={list.type}
                  type="button"
                  className={`project-subnav-item${list === open ? ' on' : ''}`}
                  aria-current={list === open ? 'page' : undefined}
                  onClick={() => selectList(list)}
                >
                  <span className="subnav-label">{list.label}</span>
                  {options[list.type] && <span className="subnav-count" title="Shown in dropdowns">{options[list.type].length}</span>}
                </button>
              )))}
            </Fragment>
          ))}
        </aside>

        <div className="project-workspace-body">
          <MasterList key={open.type} {...open} />
        </div>
      </div>
    </AppShell>
  );
}
