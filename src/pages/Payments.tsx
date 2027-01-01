import React, { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { useStore } from '../data/store'
import type { Payment, PaymentKind, PaymentMethod } from '../types'
import { round2 } from '../lib/calc'
import { formatDate, formatMoney, makeId } from '../lib/format'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'

interface PaymentFormState {
  id?: string
  date: string
  partyId: string
  amount: string
  kind: PaymentKind
  method: PaymentMethod
  notes: string
}

const KIND_META: Record<PaymentKind, { label: string; cls: string }> = {
  payment: { label: 'دفعة من الحساب', cls: 'bg-emerald-100 text-emerald-800' },
  custody: { label: 'عُهدة', cls: 'bg-amber-100 text-amber-800' },
  discount: { label: 'خصم / تسوية', cls: 'bg-rose-100 text-rose-800' },
}

export function Payments() {
  const { data, upsertPayment, deletePayment } = useStore()

  const [partyFilter, setPartyFilter] = useState('')
  const [kindFilter, setKindFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<PaymentFormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null)

  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p])), [data.parties])
  const truckOwners = useMemo(
    () => data.parties.filter((p) => p.type === 'truck_owner'),
    [data.parties],
  )
  const customers = useMemo(
    () => data.parties.filter((p) => p.type === 'customer'),
    [data.parties],
  )
  const warehouses = useMemo(
    () => data.parties.filter((p) => p.type === 'warehouse'),
    [data.parties],
  )
  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )

  const filtered = useMemo(() => {
    return data.payments
      .filter((p) => {
        if (partyFilter && p.partyId !== partyFilter) return false
        if (kindFilter && p.kind !== kindFilter) return false
        if (from && p.date < from) return false
        if (to && p.date > to) return false
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  }, [data.payments, partyFilter, kindFilter, from, to])

  const totalPayments = useMemo(
    () => round2(filtered.filter((p) => p.kind === 'payment').reduce((s, p) => s + p.amount, 0)),
    [filtered],
  )
  const totalCustodies = useMemo(
    () => round2(filtered.filter((p) => p.kind === 'custody').reduce((s, p) => s + p.amount, 0)),
    [filtered],
  )
  const totalDiscounts = useMemo(
    () => round2(filtered.filter((p) => p.kind === 'discount').reduce((s, p) => s + p.amount, 0)),
    [filtered],
  )

  const openNew = () => {
    const today = new Date().toISOString().slice(0, 10)
    setForm({
      date: today,
      partyId: data.parties[0]?.id ?? '',
      amount: '',
      kind: 'payment',
      method: 'نقدي',
      notes: '',
    })
    setModalOpen(true)
  }

  const openEdit = (p: Payment) => {
    setForm({
      id: p.id,
      date: p.date,
      partyId: p.partyId,
      amount: String(p.amount),
      kind: p.kind,
      method: p.method,
      notes: p.notes ?? '',
    })
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    try {
      await upsertPayment({
        id: form.id ?? makeId(),
        date: form.date,
        partyId: form.partyId,
        amount: Number(form.amount) || 0,
        kind: form.kind,
        method: form.method,
        notes: form.notes.trim() || undefined,
      })
      setModalOpen(false)
      setForm(null)
    } catch {
      // store surfaces error banner
    } finally {
      setSaving(false)
    }
  }

  const hasFilters = Boolean(partyFilter || kindFilter || from || to)

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
            الدفعات والعُهد والخصومات
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            تسجيل دفعات الحساب والعُهد المالية وخصومات التسوية
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          إضافة دفعة / عُهدة / خصم
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">الجهة</label>
            <select
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              {truckOwners.length > 0 && (
                <optgroup label="أصحاب العجل">
                  {truckOwners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {customers.length > 0 && (
                <optgroup label="الشركات / العملاء">
                  {customers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {warehouses.length > 0 && (
                <optgroup label="أصحاب المخازن">
                  {warehouses.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {suppliers.length > 0 && (
                <optgroup label="الموردين والمحاجر">
                  {suppliers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">النوع</label>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              <option value="payment">دفعة من الحساب</option>
              <option value="custody">عُهدة</option>
              <option value="discount">خصم / تسوية</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">من تاريخ</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
        </div>
        {hasFilters && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setPartyFilter('')
                setKindFilter('')
                setFrom('')
                setTo('')
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
            >
              <X className="w-3.5 h-3.5" />
              مسح الفلاتر
            </button>
          </div>
        )}
      </div>

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-600">إجمالي الدفعات</span>
          <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
            {formatMoney(totalPayments)} ج.م
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-600">إجمالي العُهد</span>
          <span className="text-lg font-extrabold text-amber-800 tabular-nums">
            {formatMoney(totalCustodies)} ج.م
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-600">إجمالي الخصومات</span>
          <span className="text-lg font-extrabold text-rose-700 tabular-nums">
            {formatMoney(totalDiscounts)} ج.م
          </span>
        </div>
      </div>

      {/* Mobile Stacked Payment Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-400">
            لا توجد حركات مطابقة
          </div>
        ) : (
          filtered.map((p) => {
            const party = partyMap.get(p.partyId)
            const typeLabel =
              party?.type === 'truck_owner'
                ? 'صاحب عجل'
                : party?.type === 'warehouse'
                  ? 'صاحب مخزن'
                  : party?.type === 'customer'
                    ? 'عميل'
                    : 'مورد'
            const meta = KIND_META[p.kind]
            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 leading-snug">
                      {party?.name ?? '—'}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-900">
                        {typeLabel}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 bg-slate-50"
                      title="تعديل"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 bg-slate-50"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="text-xs text-slate-500 tabular-nums">
                    {formatDate(p.date)} • <strong className="text-slate-700">{p.method}</strong>
                  </div>
                  <div className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatMoney(p.amount)} <span className="text-xs font-semibold">ج.م</span>
                  </div>
                </div>

                {p.notes && (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                    {p.notes}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-brand-900 text-white text-xs sm:text-sm">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">التاريخ</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الجهة</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الصفة</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">النوع</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">طريقة الدفع</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">المبلغ</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">ملاحظات</th>
                <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    لا توجد حركات مطابقة
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const party = partyMap.get(p.partyId)
                  const typeLabel =
                    party?.type === 'truck_owner'
                      ? 'صاحب عجل'
                      : party?.type === 'warehouse'
                        ? 'صاحب مخزن'
                        : party?.type === 'customer'
                          ? 'عميل'
                          : 'مورد'
                  const meta = KIND_META[p.kind]
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                        {formatDate(p.date)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-900">
                        {party?.name ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-900">
                          {typeLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{p.method}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums font-extrabold text-slate-900">
                        {formatMoney(p.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{p.notes ?? '—'}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-blue-50"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen && form !== null}
        title={form?.id ? 'تعديل حركة مالية' : 'إضافة دفعة / عُهدة / خصم'}
        onClose={() => {
          setModalOpen(false)
          setForm(null)
        }}
        maxWidthClass="max-w-lg"
      >
        {form && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ *</label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">النوع *</label>
                <select
                  value={form.kind}
                  onChange={(e) => setForm({ ...form, kind: e.target.value as PaymentKind })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="payment">دفعة من الحساب</option>
                  <option value="custody">عُهدة</option>
                  <option value="discount">خصم / تسوية</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الجهة *</label>
              <select
                required
                value={form.partyId}
                onChange={(e) => setForm({ ...form, partyId: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="">اختر الجهة</option>
                {truckOwners.length > 0 && (
                  <optgroup label="أصحاب العجل">
                    {truckOwners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {customers.length > 0 && (
                  <optgroup label="الشركات / العملاء">
                    {customers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {warehouses.length > 0 && (
                  <optgroup label="أصحاب المخازن">
                    {warehouses.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {suppliers.length > 0 && (
                  <optgroup label="الموردين والمحاجر">
                    {suppliers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ (ج.م) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الدفع</label>
                <select
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="نقدي">نقدي</option>
                  <option value="تحويل">تحويل</option>
                  <option value="شيك">شيك</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="مثال: دفعة تحت الحساب، عهدة سولار..."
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
        title="حذف حركة مالية"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف مبلغ ${formatMoney(deleteTarget.amount)} ج.م بتاريخ ${formatDate(deleteTarget.date)}؟`
            : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTarget) deletePayment(deleteTarget.id).catch(() => {})
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
