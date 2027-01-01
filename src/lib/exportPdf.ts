import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { Company, TruckStatementCustody, TruckStatementRow } from '../types'
import { calcTruckStatementRow, type TruckStatementSummary } from './calc'
import { saveBinaryFile } from './exportCsv'
import { formatDate, formatMoney, formatNumber } from './format'

export interface ExportTruckStatementPdfInput {
  company: Company
  statementNoLabel: string
  partyName: string
  issueDate: string
  periodFrom: string
  periodTo: string
  notes?: string
  rows: TruckStatementRow[]
  custodies: TruckStatementCustody[]
  summary: TruckStatementSummary
  showCrusher: boolean
  crusherNameById: Map<string, string>
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const ALBADR_LOGO_SVG = `
<svg width="64" height="48" viewBox="0 0 80 60" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
  <polygon points="48,5 40,14 48,14" fill="#1e3a8a" />
  <polygon points="48,5 62,15.5 48,14" fill="#2563eb" />
  <polygon points="38.5,16.5 32.5,23.5 48,21.8 48,16.5" fill="#1e3a8a" />
  <polygon points="48,16.5 48,21.8 66,23.8 63,18.2" fill="#2563eb" />
  <polygon points="30.5,25.8 25,31.5 48,29.5 48,24.2" fill="#1e3a8a" />
  <polygon points="48,24.2 48,29.5 70,31.8 67.5,26.2" fill="#2563eb" />
  <polygon points="23,33.8 18,39.2 48,37 48,31.8" fill="#1e3a8a" />
  <polygon points="48,31.8 48,37 73,39.4 71,34" fill="#2563eb" />
  <polygon points="16,41.4 11.2,46.6 48,44.6 48,39.4" fill="#1e3a8a" />
  <polygon points="48,39.4 48,44.6 75.5,47 73.8,41.6" fill="#2563eb" />
  <polygon points="9,49 4,54.8 48,52.8 48,47" fill="#1e3a8a" />
  <polygon points="48,47 48,52.8 77,55 75.8,49.4" fill="#2563eb" />
  <rect x="4" y="55.6" width="73" height="2" rx="1" fill="#1d4ed8" opacity="0.9" />
</svg>
`

async function waitForFonts(): Promise<void> {
  if (!document.fonts?.ready) return
  await Promise.race([
    document.fonts.ready.catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ])
}

function buildStatementHtml(input: ExportTruckStatementPdfInput): string {
  const {
    company,
    statementNoLabel,
    partyName,
    issueDate,
    periodFrom,
    periodTo,
    notes,
    rows,
    custodies,
    summary,
    showCrusher,
    crusherNameById,
  } = input

  const rowHtml = rows
    .map((r) => {
      const calc = calcTruckStatementRow(r)
      const crusherCell = showCrusher
        ? `<td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;color:#065f46;font-size:10.5px;">${esc(
            r.crusherPartyId ? crusherNameById.get(r.crusherPartyId) ?? '—' : '—',
          )}</td>`
        : ''
      return `
        <tr>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;font-weight:700;direction:ltr;">${esc(r.tractorPlate || '—')}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;font-weight:600;direction:ltr;">${esc(r.trailerPlate || '—')}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;font-weight:700;">${esc(r.tripsCount)}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;">${esc(formatNumber(r.cubic))}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;">${esc(formatNumber(r.discount))}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;background:#eff6ff;">${esc(formatNumber(calc.totalMeters))}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;">${esc(formatMoney(r.unitPrice))}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;color:#1e3a8a;background:#eff6ff;">${esc(formatMoney(calc.total))}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 5px 7px;text-align:center;vertical-align:middle;font-weight:700;">${esc(r.materialName || '—')}</td>
          <td style="border:1px solid #1e3a8a;padding:3px 5px 7px;text-align:center;vertical-align:middle;">${esc(r.location || '—')}</td>
          ${crusherCell}
        </tr>
      `
    })
    .join('')

  const emptyRowsHtml =
    rows.length === 0
      ? `<tr><td colspan="${showCrusher ? 11 : 10}" style="border:1px solid #1e3a8a;padding:16px;text-align:center;color:#64748b;">لا توجد بنود مسجلة في هذا الكشف</td></tr>`
      : ''

  const notesHtml =
    notes && notes.trim()
      ? `
        <div data-pdf-block="1" style="margin-top:10px;border:1px solid #93c5fd;background:#eff6ff;border-radius:8px;padding:7px 12px;font-size:11.5px;color:#1e3a8a;">
          <strong style="font-weight:800;">ملاحظات: </strong>${esc(notes.trim())}
        </div>
      `
      : ''

  const custodySectionHtml =
    custodies.length > 0
      ? `
        <div data-pdf-block="1" style="margin-top:14px;border:2px solid #1e3a8a;border-radius:10px;overflow:hidden;">
          <div style="background:#eff6ff;border-bottom:1.5px solid #1e3a8a;padding:6px 12px;font-size:12.5px;font-weight:800;color:#172554;">
            عُهدة جديدة وتاريخها <span style="font-size:10.5px;font-weight:700;color:#475569;">(تُرحَّل للحساب القادم)</span>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <thead>
              <tr style="background:#f8fafc;color:#172554;">
                <th style="border:1px solid #1e3a8a;padding:5px 8px;text-align:center;font-weight:700;width:28%;">عُهدة جديدة (ج.م)</th>
                <th style="border:1px solid #1e3a8a;padding:5px 8px;text-align:center;font-weight:700;width:24%;">التاريخ</th>
                <th style="border:1px solid #1e3a8a;padding:5px 10px;text-align:right;font-weight:700;">بيان / طريقة الصرف</th>
              </tr>
            </thead>
            <tbody>
              ${custodies
                .map(
                  (c) => `
                <tr>
                  <td style="border:1px solid #1e3a8a;padding:5px 8px;text-align:center;font-weight:700;color:#92400e;">${esc(formatMoney(c.amount))}</td>
                  <td style="border:1px solid #1e3a8a;padding:5px 8px;text-align:center;">${esc(formatDate(c.custodyDate))}</td>
                  <td style="border:1px solid #1e3a8a;padding:5px 10px;text-align:right;">${esc(c.notes || '—')}</td>
                </tr>
              `,
                )
                .join('')}
            </tbody>
            <tfoot>
              <tr style="background:#eff6ff;color:#172554;font-weight:800;">
                <td style="border:1px solid #1e3a8a;padding:6px 8px;text-align:center;">${esc(formatMoney(summary.custodyTotal))}</td>
                <td colspan="2" style="border:1px solid #1e3a8a;padding:6px 10px;text-align:right;">إجمالي العُهدة الجديدة (للحساب القادم)</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `
      : ''

  return `
    <div style="border:2px solid #1e3a8a;border-radius:12px;padding:18px 20px;background:#ffffff;color:#0f172a;font-family:'Cairo','Segoe UI',Tahoma,sans-serif;direction:rtl;">
      <style>
        .albadr-pdf-root, .albadr-pdf-root * {
          box-sizing: border-box !important;
          letter-spacing: 0 !important;
          font-variant-ligatures: normal !important;
        }
      </style>
      <div class="albadr-pdf-root">
        <!-- Header -->
        <div data-pdf-block="1" style="border-bottom:2px solid #1e3a8a;padding-bottom:12px;margin-bottom:14px;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div style="text-align:right;flex:1;">
            <div style="font-size:19px;font-weight:800;color:#1e3a8a;line-height:1.25;">${esc(company.name)}</div>
            <div style="font-size:12px;font-weight:700;color:#1e3a8a;margin-top:3px;">${esc(company.owner)}</div>
            <div style="font-size:10.5px;font-weight:700;color:#1e40af;margin-top:3px;direction:ltr;text-align:right;white-space:nowrap;">ت: ${esc(company.phones)}</div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;flex:0.75;padding-top:2px;">
            <div style="font-size:12.5px;font-weight:800;color:#be123c;margin-bottom:5px;direction:ltr;white-space:nowrap;">Nº ${esc(statementNoLabel)}</div>
            <div style="background:#1e40af;color:#ffffff;font-weight:800;font-size:14px;padding:3px 26px 7px;border-radius:999px;line-height:1.3;white-space:nowrap;">كشف حساب</div>
          </div>

          <div style="display:flex;align-items:flex-start;justify-content:flex-end;gap:10px;flex:1.4;">
            <div style="text-align:left;font-size:10.5px;font-weight:700;color:#172554;line-height:1.85;">
              <div style="white-space:nowrap;">تحريراً في: <span>${esc(formatDate(issueDate))}</span></div>
              <div style="white-space:nowrap;">الفترة من: <span>${esc(formatDate(periodFrom))}</span> إلى: <span>${esc(formatDate(periodTo))}</span></div>
              <div>اسم العميل: <span style="font-weight:800;border-bottom:1.5px solid #93c5fd;padding-bottom:1px;">${esc(partyName || '—')}</span></div>
            </div>
            ${ALBADR_LOGO_SVG}
          </div>
        </div>

        <!-- Trips Table -->
        <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:auto;">
          <thead>
            <tr>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">بابور<div style="font-size:8.5px;font-weight:600;color:#bfdbfe;">(السيارة)</div></th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">مقطورة<div style="font-size:8.5px;font-weight:600;color:#bfdbfe;">(السيارة)</div></th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">عدد<br/>النقلات</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;">التكعيب</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;">الخصم</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">إجمالي<br/>الأمتار</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;">السعر</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 4px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;">الإجمالي</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 5px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">نوع<br/>النقل</th>
              <th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 6px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;">الموقع</th>
              ${showCrusher ? '<th style="border:1px solid #1e3a8a;background:#1e3a8a;color:#ffffff;padding:4px 5px 7px;text-align:center;vertical-align:middle;font-weight:800;font-size:10.5px;line-height:1.3;">الكسّارة /<br/>المحجر</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${rowHtml}
            ${emptyRowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#dbeafe;color:#172554;font-weight:800;">
              <td colspan="2" style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">المجموع</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">${esc(summary.totalTrips)}</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">—</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">${esc(formatNumber(summary.totalDiscount))}</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">${esc(formatNumber(summary.totalMeters))}</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;">—</td>
              <td style="border:1px solid #1e3a8a;padding:4px 4px 8px;text-align:center;vertical-align:middle;color:#1e3a8a;">${esc(formatMoney(summary.dueTotal))}</td>
              <td colspan="${showCrusher ? 3 : 2}" style="border:1px solid #1e3a8a;padding:4px 4px 8px;"></td>
            </tr>
          </tfoot>
        </table>

        ${notesHtml}

        <!-- Settlement Summary -->
        <div data-pdf-block="1" style="margin-top:16px;border:2px solid #1e3a8a;border-radius:10px;overflow:hidden;">
          <div style="background:#1e3a8a;color:#ffffff;padding:6px 14px;font-size:12.5px;font-weight:800;">تصفية الحساب</div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <tbody>
              <tr style="border-bottom:1px solid #bfdbfe;">
                <td style="padding:6px 14px;font-weight:700;color:#1e293b;">إجمالي المستحق</td>
                <td style="padding:6px 14px;text-align:left;font-weight:800;">${esc(formatMoney(summary.dueTotal))}</td>
              </tr>
              <tr style="border-bottom:1px solid #bfdbfe;">
                <td style="padding:6px 14px;font-weight:700;color:#1e293b;">رصيد سابق</td>
                <td style="padding:6px 14px;text-align:left;font-weight:700;">${esc(formatMoney(summary.previousBalance))}</td>
              </tr>
              <tr style="border-bottom:1px solid #93c5fd;background:#eff6ff;">
                <td style="padding:6px 14px;font-weight:800;color:#172554;">المجموع</td>
                <td style="padding:6px 14px;text-align:left;font-weight:800;color:#172554;">${esc(formatMoney(summary.grandTotal))}</td>
              </tr>
              <tr style="border-bottom:1px solid #bfdbfe;">
                <td style="padding:6px 14px;font-weight:700;color:#1e293b;">عُهدة</td>
                <td style="padding:6px 14px;text-align:left;font-weight:700;color:#92400e;">${esc(formatMoney(summary.custodyDeduction))}</td>
              </tr>
              <tr style="border-bottom:1px solid #bfdbfe;">
                <td style="padding:6px 14px;font-weight:700;color:#1e293b;">دفعة من الحساب</td>
                <td style="padding:6px 14px;text-align:left;font-weight:700;color:#047857;">${esc(formatMoney(summary.paymentOnAccount))}</td>
              </tr>
              <tr style="background:#dbeafe;border-top:2px solid #1e3a8a;">
                <td style="padding:8px 14px;font-size:14px;font-weight:800;color:#172554;">المتبقي</td>
                <td style="padding:8px 14px;text-align:left;font-size:15px;font-weight:800;color:#172554;">${esc(formatMoney(summary.remaining))} ج.م</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${custodySectionHtml}

        <!-- Signatures -->
        <div data-pdf-block="1" style="margin-top:26px;padding-top:8px;display:flex;justify-content:space-between;gap:28px;text-align:center;font-size:11.5px;color:#0f172a;">
          <div style="flex:1;">
            <div style="font-weight:800;margin-bottom:30px;">الحسابات</div>
            <div style="border-top:1px solid #334155;"></div>
          </div>
          <div style="flex:1;">
            <div style="font-weight:800;margin-bottom:30px;">صاحب العجل / المستلم</div>
            <div style="border-top:1px solid #334155;"></div>
          </div>
          <div style="flex:1;">
            <div style="font-weight:800;margin-bottom:30px;">يعتمد / ${esc(company.name)}</div>
            <div style="border-top:1px solid #334155;"></div>
          </div>
        </div>
      </div>
    </div>
  `
}

export async function exportTruckStatementPdf(
  input: ExportTruckStatementPdfInput,
): Promise<string | null> {
  const scale = 2
  const widthPx = 794

  const container = document.createElement('div')
  container.dir = 'rtl'
  container.style.cssText = `
    position: fixed;
    left: -10000px;
    top: 0;
    width: ${widthPx}px;
    background: #ffffff;
    direction: rtl;
    font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif;
    color: #0f172a;
    padding: 16px 20px;
    box-sizing: border-box;
    letter-spacing: 0;
    z-index: -1;
  `
  container.innerHTML = buildStatementHtml(input)
  document.body.appendChild(container)

  try {
    await waitForFonts()

    const containerRect = container.getBoundingClientRect()
    const breakPoints = Array.from(container.querySelectorAll('tr, [data-pdf-block]'))
      .map((el) => Math.round((el.getBoundingClientRect().bottom - containerRect.top) * scale))
      .filter((y) => y > 0)
      .sort((a, b) => a - b)

    const canvas = await html2canvas(container, {
      scale,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: widthPx,
      windowWidth: widthPx,
      logging: false,
    })

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    })

    const marginMm = 10
    const usableW = 210 - marginMm * 2 // 190mm
    const usableH = 297 - marginMm * 2 // 277mm
    const pxPerMm = canvas.width / usableW
    const maxSlicePx = Math.floor(usableH * pxPerMm)

    if (canvas.height <= maxSlicePx) {
      const renderH = canvas.height / pxPerMm
      const imgData = canvas.toDataURL('image/png')
      pdf.addImage(imgData, 'PNG', marginMm, marginMm, usableW, renderH, undefined, 'FAST')
    } else {
      let currentY = 0
      let pageIndex = 0
      while (currentY < canvas.height) {
        const targetEnd = currentY + maxSlicePx
        let sliceEnd = canvas.height
        if (targetEnd < canvas.height) {
          const candidates = breakPoints.filter((bp) => bp > currentY + 120 && bp <= targetEnd)
          sliceEnd = candidates.length > 0 ? candidates[candidates.length - 1] : targetEnd
        }

        const sliceH = Math.max(1, sliceEnd - currentY)
        const sliceCanvas = document.createElement('canvas')
        sliceCanvas.width = canvas.width
        sliceCanvas.height = sliceH
        const ctx = sliceCanvas.getContext('2d')
        if (ctx) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height)
          ctx.drawImage(canvas, 0, currentY, canvas.width, sliceH, 0, 0, canvas.width, sliceH)
        }

        if (pageIndex > 0) pdf.addPage()
        const renderH = sliceH / pxPerMm
        pdf.addImage(
          sliceCanvas.toDataURL('image/png'),
          'PNG',
          marginMm,
          marginMm,
          usableW,
          renderH,
          undefined,
          'FAST',
        )

        currentY = sliceEnd
        pageIndex += 1
      }
    }

    const pdfBytes = new Uint8Array(pdf.output('arraybuffer'))
    const safeParty = input.partyName.trim()
    const filename = `كشف-حساب-${input.statementNoLabel}${safeParty ? `-${safeParty}` : ''}.pdf`

    return await saveBinaryFile({
      filename,
      bytes: pdfBytes,
      mimeType: 'application/pdf',
      filterName: 'PDF Document',
      extensions: ['pdf'],
      openAfterSave: true,
    })
  } finally {
    container.remove()
  }
}
