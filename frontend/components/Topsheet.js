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
  const watermark = ts.watermark || {};
  const effectiveLogoUrl = watermark.logo_url || '/visioner-one-logo.svg';
  const tsCfg = {
    show_watermark: true,
    watermark_style: 'both',
    watermark_text: '',
    watermark_opacity: 0.065,
    show_logo: true,
    logo_position: 'top-left',
    footer_note: 'ACCOUNTS DEPARTMENT TO CHECK STATUTORY REQUIREMENT',
    ...(ts.topsheet_settings || {}),
  };
  const wmText = (tsCfg.watermark_text || watermark.company_name || '').trim();
  const wmShowLogo = tsCfg.show_watermark && (tsCfg.watermark_style === 'both' || tsCfg.watermark_style === 'logo') && effectiveLogoUrl;
  const wmShowText = tsCfg.show_watermark && (tsCfg.watermark_style === 'both' || tsCfg.watermark_style === 'text') && wmText;
  const wmOpacity = Math.min(0.35, Math.max(0.02, Number(tsCfg.watermark_opacity ?? 0.065)));
  const logoPos = tsCfg.logo_position || 'top-left';
  const showTopLogo = tsCfg.show_logo && effectiveLogoUrl && logoPos.startsWith('top-');
  const showBottomLogo = tsCfg.show_logo && effectiveLogoUrl && logoPos.startsWith('bottom-');
  const topJustify = logoPos === 'top-left' ? 'flex-start' : logoPos === 'top-right' ? 'flex-end' : 'center';
  const bottomJustify = logoPos === 'bottom-left' ? 'flex-start' : logoPos === 'bottom-right' ? 'flex-end' : 'center';
  const checkedBy = Array.isArray(ts.checked_by) && ts.checked_by.length > 0
    ? ts.checked_by.slice(-5)
    : [];

  return (
    <div className="topsheet-wrap print-area">
      <style>{`
        .topsheet-wrap { position: relative; background: #fff; color: #1c2430; border: 1px solid #e2e6ee; border-radius: 10px; padding: 22px 24px; overflow: hidden; }
        .ts-watermark { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; pointer-events: none; user-select: none; transform: rotate(-28deg); z-index: 0; }
        .ts-watermark img { max-width: 240px; max-height: 120px; object-fit: contain; filter: grayscale(100%); }
        .ts-watermark span { font-size: 38px; font-weight: 900; letter-spacing: .12em; text-transform: uppercase; color: #1c2430; text-align: center; line-height: 1.1; }
        .ts-content { position: relative; z-index: 1; overflow-x: auto; }
        .ts-logo-bar { display: flex; align-items: center; margin-bottom: 6px; }
        .ts-logo-bar.bottom { margin-top: 10px; margin-bottom: 0; }
        .ts-logo-bar img { max-height: 40px; max-width: 150px; object-fit: contain; }
        .ts-title-row { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 2px 0 12px; }
        .ts-title-row img { max-height: 36px; max-width: 120px; object-fit: contain; }
        .ts-title { text-align: center; font-size: 16px; font-weight: 800; color: #1c2430; margin: 0; letter-spacing: .02em; }
        .ts-tbl { width: 100%; border-collapse: collapse; font-size: 12px; color: #1c2430; background: transparent; }
        .ts-tbl td { border: 1px solid #cfd6e0; padding: 6px 8px; vertical-align: middle; color: #1c2430; }
        .ts-k { color: #333; background: rgba(251, 252, 253, 0.85); }
        .ts-nm { color: #1c2430; }
        .ts-head td { background: #8a8f98; color: #fff; font-weight: 800; letter-spacing: .03em; font-size: 11px; text-transform: uppercase; border-color: #7b8089; }
        .ts-lbl { color: #333; width: 22%; background: rgba(251, 252, 253, 0.85); }
        .ts-val { text-align: right; white-space: nowrap; color: #1c2430; font-variant-numeric: tabular-nums; }
        .ts-strong td { font-weight: 800; }
        .ts-total td { background: rgba(241, 243, 246, 0.88); color: #1c2430; font-weight: 800; }
        .ts-net td.ts-lbl { background: rgba(232, 237, 245, 0.9); color: #1c2430; }
        .ts-note td { font-size: 11px; font-weight: 700; letter-spacing: .02em; color: #1c2430; }
        .ts-checked { display: grid; border: 1px solid #cfd6e0; border-top: none; }
        .ts-checked-cell { padding: 8px 10px 10px; font-size: 11px; color: #1c2430; border-right: 1px solid #cfd6e0; display: flex; flex-direction: column; align-items: center; text-align: center; justify-content: space-between; min-height: 98px; gap: 4px; }
        .ts-checked-cell:last-child { border-right: none; }
        .ts-checked-lbl { font-size: 10px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #475569; }
        .ts-sig-box { height: 42px; display: flex; align-items: center; justify-content: center; width: 100%; }
        .ts-sig-box img { max-height: 40px; max-width: 120px; object-fit: contain; }
        .ts-sig-name { font-size: 11.5px; font-weight: 700; color: #1c2430; line-height: 1.2; }
        .ts-sig-meta { font-size: 9.5px; color: #64748b; line-height: 1.2; }
        .ts-sig-status { font-size: 9px; font-weight: 700; text-transform: uppercase; padding: 1px 6px; border-radius: 99px; }
        .ts-sig-status.approved { background: #dcfce7; color: #166534; }
        .ts-sig-status.pending { background: #fef3c7; color: #92400e; }
        .ts-sig-status.skipped { background: #e2e8f0; color: #475569; }
        .ts-sig-status.rejected { background: #fee2e2; color: #991b1b; }
        @media print {
          @page { size: A4 portrait; margin: 6mm; }
          .topsheet-wrap {
            border: none;
            padding: 0;
            border-radius: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            page-break-inside: avoid;
            break-inside: avoid;
            max-height: 282mm;
            overflow: hidden;
          }
          .ts-content { overflow: visible !important; }
          .ts-logo-bar { margin-bottom: 4px; }
          .ts-logo-bar.bottom { margin-top: 5px; }
          .ts-logo-bar img { max-height: 28px; }
          .ts-title-row { margin: 0 0 5px; gap: 8px; }
          .ts-title-row img { max-height: 26px; }
          .ts-title { font-size: 13.5px; }
          .ts-tbl { font-size: 9.5px; line-height: 1.18; }
          .ts-tbl td { padding: 2.5px 5px; border-color: #333 !important; }
          .ts-head td { font-size: 9px; padding: 2.5px 5px; }
          .ts-note td { font-size: 8.5px; }
          .ts-checked { border-color: #333 !important; page-break-inside: avoid; break-inside: avoid; }
          .ts-checked-cell { padding: 4px 6px; min-height: 62px; gap: 2px; border-color: #333 !important; }
          .ts-checked-lbl { font-size: 8px; }
          .ts-sig-box { height: 28px; }
          .ts-sig-box img { max-height: 26px; max-width: 96px; }
          .ts-sig-name { font-size: 9.5px; }
          .ts-sig-meta { font-size: 8px; }
          .ts-sig-status { font-size: 7.5px; padding: 0 5px; }
          .ts-watermark img { max-width: 200px; max-height: 95px; }
          .ts-watermark span { font-size: 32px; }
        }
      `}</style>
      {(wmShowLogo || wmShowText) && (
        <div className="ts-watermark" aria-hidden="true" style={{ opacity: wmOpacity }}>
          {wmShowLogo && <img src={effectiveLogoUrl} alt="" />}
          {wmShowText && <span>{wmText}</span>}
        </div>
      )}
      <div className="ts-content">
      <div className="ts-title-row" style={{ position: 'relative', minHeight: 38 }}>
        {showTopLogo && logoPos === 'top-left' && (
          <img src={effectiveLogoUrl} alt={watermark.company_name || 'Company logo'} style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', maxHeight: 34, maxWidth: 140, objectFit: 'contain' }} />
        )}
        {showTopLogo && logoPos === 'top-center' && <img src={effectiveLogoUrl} alt={watermark.company_name || 'Company logo'} />}
        <div className="ts-title">Top Sheet</div>
        {showTopLogo && logoPos === 'top-right' && (
          <img src={effectiveLogoUrl} alt={watermark.company_name || 'Company logo'} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', maxHeight: 34, maxWidth: 140, objectFit: 'contain' }} />
        )}
      </div>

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

      {/* ── CHECKED BY row (actual approvers; last 5 if more than 5 levels) ── */}
      {checkedBy.length > 0 && (
        <div className="ts-checked" style={{ gridTemplateColumns: `repeat(${checkedBy.length}, minmax(0, 1fr))` }}>
          {checkedBy.map((item, i) => {
            const isObj = item && typeof item === 'object';
            const status = isObj ? String(item.status || 'pending').toLowerCase() : 'pending';
            return (
              <div key={isObj ? `lv-${item.level}-${i}` : i} className="ts-checked-cell">
                <div className="ts-checked-lbl">{isObj ? `L${item.level} • CHECKED BY` : 'CHECKED BY'}</div>
                <div className="ts-sig-box">
                  {isObj && item.signature_url
                    ? <img src={item.signature_url} alt={`${item.name} signature`} />
                    : <span className={`ts-sig-status ${status}`}>{status}</span>}
                </div>
                <div>
                  <div className="ts-sig-name">{isObj ? item.name : (item || '—')}</div>
                  {isObj && (item.designation || item.role) && (
                    <div className="ts-sig-meta">{item.designation || item.role}</div>
                  )}
                  {isObj && item.acted_at && (
                    <div className="ts-sig-meta">{item.acted_at}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {showBottomLogo && (
        <div className="ts-logo-bar bottom" style={{ justifyContent: bottomJustify }}>
          <img src={effectiveLogoUrl} alt={watermark.company_name || 'Company logo'} />
        </div>
      )}
      </div>
    </div>
  );
}
