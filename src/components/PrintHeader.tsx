import type { Company, Party } from '../types'
import { formatDate } from '../lib/format'
import { AlBadrLogo } from './AlBadrLogo'

interface PrintHeaderProps {
  company: Company
  party: Party
  from: string
  to: string
  layoutLabel: string
}

export function PrintHeader({ company, party, from, to, layoutLabel }: PrintHeaderProps) {
  const todayIso = new Date().toISOString().slice(0, 10)
  return (
    <div className="print-only mb-4 pb-3 border-b-2 border-black text-black">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5 text-right leading-snug">
          <AlBadrLogo variant="brand" className="w-12 h-9 shrink-0" />
          <div>
            <div className="text-base font-extrabold">{company.name}</div>
            <div className="text-xs font-semibold">{company.owner}</div>
            <div className="text-[11px] tabular-nums" dir="ltr">
              {company.phones}
            </div>
          </div>
        </div>

        <div className="text-center">
          <div className="inline-block border-2 border-black rounded-full px-5 py-1 text-sm font-extrabold">
            كشف حساب
          </div>
          <div className="text-[11px] font-semibold mt-1">{layoutLabel}</div>
        </div>

        <div className="text-left text-[11px] leading-snug">
          <div>
            <span className="font-bold">تحريراً في: </span>
            <span className="tabular-nums">{formatDate(todayIso)}</span>
          </div>
          <div>
            <span className="font-bold">الفترة من: </span>
            <span className="tabular-nums">{from ? formatDate(from) : '—'}</span>
          </div>
          <div>
            <span className="font-bold">إلى: </span>
            <span className="tabular-nums">{to ? formatDate(to) : '—'}</span>
          </div>
        </div>
      </div>

      <div className="mt-2 pt-2 border-t border-black flex items-center justify-between text-xs">
        <div>
          <span className="font-bold">
            {party.type === 'warehouse'
              ? 'اسم صاحب المخزن: '
              : party.type === 'customer'
                ? 'اسم العميل: '
                : 'اسم المورد / شركة النقل: '}
          </span>
          <span className="font-extrabold">{party.name}</span>
          {party.notes && <span className="mr-2">({party.notes})</span>}
        </div>
        {party.phone && (
          <div className="tabular-nums" dir="ltr">
            {party.phone}
          </div>
        )}
      </div>
    </div>
  )
}
