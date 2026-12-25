'use client';

import { inr } from '@/lib/format';

/**
 * Top Sheet — layout of the reference image (round 3, item 18):
 * header grid → WORK ORDER DETAILS → BILL DETAILS (3 columns) →
 * RECOVERY OF ADVANCE & RETENTION (TOTAL B) → DEBIT DETAILS (TOTAL C) →
 * NET CERTIFIED AMOUNT (A−B−C) → NET PAYABLE AMOUNT + words → note →
 * CHECKED BY row.
 */

const money = (v) => `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Head({ children, span = 7 }) {
  return (
    <tr className="ts-head">
      <td colSpan={span}>{children}</td>
    </tr>
  );
}

function Row({ label, cells, span = 7, strong = false }) {
  return (
    <tr className={strong ? 'ts-strong' : ''}>
      <td className="ts-lbl">{label}</td>
      {cells.map((c, i) => <td key={i} className="ts-val" colSpan={span === 7 ? 2 : 1}>{c}</td>)}
    </tr>
  );
}

export default function Topsheet({ ts }) {
  const h = ts.header || {};
  const wo = ts.work_order || {};
  const c = ts.columns || {};
  const d = ts.debit || {};
  const cell = (row, k) => money(row?.[k] ?? 0);
  const col3 = (row) => [cell(row, 'previous'), cell(row, 'current'), cell(row, 'cumulative')];

  const pairs = [
    ['TRADE (FIRM) NAME:', h.trade_firm_name, 'NAME OF PROJECT:', h.name_of_project],
    ['GSTIN OF CLIENT:', h.gstin_of_client, 'CONTRACTOR FIRM NAME:', h.contractor_firm_name],
    ['TYPE OF PAYMENT:', h.type_of_payment, 'GSTIN OF CONTRACTOR:', h.gstin_of_contractor],
    ['SUB PROJECT:', h.sub_project, 'PAN OF CONTRACTOR:', h.pan_of_contractor],
    ['WORK CATEGORY:', h.work_category, "CONTRACTOR'S NUMBER:", h.contractors_number],
    ['RA BILL NO:', h.ra_bill_no, "CONTRACTOR'S DATE:", h.contractors_date],
    ['BILL CERTIFICATION DATE:', h.bill_certification_date, null, null],
  ];

  const net = ts.net_certified || ts.net || {};

  return (
    <div className="topsheet-wrap print-area">
      <style>{`
        .topsheet-wrap { background: #fff; color: #1c2430; border: 1px solid #e2e6ee; border-radius: 10px; padding: 22px 24px; overflow-x: auto; }
        .ts-title { text-align: center; font-size: 16px; font-weight: 800; color: #1c2430; margin: 4px 0 14px; letter-spacing: .02em; }
        .ts-tbl { width: 100%; border-collapse: collapse; font-size: 12px; color: #1c2430; }
        .ts-tbl td { border: 1px solid #cfd6e0; padding: 6px 8px; vertical-align: middle; color: #1c2430; }
        .ts-k { color: #333; background: #fbfcfd; }
        .ts-nm { color: #1c2430; }
        .ts-head td { background: #8a8f98; color: #fff; font-weight: 800; letter-spacing: .03em; font-size: 11px; text-transform: uppercase; border-color: #7b8089; }
        .ts-lbl { color: #333; width: 22%; background: #fbfcfd; }
        .ts-val { text-align: right; white-space: nowrap; color: #1c2430; font-variant-numeric: tabular-nums; }
        .ts-strong td { font-weight: 800; }
        .ts-total td { background: #f1f3f6; color: #1c2430; font-weight: 800; }
        .ts-net td.ts-lbl { background: #e8edf5; color: #1c2430; }
        .ts-note td { font-size: 11px; font-weight: 700; letter-spacing: .02em; color: #1c2430; }
        .ts-checked { display: grid; grid-template-columns: repeat(5, 1fr); border: 1px solid #cfd6e0; border-top: none; }
        .ts-checked div { padding: 8px 8px 26px; font-size: 11px; font-weight: 700; color: #1c2430; border-right: 1px solid #cfd6e0; }
        .ts-checked div:last-child { border-right: none; }
        .ts-checked div span { display: block; font-weight: 400; color: #667; margin-top: 8px; }
        @media print {
          .topsheet-wrap { border: none; padding: 0; border-radius: 0; }
          .ts-tbl td, .ts-checked, .ts-checked div { border-color: #333 !important; }
        }
      `}</style>
      <div className="ts-title">Top Sheet</div>

      <table className="ts-tbl">
        <tbody>
          {/* ── Header grid ── */}
          {pairs.map(([k1, v1, k2, v2], i) => (
            <tr key={i}>
              <td className="ts-k" style={{ width: '22%' }}>{k1}</td>
              <td className="ts-nm" style={{ width: '26%' }}>{v1 ?? '—'}</td>
              <td className="ts-k" style={{ width: '22%' }}>{k2 ?? ''}</td>
              <td className="ts-nm">{v2 ?? (k2 === null ? '' : '—')}</td>
            </tr>
          ))}

          {/* ── WORK ORDER DETAILS ── */}
          <Head>Work Order Details:</Head>
          <tr>
            <td className="ts-k">W.O / L.O / ORDER NO:</td>
            <td className="ts-nm" colSpan={1}>{wo.w_o_loi_order_no ?? '—'}</td>
            <td className="ts-k">WO BASE VALUE:</td>
            <td className="ts-val">{money(wo.wo_base_value)}</td>
          </tr>
          <tr>
            <td className="ts-k">STAGE DESCRIPTION:</td>
            <td className="ts-nm">{wo.stage_description ?? '—'}</td>
            <td className="ts-k">ADDITION OF TAXES:</td>
            <td className="ts-val">{money(wo.addition_of_taxes)}</td>
          </tr>
          <tr>
            <td className="ts-k">BILL DESCRIPTION:</td>
            <td className="ts-nm">{wo.bill_description ?? '—'}</td>
            <td className="ts-k">WO GROSS VALUE:</td>
            <td className="ts-val">{money(wo.wo_gross_value)}</td>
          </tr>

          {/* ── BILL DETAILS — 3 columns ── */}
          <Head>Bill Details:</Head>
          <tr className="ts-sub">
            <td className="ts-lbl">CERTIFIED BILL:</td>
            <td className="ts-k" style={{ textAlign: 'center' }}>UPTO PREVIOUS BILL :</td>
            <td className="ts-k" style={{ textAlign: 'center' }}>CURRENT BILL :</td>
            <td className="ts-k" style={{ textAlign: 'center' }}>CUMULATIVE BILL :</td>
          </tr>
          <Row label="&nbsp;" cells={col3(c.certified_bill)} span={3} />
          <Row label="CGST :" cells={col3(c.cgst)} span={3} />
          <Row label="SGST :" cells={col3(c.sgst)} span={3} />
          <Row label="RELEASE OF HOLD :" cells={col3(c.release_of_hold)} span={3} />
          <Row label="GROSS CERTIFIED (A) :" cells={col3(c.gross_certified_a)} span={3} strong />

          {/* ── RECOVERY OF ADVANCE & RETENTION ── */}
          <Head>Recovery of Advance &amp; Retention:</Head>
          <Row label="ADVANCE RECOVERY :" cells={col3(c.advance_recovery)} span={3} />
          <Row label="RETENTION :" cells={col3(c.retention)} span={3} />
          <Row label="HOLD :" cells={col3(c.hold)} span={3} />
          <Row label="TOTAL (B) :" cells={col3(c.total_b)} span={3} strong />

          {/* ── DEBIT DETAILS ── */}
          <Head>Debit Details:</Head>
          <tr>
            <td className="ts-k" colSpan={4} style={{ fontWeight: 700 }}>DEBIT REASON: <span style={{ fontWeight: 400 }}>{d.reason || '—'}</span></td>
          </tr>
          <Row label="STEEL :" cells={col3(d.steel)} span={3} />
          <Row label="CEMENT :" cells={col3(d.cement)} span={3} />
          <Row label="ELECTRICITY :" cells={col3(d.electricity)} span={3} />
          <Row label="OTHER DEBITS :" cells={col3(d.other)} span={3} />
          <Row label="TOTAL DEBIT AMOUNT (C) :" cells={col3(d.total_c)} span={3} strong />

          {/* ── NET CERTIFIED AMOUNT (A − B − C) ── */}
          <tr className="ts-net ts-strong">
            <td className="ts-lbl">NET CERTIFIED AMOUNT (A - B - C) :</td>
            <td className="ts-val">{money(net.previous)}</td>
            <td className="ts-val">{money(net.current)}</td>
            <td className="ts-val">{money(net.cumulative)}</td>
          </tr>
          <tr className="ts-strong">
            <td className="ts-lbl">NET PAYABLE AMOUNT :</td>
            <td colSpan={3}>{money(ts.net_payable_amount ?? net.current)}</td>
          </tr>
          <tr>
            <td className="ts-k">AMOUNT IN WORDS :</td>
            <td colSpan={3} style={{ textTransform: 'uppercase', fontWeight: 600, letterSpacing: '.01em' }}>
              ({ts.amount_in_words || 'Zero'} Rupees Only)
            </td>
          </tr>
          <tr className="ts-note">
            <td colSpan={4}>NOTE : {ts.note || 'ACCOUNTS DEPARTMENT TO CHECK STATUTORY REQUIREMENT'}</td>
          </tr>
        </tbody>
      </table>

      {/* ── CHECKED BY row ── */}
      <div className="ts-checked">
        {(ts.checked_by || ['', '', '', '', '']).map((v, i) => (
          <div key={i}>CHECKED BY<span>{v || '..'}</span></div>
        ))}
      </div>
    </div>
  );
}
