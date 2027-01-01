import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSpreadsheet, Pencil, Phone, Plus, Search, Trash2, Truck, X } from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import type { Party, PartyType } from '../types'
import { calcPartyBalance } from '../lib/calc'
import { formatMoney, formatNumber } from '../lib/format'
import { OwnerEditModal } from '../components/OwnerEditModal'
import { ConfirmDialog } from '../components/ConfirmDialog'

function normalizeSearchText(v: string): string {
  return v
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
}

const TAB_LABELS: Record<PartyType, { tab: string; single: string; sumLabel: string }> = {
  truck_owner: {
    tab: 'أصحاب العجل',
    single: 'صاحب عجل',
    sumLabel: 'إجمالي المتبقي لأصحاب العجل: ',
  },
  customer: {
    tab: 'الشركات / العملاء',
    single: 'عميل / شركة',
    sumLabel: 'إجمالي المستحق على العملاء: ',
  },
  warehouse: {
    tab: 'أصحاب المخازن',
    single: 'صاحب مخزن / مشونة',
    sumLabel: 'إجمالي المستحق على المخازن: ',
  },
  supplier: {
    tab: 'الموردين والمحاجر',
    single: 'مورد / محجر',
    sumLabel: 'إجمالي المستحق للموردين: ',
  },
}

export function Parties() {
  const { profile } = useAuth()
  const { data, deleteParty } = useStore()
  const canWrite = profile?.role !== 'viewer'
  const navigate = useNavigate()
  const [tab, setTab] = useState<PartyType>('truck_owner')
  const [searchQuery, setSearchQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingParty, setEditingParty] = useState<Party | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Party | null>(null)

  const trucksByOwner = useMemo(() => {
    const map = new Map<string, typeof data.trucks>()
    for (const tr of data.trucks) {
      if (!tr.supplierId) continue
      const existing = map.get(tr.supplierId)
      if (existing) existing.push(tr)
      else map.set(tr.supplierId, [tr])
    }
    return map
  }, [data.trucks])

  const list = useMemo(() => {
    const q = normalizeSearchText(searchQuery)
    const tokens = q ? q.split(' ').filter(Boolean) : []
    return data.parties
      .filter((p) => p.type === tab)
      .filter((p) => {
        if (tokens.length === 0) return true
        const ownerTrucks = trucksByOwner.get(p.id) ?? []
        const trucksText = ownerTrucks
          .map((t) => `${t.plate} ${t.trailerPlate ?? ''} ${t.driverName ?? ''}`)
          .join(' ')
        const haystack = normalizeSearchText(
          `${p.name} ${p.phone ?? ''} ${p.notes ?? ''} ${trucksText}`,
        )
        return tokens.every((tok) => haystack.includes(tok))
      })
      .map((p) => ({
        party: p,
        trucks: trucksByOwner.get(p.id) ?? [],
        balance: calcPartyBalance(p, data.trips, data.payments, data.truckStatements),
      }))
  }, [data.parties, data.trips, data.payments, data.truckStatements, trucksByOwner, tab, searchQuery])

  const totalTabBalance = useMemo(() => list.reduce((s, r) => s + r.balance, 0), [list])

  const openNew = () => {
    setEditingParty(null)
    setModalOpen(true)
  }

  const openEdit = (party: Party) => {
    setEditingParty(party)
    setModalOpen(true)
  }

  const countByType = (t: PartyType) => data.parties.filter((p) => p.type === t).length

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
            العملاء والموردين وأصحاب العجل
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            إدارة حسابات أصحاب الجرارات والشركات والمحاجر وأرصدتهم الحالية
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            إضافة {TAB_LABELS[tab].single}
          </button>
        )}
      </div>

      {/* 4 Tabs + Search + Summary */}
      <div className="flex flex-col gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
            {(['truck_owner', 'customer', 'warehouse', 'supplier'] as PartyType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  tab === t
                    ? 'bg-white text-brand-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {TAB_LABELS[t].tab} ({countByType(t)})
              </button>
            ))}
          </div>

          <div className="px-2 text-xs sm:text-sm shrink-0">
            <span className="text-slate-500">{TAB_LABELS[tab].sumLabel}</span>
            <span className="font-extrabold text-brand-900 tabular-nums">
              {formatMoney(totalTabBalance)} ج.م
            </span>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم، التليفون، رقم العربية، الملاحظات..."
            aria-label="بحث في الجهات"
            className="w-full border border-slate-300 rounded-xl pr-9 pl-8 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 absolute left-1.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {list.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
          {searchQuery.trim()
            ? 'لا توجد نتائج مطابقة للبحث في هذا التصنيف.'
            : 'لا توجد جهات مسجلة في هذا التصنيف حالياً.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {list.map(({ party, trucks, balance }) => (
            <div
              key={party.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-base text-slate-900 leading-snug">
                      {party.name}
                    </h3>
                    {party.notes && <p className="text-xs text-slate-500 mt-1">{party.notes}</p>}
                  </div>
                  {canWrite && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(party)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-brand-800 hover:bg-blue-50"
                        title="تعديل"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(party)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {party.phone && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span className="tabular-nums" dir="ltr">
                      {party.phone}
                    </span>
                  </div>
                )}

                {trucks.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {trucks.map((tr) => (
                      <span
                        key={tr.id}
                        className="inline-flex items-center gap-1 text-[11px] font-bold bg-blue-50 text-brand-900 border border-blue-200/80 px-2 py-0.5 rounded-lg tabular-nums"
                      >
                        <Truck className="w-3 h-3 text-blue-600 shrink-0" />
                        <span dir="ltr">
                          {tr.plate}
                          {tr.trailerPlate ? ` / ${tr.trailerPlate}` : ''}
                        </span>
                        <span className="text-slate-500 font-semibold">
                          ({formatNumber(tr.capacityM3)} م3)
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">رصيد افتتاحي</div>
                    <div className="font-bold text-slate-700 tabular-nums mt-0.5">
                      {formatMoney(party.openingBalance)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">الرصيد الحالي</div>
                    <div
                      className={`font-extrabold text-base tabular-nums mt-0.5 ${
                        tab === 'customer' || tab === 'warehouse' ? 'text-brand-900' : 'text-rose-700'
                      }`}
                    >
                      {formatMoney(balance)}
                    </div>
                  </div>
                </div>
              </div>

              {party.type === 'truck_owner' ? (
                <button
                  type="button"
                  onClick={() => navigate(`/truck-statements?partyId=${party.id}`)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-50 hover:bg-brand-900 text-brand-900 hover:text-white text-sm font-bold transition-colors"
                >
                  <Truck className="w-4 h-4" />
                  كشف أصحاب العجل
                </button>
              ) : party.type === 'warehouse' ? (
                <button
                  type="button"
                  onClick={() => navigate(`/warehouses?partyId=${party.id}`)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-700 text-teal-900 hover:text-white text-sm font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  كشف حساب المخزن
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate(`/statement?partyId=${party.id}`)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-50 hover:bg-brand-900 text-brand-900 hover:text-white text-sm font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  كشف حساب
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <OwnerEditModal
        open={modalOpen}
        party={editingParty}
        defaultType={tab}
        onClose={() => {
          setModalOpen(false)
          setEditingParty(null)
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف جهة"
        message={deleteTarget ? `هل أنت متأكد من حذف "${deleteTarget.name}"؟` : ''}
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTarget) deleteParty(deleteTarget.id).catch(() => {})
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
