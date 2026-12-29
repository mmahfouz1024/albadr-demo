import React, { useMemo, useState } from 'react'
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useStore } from '../data/store'
import type { Trip } from '../types'
import {
  calcTrip,
  getLastPurchasePrice,
  getLastSalePrice,
  getUniqueLocations,
  round2,
} from '../lib/calc'
import { exportCsv } from '../lib/exportCsv'
import { formatDate, formatMoney, formatNumber, makeId } from '../lib/format'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'

interface TripFormState {
  id?: string
  date: string
  customerId: string
  supplierId: string
  truckId: string
  materialId: string
  location: string
  voucherNo: string
  cubic: string
  discount: string
  salePrice: string
  purchasePrice: string
  notes: string
}

export function Trips() {
  const { data, upsertTrip, deleteTrip } = useStore()

  const customers = useMemo(
    () => data.parties.filter((p) => p.type === 'customer'),
    [data.parties],
  )
  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )
  const locations = useMemo(() => getUniqueLocations(data.trips), [data.trips])

  // Filters
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [truckId, setTruckId] = useState('')
  const [materialId, setMaterialId] = useState('')
  const [voucherQuery, setVoucherQuery] = useState('')

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<TripFormState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Trip | null>(null)

  const materialMap = useMemo(
    () => new Map(data.materials.map((m) => [m.id, m.name])),
    [data.materials],
  )
  const truckMap = useMemo(() => new Map(data.trucks.map((t) => [t.id, t])), [data.trucks])
  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p.name])), [data.parties])

  const filteredTrips = useMemo(() => {
    const q = voucherQuery.trim().toLowerCase()
    return data.trips
      .filter((t) => {
        if (from && t.date < from) return false
        if (to && t.date > to) return false
        if (customerId && t.customerId !== customerId) return false
        if (supplierId && t.supplierId !== supplierId) return false
        if (truckId && t.truckId !== truckId) return false
        if (materialId && t.materialId !== materialId) return false
        if (q && !t.voucherNo.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.voucherNo.localeCompare(a.voucherNo))
  }, [data.trips, from, to, customerId, supplierId, truckId, materialId, voucherQuery])

  const totals = useMemo(() => {
    let cubic = 0
    let discount = 0
    let net = 0
    let saleTotal = 0
    let profit = 0
    for (const t of filteredTrips) {
      const c = calcTrip(t)
      cubic += t.cubic
      discount += t.discount
      net += c.net
      saleTotal += c.saleTotal
      profit += c.profit
    }
    return {
      cubic: round2(cubic),
      discount: round2(discount),
      net: round2(net),
      saleTotal: round2(saleTotal),
      profit: round2(profit),
    }
  }, [filteredTrips])

  const openNewModal = () => {
    const defaultCustomer = customers[0]?.id ?? ''
    const defaultMaterial = data.materials[0]?.id ?? ''
    const defaultTruck = data.trucks[0]
    const defaultSupplier = defaultTruck?.supplierId ?? suppliers[0]?.id ?? ''
    const lastSale = defaultCustomer && defaultMaterial
      ? getLastSalePrice(data.trips, defaultCustomer, defaultMaterial)
      : undefined
    const lastPurchase = defaultSupplier && defaultMaterial
      ? getLastPurchasePrice(data.trips, defaultSupplier, defaultMaterial)
      : undefined
    const latestDate = data.trips.map((t) => t.date).sort().slice(-1)[0] ?? '2026-12-28'

    setForm({
      date: latestDate,
      customerId: defaultCustomer,
      supplierId: defaultSupplier,
      truckId: defaultTruck?.id ?? '',
      materialId: defaultMaterial,
      location: locations[0] ?? '',
      voucherNo: '',
      cubic: defaultTruck ? String(defaultTruck.capacityM3) : '',
      discount: '0',
      salePrice: lastSale !== undefined ? String(lastSale) : '',
      purchasePrice: lastPurchase !== undefined ? String(lastPurchase) : '',
      notes: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (trip: Trip) => {
    setForm({
      id: trip.id,
      date: trip.date,
      customerId: trip.customerId,
      supplierId: trip.supplierId ?? '',
      truckId: trip.truckId,
      materialId: trip.materialId,
      location: trip.location,
      voucherNo: trip.voucherNo,
      cubic: String(trip.cubic),
      discount: String(trip.discount),
      salePrice: String(trip.salePrice),
      purchasePrice: String(trip.purchasePrice),
      notes: trip.notes ?? '',
    })
    setModalOpen(true)
  }

  const handleTruckChange = (nextTruckId: string) => {
    if (!form) return
    const tr = truckMap.get(nextTruckId)
    const nextSupplierId = tr?.supplierId ?? form.supplierId
    const lastPurchase =
      nextSupplierId && form.materialId
        ? getLastPurchasePrice(data.trips, nextSupplierId, form.materialId)
        : undefined
    setForm({
      ...form,
      truckId: nextTruckId,
      cubic: tr ? String(tr.capacityM3) : form.cubic,
      supplierId: nextSupplierId,
      purchasePrice: lastPurchase !== undefined ? String(lastPurchase) : form.purchasePrice,
    })
  }

  const handleCustomerChange = (nextCustomerId: string) => {
    if (!form) return
    const lastSale =
      nextCustomerId && form.materialId
        ? getLastSalePrice(data.trips, nextCustomerId, form.materialId)
        : undefined
    setForm({
      ...form,
      customerId: nextCustomerId,
      salePrice: lastSale !== undefined ? String(lastSale) : form.salePrice,
    })
  }

  const handleSupplierChange = (nextSupplierId: string) => {
    if (!form) return
    const lastPurchase =
      nextSupplierId && form.materialId
        ? getLastPurchasePrice(data.trips, nextSupplierId, form.materialId)
        : undefined
    setForm({
      ...form,
      supplierId: nextSupplierId,
      purchasePrice: lastPurchase !== undefined ? String(lastPurchase) : form.purchasePrice,
    })
  }

  const handleMaterialChange = (nextMaterialId: string) => {
    if (!form) return
    const lastSale =
      form.customerId && nextMaterialId
        ? getLastSalePrice(data.trips, form.customerId, nextMaterialId)
        : undefined
    const lastPurchase =
      form.supplierId && nextMaterialId
        ? getLastPurchasePrice(data.trips, form.supplierId, nextMaterialId)
        : undefined
    setForm({
      ...form,
      materialId: nextMaterialId,
      salePrice: lastSale !== undefined ? String(lastSale) : form.salePrice,
      purchasePrice: lastPurchase !== undefined ? String(lastPurchase) : form.purchasePrice,
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const trip: Trip = {
      id: form.id ?? makeId(),
      date: form.date,
      customerId: form.customerId,
      supplierId: form.supplierId || undefined,
      truckId: form.truckId,
      materialId: form.materialId,
      location: form.location.trim(),
      voucherNo: form.voucherNo.trim(),
      cubic: Number(form.cubic) || 0,
      discount: Number(form.discount) || 0,
      salePrice: Number(form.salePrice) || 0,
      purchasePrice: Number(form.purchasePrice) || 0,
      notes: form.notes.trim() || undefined,
    }
    try {
      await upsertTrip(trip)
      setModalOpen(false)
      setForm(null)
    } catch {
      // store displays error banner
    }
  }

  const clearFilters = () => {
    setFrom('')
    setTo('')
    setCustomerId('')
    setSupplierId('')
    setTruckId('')
    setMaterialId('')
    setVoucherQuery('')
  }

  const hasFilters = Boolean(
    from || to || customerId || supplierId || truckId || materialId || voucherQuery.trim(),
  )

  const handleExport = () => {
    const headers = [
      'العدد',
      'التاريخ',
      'العميل',
      'المورد',
      'النوع',
      'الموقع',
      'السيارة',
      'رقم البون',
      'التكعيب',
      'الخصم',
      'بعد الخصم',
      'سعر البيع',
      'الإجمالي',
      'سعر الشراء',
      'الربح',
    ]
    const rows = filteredTrips.map((t, i) => {
      const c = calcTrip(t)
      const tr = truckMap.get(t.truckId)
      const plate = tr ? (tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate) : ''
      return [
        i + 1,
        formatDate(t.date),
        partyMap.get(t.customerId) ?? '',
        t.supplierId ? (partyMap.get(t.supplierId) ?? '') : '',
        materialMap.get(t.materialId) ?? '',
        t.location,
        plate,
        t.voucherNo,
        t.cubic,
        t.discount,
        c.net,
        t.salePrice,
        c.saleTotal,
        t.purchasePrice,
        c.profit,
      ]
    })
    exportCsv('albadr-trips.csv', headers, rows)
  }

  const livePreview = form
    ? calcTrip({
        cubic: Number(form.cubic) || 0,
        discount: Number(form.discount) || 0,
        salePrice: Number(form.salePrice) || 0,
        purchasePrice: Number(form.purchasePrice) || 0,
      })
    : null

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">سجل النقلات والبونات</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            عرض وتصفية وإضافة جميع النقلات وحساب الربح التلقائي
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 shadow-sm transition-colors"
          >
            <Download className="w-4 h-4" />
            تصدير Excel
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            إضافة نقلة جديدة
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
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
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">العميل</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">المورد</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">السيارة</label>
            <select
              value={truckId}
              onChange={(e) => setTruckId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              {data.trucks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate} ({tr.capacityM3})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">النوع</label>
            <select
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="">الكل</option>
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">بحث برقم البون</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-2" />
              <input
                type="text"
                value={voucherQuery}
                onChange={(e) => setVoucherQuery(e.target.value)}
                placeholder="مثال: 58522"
                className="w-full border border-slate-300 rounded-lg pr-8 pl-2.5 py-1.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
        {hasFilters && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
            >
              <X className="w-3.5 h-3.5" />
              مسح الفلاتر
            </button>
          </div>
        )}
      </div>

      {/* Mobile Stacked Trip Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filteredTrips.length > 0 && (
          <div className="rounded-2xl bg-brand-900 text-white p-3.5 grid grid-cols-3 gap-2 text-center text-xs shadow-sm">
            <div>
              <div className="text-blue-200 text-[10px]">الصافي ({filteredTrips.length})</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {formatNumber(totals.net)} م3
              </div>
            </div>
            <div>
              <div className="text-blue-200 text-[10px]">المبيعات</div>
              <div className="font-extrabold tabular-nums mt-0.5">
                {formatMoney(totals.saleTotal)}
              </div>
            </div>
            <div>
              <div className="text-emerald-200 text-[10px]">الربح</div>
              <div className="font-extrabold text-emerald-300 tabular-nums mt-0.5">
                {formatMoney(totals.profit)}
              </div>
            </div>
          </div>
        )}

        {filteredTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-400">
            لا توجد نقلات مطابقة للبحث
          </div>
        ) : (
          filteredTrips.map((t) => {
            const c = calcTrip(t)
            const tr = truckMap.get(t.truckId)
            const plate = tr
              ? tr.trailerPlate
                ? `${tr.plate} / ${tr.trailerPlate}`
                : tr.plate
              : '—'
            return (
              <div
                key={t.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold bg-blue-50 text-brand-900 px-2 py-0.5 rounded-full">
                        {materialMap.get(t.materialId) ?? '—'}
                      </span>
                      <span className="text-xs font-bold text-slate-700 tabular-nums">
                        بون {t.voucherNo}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      {formatDate(t.date)} • {t.location}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(t)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 bg-slate-50"
                      title="تعديل"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 bg-slate-50"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="truncate font-medium">{partyMap.get(t.customerId) ?? '—'}</span>
                  <span className="tabular-nums shrink-0 font-semibold" dir="ltr">
                    {plate}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-xl p-2 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400">الصافي</div>
                    <div className="font-bold text-slate-800 tabular-nums">
                      {formatNumber(c.net)} م3
                    </div>
                    {t.discount > 0 && (
                      <div className="text-[9px] text-rose-600 tabular-nums">
                        ({formatNumber(t.cubic)}-{formatNumber(t.discount)})
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الإجمالي</div>
                    <div className="font-extrabold text-brand-900 tabular-nums">
                      {formatMoney(c.saleTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الربح</div>
                    <div className="font-extrabold text-emerald-700 tabular-nums">
                      {formatMoney(c.profit)}
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-brand-900 text-white">
              <tr>
                <th className="py-2.5 px-2.5 text-center font-bold whitespace-nowrap">العدد</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">النوع</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">التاريخ</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">الموقع</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">
                  السيارة (باور/مقطورة)
                </th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">رقم البون</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">التكعيب</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">الخصم</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">بعد الخصم</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">سعر البيع</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">الإجمالي</th>
                <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">الربح</th>
                <th className="py-2.5 px-2.5 text-center font-bold whitespace-nowrap">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-10 text-center text-slate-400">
                    لا توجد نقلات مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredTrips.map((t, idx) => {
                  const c = calcTrip(t)
                  const tr = truckMap.get(t.truckId)
                  const plate = tr
                    ? tr.trailerPlate
                      ? `${tr.plate} / ${tr.trailerPlate}`
                      : tr.plate
                    : '—'
                  return (
                    <tr key={t.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2 px-2.5 text-center tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap font-semibold">
                        {materialMap.get(t.materialId) ?? '—'}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">
                        {formatDate(t.date)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">{t.location}</td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums" dir="ltr">
                        {plate}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums font-semibold">
                        {t.voucherNo}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">
                        {formatNumber(t.cubic)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">
                        {formatNumber(t.discount)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums font-semibold">
                        {formatNumber(c.net)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">
                        {formatMoney(t.salePrice)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums font-bold text-brand-900">
                        {formatMoney(c.saleTotal)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap tabular-nums font-bold text-emerald-700">
                        {formatMoney(c.profit)}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-blue-50"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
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
            {filteredTrips.length > 0 && (
              <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                <tr>
                  <td colSpan={6} className="py-2.5 px-3 text-right">
                    الإجمالي ({filteredTrips.length} نقلة)
                  </td>
                  <td className="py-2.5 px-2.5 tabular-nums whitespace-nowrap">
                    {formatNumber(totals.cubic)}
                  </td>
                  <td className="py-2.5 px-2.5 tabular-nums whitespace-nowrap">
                    {formatNumber(totals.discount)}
                  </td>
                  <td className="py-2.5 px-2.5 tabular-nums whitespace-nowrap">
                    {formatNumber(totals.net)}
                  </td>
                  <td className="py-2.5 px-2.5">—</td>
                  <td className="py-2.5 px-2.5 tabular-nums whitespace-nowrap text-brand-900">
                    {formatMoney(totals.saleTotal)}
                  </td>
                  <td className="py-2.5 px-2.5 tabular-nums whitespace-nowrap text-emerald-700">
                    {formatMoney(totals.profit)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen && form !== null}
        title={form?.id ? 'تعديل نقلة' : 'إضافة نقلة جديدة'}
        onClose={() => {
          setModalOpen(false)
          setForm(null)
        }}
      >
        {form && (
          <form onSubmit={handleSubmit} className="space-y-4">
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
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم البون *</label>
                <input
                  type="text"
                  required
                  value={form.voucherNo}
                  onChange={(e) => setForm({ ...form, voucherNo: e.target.value })}
                  placeholder="مثال: 58901"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العميل *</label>
                <select
                  required
                  value={form.customerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">اختر العميل</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">السيارة *</label>
                <select
                  required
                  value={form.truckId}
                  onChange={(e) => handleTruckChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">اختر السيارة</option>
                  {data.trucks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate} —{' '}
                      {tr.capacityM3} م3 {tr.driverName ? `(${tr.driverName})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  المورد / شركة النقل
                </label>
                <select
                  value={form.supplierId}
                  onChange={(e) => handleSupplierChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">— بدون مورد —</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  نوع الخامة *
                </label>
                <select
                  required
                  value={form.materialId}
                  onChange={(e) => handleMaterialChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">اختر النوع</option>
                  {data.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">الموقع *</label>
                <input
                  type="text"
                  required
                  list="locations-list"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="مثال: أبوقير، برج العرب..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <datalist id="locations-list">
                  {locations.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  التكعيب (م3) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.cubic}
                  onChange={(e) => setForm({ ...form, cubic: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الخصم (م3)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  سعر البيع للمتر *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.salePrice}
                  onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  سعر الشراء للمتر *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.purchasePrice}
                  onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>

            {livePreview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                <div>
                  <div className="text-slate-500">الصافي بعد الخصم</div>
                  <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatNumber(livePreview.net)} م3
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">إجمالي البيع</div>
                  <div className="font-extrabold text-brand-900 tabular-nums mt-0.5">
                    {formatMoney(livePreview.saleTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">إجمالي الشراء</div>
                  <div className="font-extrabold text-amber-800 tabular-nums mt-0.5">
                    {formatMoney(livePreview.purchaseTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">ربح النقلة</div>
                  <div className="font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatMoney(livePreview.profit)}
                  </div>
                </div>
              </div>
            )}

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
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800"
              >
                {form.id ? 'حفظ التعديلات' : 'إضافة النقلة'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف نقلة"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف النقلة رقم بون ${deleteTarget.voucherNo}؟`
            : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTarget) deleteTrip(deleteTarget.id).catch(() => {})
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
