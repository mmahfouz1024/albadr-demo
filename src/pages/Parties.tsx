import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSpreadsheet, Pencil, Phone, Plus, Trash2, Truck } from 'lucide-react'
import { useStore } from '../data/store'
import type { Party, PartyType } from '../types'
import { calcPartyBalance } from '../lib/calc'
import { formatMoney, makeId } from '../lib/format'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'

interface PartyFormState {
  id?: string
  name: string
  type: PartyType
  phone: string
  notes: string
  openingBalance: string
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
  const { data, upsertParty, deleteParty } = useStore()
  const navigate = useNavigate()
  const [tab, setTab] = useState<PartyType>('truck_owner')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<PartyFormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Party | null>(null)

  const list = useMemo(
    () =>
      data.parties
        .filter((p) => p.type === tab)
        .map((p) => ({
          party: p,
          balance: calcPartyBalance(p, data.trips, data.payments, data.truckStatements),
        })),
    [data.parties, data.trips, data.payments, data.truckStatements, tab],
  )

  const totalTabBalance = useMemo(() => list.reduce((s, r) => s + r.balance, 0), [list])

  const openNew = () => {
    setForm({
      name: '',
      type: tab,
      phone: '',
      notes: '',
      openingBalance: '0',
    })
    setModalOpen(true)
  }

  const openEdit = (party: Party) => {
    setForm({
      id: party.id,
      name: party.name,
      type: party.type,
      phone: party.phone ?? '',
      notes: party.notes ?? '',
      openingBalance: String(party.openingBalance),
    })
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      await upsertParty({
        id: form.id ?? makeId(),
        name: form.name.trim(),
        type: form.type,
        phone: form.phone.trim() || undefined,
        notes: form.notes.trim() || undefined,
        openingBalance: Number(form.openingBalance) || 0,
      })
      setModalOpen(false)
      setForm(null)
    } catch {
      // store surfaces error banner
    } finally {
      setSaving(false)
    }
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
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          إضافة {TAB_LABELS[tab].single}
        </button>
      </div>

      {/* 4 Tabs + Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-3">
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

        <div className="px-2 text-xs sm:text-sm">
          <span className="text-slate-500">{TAB_LABELS[tab].sumLabel}</span>
          <span className="font-extrabold text-brand-900 tabular-nums">
            {formatMoney(totalTabBalance)} ج.م
          </span>
        </div>
      </div>

      {/* Cards Grid */}
      {list.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm">
          لا توجد جهات مسجلة في هذا التصنيف حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {list.map(({ party, balance }) => (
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
                </div>

                {party.phone && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span className="tabular-nums" dir="ltr">
                      {party.phone}
                    </span>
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
      <Modal
        open={modalOpen && form !== null}
        title={
          form?.id
            ? `تعديل بيانات ${TAB_LABELS[form.type].single}`
            : `إضافة ${form ? TAB_LABELS[form.type].single : ''}`
        }
        onClose={() => {
          setModalOpen(false)
          setForm(null)
        }}
        maxWidthClass="max-w-lg"
      >
        {form && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as PartyType })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="truck_owner">صاحب عجل (جرار / مقطورة)</option>
                <option value="customer">عميل / شركة</option>
                <option value="warehouse">صاحب مخزن / مشونة</option>
                <option value="supplier">مورد / محجر</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رصيد افتتاحي (ج.م)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ملاحظات / المشروع
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false)
                  setForm(null)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800 disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        )}
      </Modal>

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
