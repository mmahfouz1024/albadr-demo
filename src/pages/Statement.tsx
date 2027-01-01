import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import {
  buildLedgerRows,
  buildStatementData,
  calcTrip,
  getTripAmountForParty,
  getTripPriceForParty,
  getUniqueLocations,
  isCustomerLikeParty,
  round2,
} from '../lib/calc'
import { exportCsv, openExternalUrl } from '../lib/exportCsv'
import {
  formatDate,
  formatMoney,
  formatNumber,
  getLatestMonth,
  makeId,
  monthRange,
} from '../lib/format'
import { handleGridKeyDown } from '../lib/gridNav'
import type { PartyType, Payment, PaymentKind, PaymentMethod, Trip } from '../types'
import { PrintHeader } from '../components/PrintHeader'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { MaterialComboInput } from '../components/MaterialComboInput'

type StatementLayout = 'detailed' | 'ledger'

interface TripDraftState {
  id?: string
  materialName: string
  date: string
  location: string
  truckId: string
  tractorPlate: string
  trailerPlate: string
  voucherNo: string
  cubic: string
  discount: string
  price: string
  customerIdForSupplier: string
  notes: string
  existingOtherPrice?: number
  existingSupplierId?: string
}

interface PaymentDraftState {
  date: string
  kind: PaymentKind
  method: PaymentMethod
  amount: string
  notes: string
}

function getDefaultDate(from: string, to: string): string {
  const today = new Date().toISOString().slice(0, 10)
  if ((!from || today >= from) && (!to || today <= to)) return today
  return to || today
}

export function Statement({ mode = 'companies' }: { mode?: 'companies' | 'warehouses' }) {
  const isWarehousesMode = mode === 'warehouses'
  const { profile } = useAuth()
  const {
    data,
    upsertParty,
    ensureMaterialByName,
    ensureTruckByPlate,
    upsertTrip,
    deleteTrip,
    upsertPayment,
    deletePayment,
  } = useStore()
  const canWrite = profile?.role !== 'viewer'
  const [searchParams, setSearchParams] = useSearchParams()

  const defaultRange = useMemo(() => {
    const latest = getLatestMonth(data.trips.map((t) => t.date))
    return monthRange(latest)
  }, [data.trips])

  const queryPartyId = searchParams.get('partyId')
  const customers = useMemo(
    () => data.parties.filter((p) => p.type === 'customer'),
    [data.parties],
  )
  const warehouses = useMemo(
    () => data.parties.filter((p) => p.type === 'warehouse'),
    [data.parties],
  )
  const customerLikeParties = useMemo(
    () => data.parties.filter((p) => isCustomerLikeParty(p.type)),
    [data.parties],
  )
  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )
  const companyParties = useMemo(
    () => data.parties.filter((p) => p.type !== 'truck_owner'),
    [data.parties],
  )
  const selectableParties = isWarehousesMode
    ? warehouses
    : companyParties.length > 0
      ? companyParties
      : data.parties

  const initialPartyId =
    queryPartyId && selectableParties.some((p) => p.id === queryPartyId)
      ? queryPartyId
      : (selectableParties[0]?.id ?? '')

  const [partyId, setPartyId] = useState<string>(initialPartyId)
  const [from, setFrom] = useState<string>(defaultRange.from)
  const [to, setTo] = useState<string>(defaultRange.to)
  const [layout, setLayout] = useState<StatementLayout>('detailed')
  const [groupWeekly, setGroupWeekly] = useState<boolean>(true)

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Quick-add party inline panel
  const [showQuickParty, setShowQuickParty] = useState(false)
  const [quickPartyName, setQuickPartyName] = useState('')
  const [quickPartyType, setQuickPartyType] = useState<'customer' | 'warehouse' | 'supplier'>(
    isWarehousesMode ? 'warehouse' : 'customer',
  )
  const [quickPartyPhone, setQuickPartyPhone] = useState('')
  const [quickPartyOpening, setQuickPartyOpening] = useState('0')
  const [quickPartySaving, setQuickPartySaving] = useState(false)
  const [quickPartyError, setQuickPartyError] = useState<string | null>(null)

  // Trip inline draft
  const [tripDraft, setTripDraft] = useState<TripDraftState>(() => ({
    materialName: data.materials[0]?.name ?? '',
    date: getDefaultDate(defaultRange.from, defaultRange.to),
    location: '',
    truckId: '',
    tractorPlate: '',
    trailerPlate: '',
    voucherNo: '',
    cubic: '',
    discount: '0',
    price: '',
    customerIdForSupplier: customerLikeParties[0]?.id ?? '',
    notes: '',
  }))
  const [savingTrip, setSavingTrip] = useState(false)
  const [deleteTripTarget, setDeleteTripTarget] = useState<Trip | null>(null)
  const voucherInputRef = useRef<HTMLInputElement | null>(null)

  // Payment inline draft
  const [payDraft, setPayDraft] = useState<PaymentDraftState>(() => ({
    date: getDefaultDate(defaultRange.from, defaultRange.to),
    kind: 'payment',
    method: 'نقدي',
    amount: '',
    notes: '',
  }))
  const [savingPay, setSavingPay] = useState(false)
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<Payment | null>(null)

  useEffect(() => {
    if (queryPartyId && selectableParties.some((p) => p.id === queryPartyId)) {
      setPartyId(queryPartyId)
    } else if (!partyId && selectableParties[0]?.id) {
      setPartyId(selectableParties[0].id)
    }
  }, [queryPartyId, selectableParties, partyId])

  useEffect(() => {
    if (!tripDraft.materialName && data.materials[0]?.name) {
      setTripDraft((prev) => ({ ...prev, materialName: data.materials[0].name }))
    }
    if (!tripDraft.customerIdForSupplier && customerLikeParties[0]?.id) {
      setTripDraft((prev) => ({ ...prev, customerIdForSupplier: customerLikeParties[0].id }))
    }
  }, [data.materials, customerLikeParties, tripDraft.materialName, tripDraft.customerIdForSupplier])

  const party = useMemo(
    () => selectableParties.find((p) => p.id === partyId) ?? selectableParties[0],
    [selectableParties, partyId],
  )

  const materialMap = useMemo(
    () => new Map(data.materials.map((m) => [m.id, m.name])),
    [data.materials],
  )
  const materialOptions = useMemo(() => data.materials.map((m) => m.name), [data.materials])
  const truckMap = useMemo(() => new Map(data.trucks.map((t) => [t.id, t])), [data.trucks])
  const locations = useMemo(
    () => getUniqueLocations(data.trips, data.truckStatements),
    [data.trips, data.truckStatements],
  )

  const statement = useMemo(() => {
    if (!party) return null
    return buildStatementData(party, from, to, data.trips, data.payments)
  }, [party, from, to, data.trips, data.payments])

  const ledgerRows = useMemo(() => {
    if (!party || !statement) return []
    return buildLedgerRows(party, statement, data.materials, groupWeekly)
  }, [party, statement, data.materials, groupWeekly])

  const ledgerTotals = useMemo(() => {
    const debit = round2(ledgerRows.reduce((s, r) => s + r.debit, 0))
    const credit = round2(ledgerRows.reduce((s, r) => s + r.credit, 0))
    const balance = ledgerRows.length > 0 ? ledgerRows[ledgerRows.length - 1].balance : 0
    return { debit, credit, balance }
  }, [ledgerRows])

  const draftCubicNum = Number(tripDraft.cubic) || 0
  const draftDiscountNum = Number(tripDraft.discount) || 0
  const draftPriceNum = Number(tripDraft.price) || 0
  const draftNet = Math.max(0, round2(draftCubicNum - draftDiscountNum))
  const draftAmount = round2(draftNet * draftPriceNum)

  const handlePartyChange = (nextId: string) => {
    setPartyId(nextId)
    setSearchParams({ partyId: nextId }, { replace: true })
    setTripDraft((prev) => ({
      ...prev,
      id: undefined,
      voucherNo: '',
      discount: '0',
      existingOtherPrice: undefined,
      existingSupplierId: undefined,
    }))
    setFeedback(null)
  }

  const handleQuickAddParty = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = quickPartyName.trim()
    if (trimmed.length < 2) {
      setQuickPartyError(
        isWarehousesMode
          ? 'اكتب اسم صاحب المخزن أو المشونة (حرفين على الأقل).'
          : 'اكتب اسم الشركة أو المورد (حرفين على الأقل).',
      )
      return
    }
    setQuickPartySaving(true)
    setQuickPartyError(null)
    try {
      const saved = await upsertParty({
        id: makeId(),
        name: trimmed,
        type: (isWarehousesMode ? 'warehouse' : quickPartyType) as PartyType,
        phone: quickPartyPhone.trim() || undefined,
        openingBalance: Number(quickPartyOpening) || 0,
      })
      handlePartyChange(saved.id)
      setQuickPartyName('')
      setQuickPartyPhone('')
      setQuickPartyOpening('0')
      setShowQuickParty(false)
      setFeedback({
        type: 'success',
        text: `تمت إضافة "${saved.name}" واختيارها في كشف الحساب مباشرة.`,
      })
    } catch (err) {
      setQuickPartyError(err instanceof Error ? err.message : 'تعذر إضافة الجهة الجديدة.')
    } finally {
      setQuickPartySaving(false)
    }
  }

  const handlePickTruck = (truckId: string) => {
    const tr = truckMap.get(truckId)
    setTripDraft((prev) => ({
      ...prev,
      truckId,
      tractorPlate: tr ? tr.plate : '',
      trailerPlate: tr ? (tr.trailerPlate ?? '') : '',
      cubic: tr ? String(tr.capacityM3) : prev.cubic,
    }))
  }

  const resetTripDraftToAdd = (keepLast = true) => {
    setTripDraft((prev) => ({
      id: undefined,
      materialName: keepLast ? prev.materialName || data.materials[0]?.name || '' : data.materials[0]?.name || '',
      date: keepLast ? prev.date : getDefaultDate(from, to),
      location: keepLast ? prev.location : '',
      truckId: keepLast ? prev.truckId : '',
      tractorPlate: keepLast ? prev.tractorPlate : '',
      trailerPlate: keepLast ? prev.trailerPlate : '',
      voucherNo: '',
      cubic: keepLast ? prev.cubic : '',
      discount: '0',
      price: keepLast ? prev.price : '',
      customerIdForSupplier: prev.customerIdForSupplier || customerLikeParties[0]?.id || '',
      notes: '',
      existingOtherPrice: undefined,
      existingSupplierId: undefined,
    }))
  }

  const startEditTrip = (trip: Trip) => {
    if (!party) return
    const isCustomerView = isCustomerLikeParty(party.type)
    const tr = truckMap.get(trip.truckId)
    setTripDraft({
      id: trip.id,
      materialName: materialMap.get(trip.materialId) ?? '',
      date: trip.date,
      location: trip.location,
      truckId: trip.truckId,
      tractorPlate: tr?.plate ?? '',
      trailerPlate: tr?.trailerPlate ?? '',
      voucherNo: trip.voucherNo,
      cubic: String(trip.cubic),
      discount: String(trip.discount),
      price: String(isCustomerView ? trip.salePrice : trip.purchasePrice),
      customerIdForSupplier: trip.customerId,
      notes: trip.notes ?? '',
      existingOtherPrice: isCustomerView ? trip.purchasePrice : trip.salePrice,
      existingSupplierId: trip.supplierId,
    })
    setFeedback(null)
    window.setTimeout(() => {
      voucherInputRef.current?.focus()
      voucherInputRef.current?.select()
    }, 30)
  }

  const startDuplicateTrip = (trip: Trip) => {
    if (!party) return
    const isCustomerView = isCustomerLikeParty(party.type)
    const tr = truckMap.get(trip.truckId)
    setTripDraft({
      id: undefined,
      materialName: materialMap.get(trip.materialId) ?? '',
      date: trip.date,
      location: trip.location,
      truckId: trip.truckId,
      tractorPlate: tr?.plate ?? '',
      trailerPlate: tr?.trailerPlate ?? '',
      voucherNo: '',
      cubic: String(trip.cubic),
      discount: '0',
      price: String(isCustomerView ? trip.salePrice : trip.purchasePrice),
      customerIdForSupplier: trip.customerId,
      notes: '',
      existingOtherPrice: undefined,
      existingSupplierId: trip.supplierId,
    })
    setFeedback({
      type: 'success',
      text: 'تم نسخ بيانات البون — اكتب رقم البون الجديد واضغط Enter للحفظ.',
    })
    window.setTimeout(() => {
      voucherInputRef.current?.focus()
    }, 30)
  }

  const handleSaveTrip = async () => {
    if (!party) return
    if (!tripDraft.materialName.trim()) {
      setFeedback({ type: 'error', text: 'اكتب نوع الخامة / الصنف أولاً.' })
      return
    }
    if (!tripDraft.location.trim()) {
      setFeedback({ type: 'error', text: 'اكتب اسم الموقع أولاً.' })
      return
    }
    if (!tripDraft.voucherNo.trim()) {
      setFeedback({ type: 'error', text: 'اكتب رقم البون أولاً.' })
      voucherInputRef.current?.focus()
      return
    }

    const isCustomerView = isCustomerLikeParty(party.type)
    const resolvedCustomerId = isCustomerView
      ? party.id
      : tripDraft.customerIdForSupplier || customerLikeParties[0]?.id || ''
    if (!resolvedCustomerId) {
      setFeedback({
        type: 'error',
        text: 'يلزم وجود عميل / شركة أو مخزن واحد على الأقل لربط نقلة المورد بها.',
      })
      return
    }

    setSavingTrip(true)
    setFeedback(null)
    try {
      const savedMat = await ensureMaterialByName(tripDraft.materialName)
      const resolvedTruck = tripDraft.tractorPlate.trim()
        ? await ensureTruckByPlate(
            tripDraft.tractorPlate,
            tripDraft.trailerPlate,
            Number(tripDraft.cubic) || 0,
          )
        : null

      const payload: Trip = {
        id: tripDraft.id ?? makeId(),
        date: tripDraft.date || getDefaultDate(from, to),
        customerId: resolvedCustomerId,
        supplierId: isCustomerView ? tripDraft.existingSupplierId : party.id,
        truckId: resolvedTruck?.id ?? '',
        materialId: savedMat.id,
        location: tripDraft.location.trim(),
        voucherNo: tripDraft.voucherNo.trim(),
        cubic: Number(tripDraft.cubic) || 0,
        discount: Number(tripDraft.discount) || 0,
        salePrice: isCustomerView ? Number(tripDraft.price) || 0 : (tripDraft.existingOtherPrice ?? 0),
        purchasePrice: isCustomerView ? (tripDraft.existingOtherPrice ?? 0) : Number(tripDraft.price) || 0,
        notes: tripDraft.notes.trim() || undefined,
      }

      const wasEditing = Boolean(tripDraft.id)
      const saved = await upsertTrip(payload)
      if (from && saved.date < from) setFrom(saved.date)
      if (to && saved.date > to) setTo(saved.date)
      resetTripDraftToAdd(true)
      setFeedback({
        type: 'success',
        text: wasEditing
          ? `تم تحديث البون رقم ${saved.voucherNo} بنجاح.`
          : `تمت إضافة البون رقم ${saved.voucherNo} وحفظه في قاعدة البيانات — جاهز للبون التالي.`,
      })
      window.setTimeout(() => voucherInputRef.current?.focus(), 40)
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ البون.',
      })
    } finally {
      setSavingTrip(false)
    }
  }

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!party) return
    const amount = Number(payDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setFeedback({ type: 'error', text: 'اكتب مبلغاً صحيحاً أكبر من صفر.' })
      return
    }
    setSavingPay(true)
    setFeedback(null)
    try {
      const saved = await upsertPayment({
        id: makeId(),
        date: payDraft.date || getDefaultDate(from, to),
        partyId: party.id,
        amount,
        kind: payDraft.kind,
        method: payDraft.method,
        notes: payDraft.notes.trim() || undefined,
      })
      if (from && saved.date < from) setFrom(saved.date)
      if (to && saved.date > to) setTo(saved.date)
      setPayDraft((prev) => ({ ...prev, amount: '', notes: '' }))
      setFeedback({
        type: 'success',
        text: `تم تسجيل ${saved.kind === 'custody' ? 'العُهدة' : saved.kind === 'discount' ? 'الخصم' : 'الدفعة'} بمبلغ ${formatMoney(saved.amount)} ج.م بنجاح.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ الحركة المالية.',
      })
    } finally {
      setSavingPay(false)
    }
  }

  const handleExport = () => {
    if (!party || !statement) return
    if (layout === 'detailed') {
      const headers = [
        'العدد',
        'النوع',
        'التاريخ',
        'الموقع',
        'بابور',
        'مقطورة',
        'رقم البون',
        'التكعيب',
        'الخصم',
        'بعد الخصم',
        'السعر',
        'الإجمالي',
      ]
      const rows = statement.trips.map((t, i) => {
        const c = calcTrip(t)
        const tr = truckMap.get(t.truckId)
        return [
          i + 1,
          materialMap.get(t.materialId) ?? '',
          formatDate(t.date),
          t.location,
          tr?.plate ?? '',
          tr?.trailerPlate ?? '',
          t.voucherNo,
          t.cubic,
          t.discount,
          c.net,
          getTripPriceForParty(t, party.type),
          getTripAmountForParty(t, party.type),
        ]
      })
      rows.push([])
      rows.push(['إجمالي المستحق', statement.summary.dueInPeriod])
      rows.push(['رصيد سابق', statement.summary.previousBalance])
      rows.push(['المجموع', statement.summary.totalWithPrevious])
      rows.push(['عُهدة', statement.summary.custodiesTotal])
      if (statement.summary.discounts > 0) {
        rows.push(['خصومات وتسويات', statement.summary.discounts])
      }
      rows.push(['دفعة من الحساب', statement.summary.paymentsTotal])
      rows.push(['المتبقي', statement.summary.remaining])
      exportCsv(`statement-${party.id}-${from}-to-${to}.csv`, headers, rows)
    } else {
      const headers = ['التاريخ', 'الكمية', 'السعر', 'بيان', 'دائن', 'مدين', 'رصيد']
      const rows = ledgerRows.map((r) => [
        r.dateLabel,
        r.qty ?? '',
        r.price ?? '',
        r.description,
        r.credit || '',
        r.debit || '',
        r.balance,
      ])
      exportCsv(`ledger-${party.id}-${from}-to-${to}.csv`, headers, rows)
    }
  }

  const handleWhatsApp = () => {
    if (!party || !statement) return
    const s = statement.summary
    const lines = [
      `*${data.company.name}*`,
      `كشف حساب: ${party.name}`,
      `الفترة: من ${formatDate(from)} إلى ${formatDate(to)}`,
      `عدد النقلات: ${s.tripsCount} (${formatNumber(s.totalNetCubic)} م3)`,
      `------------------`,
      `إجمالي المستحق: ${formatMoney(s.dueInPeriod)} ج.م`,
      `رصيد سابق: ${formatMoney(s.previousBalance)} ج.م`,
      `المجموع: ${formatMoney(s.totalWithPrevious)} ج.م`,
      `عُهدة: ${formatMoney(s.custodiesTotal)} ج.م`,
      s.discounts > 0 ? `خصومات وتسويات: ${formatMoney(s.discounts)} ج.م` : '',
      `دفعة من الحساب: ${formatMoney(s.paymentsTotal)} ج.م`,
      `*المتبقي: ${formatMoney(s.remaining)} ج.م*`,
      `------------------`,
      `ت: ${data.company.phones}`,
    ].filter(Boolean)
    void openExternalUrl(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`)
  }

  const quickPartyForm = showQuickParty && canWrite && (
    <form
      onSubmit={(e) => void handleQuickAddParty(e)}
      className="mt-2.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3 space-y-2.5"
    >
      <div className="text-xs font-extrabold text-brand-900">
        {isWarehousesMode
          ? 'إضافة صاحب مخزن / مشونة جديد مباشرة:'
          : 'إضافة شركة / مخزن / مورد جديد مباشرة:'}
      </div>
      {quickPartyError && (
        <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          {quickPartyError}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input
          type="text"
          required
          value={quickPartyName}
          onChange={(e) => setQuickPartyName(e.target.value)}
          placeholder={
            isWarehousesMode
              ? 'اسم صاحب المخزن / المشونة * (مثال: مخزن حمدي أبو زيد)'
              : 'اسم الشركة / المخزن / المورد *'
          }
          className={`${isWarehousesMode ? 'sm:col-span-3' : 'sm:col-span-2'} border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none`}
        />
        {!isWarehousesMode && (
          <select
            value={quickPartyType}
            onChange={(e) =>
              setQuickPartyType(e.target.value as 'customer' | 'warehouse' | 'supplier')
            }
            className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white font-semibold"
          >
            <option value="customer">عميل / شركة</option>
            <option value="warehouse">صاحب مخزن / مشونة</option>
            <option value="supplier">مورد / محجر</option>
          </select>
        )}
        <input
          type="number"
          step="0.01"
          value={quickPartyOpening}
          onChange={(e) => setQuickPartyOpening(e.target.value)}
          placeholder="رصيد افتتاحي"
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white tabular-nums"
        />
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <input
          type="text"
          dir="ltr"
          value={quickPartyPhone}
          onChange={(e) => setQuickPartyPhone(e.target.value)}
          placeholder="رقم الهاتف (اختياري)"
          className="sm:w-52 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-right bg-white"
        />
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowQuickParty(false)
              setQuickPartyError(null)
            }}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-bold"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={quickPartySaving}
            className="px-3.5 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold disabled:opacity-60"
          >
            {quickPartySaving ? 'جاري الإضافة...' : 'إضافة واختيار'}
          </button>
        </div>
      </div>
    </form>
  )

  if (!party || !statement) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 max-w-xl mx-auto">
        <p className="text-slate-600 text-sm font-semibold">
          {isWarehousesMode
            ? 'لا يوجد أصحاب مخازن (مشاون) مسجلين حالياً لعرض كشف حساب لهم.'
            : 'لا توجد شركات أو موردين مسجلين حالياً لعرض كشف حساب لهم.'}
        </p>
        {canWrite && (
          <>
            <button
              type="button"
              onClick={() => setShowQuickParty((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800"
            >
              <UserPlus className="w-4 h-4" />
              {isWarehousesMode ? 'إضافة صاحب مخزن / مشونة جديد' : 'إضافة شركة / مورد جديد'}
            </button>
            <div className="text-right">{quickPartyForm}</div>
          </>
        )}
      </div>
    )
  }

  const { summary } = statement

  const quickPaymentBar = canWrite && (
    <form
      onSubmit={(e) => void handleSavePayment(e)}
      className="no-print bg-slate-50 border-b border-slate-200 p-3 space-y-2"
    >
      <div className="text-[11px] font-extrabold text-brand-900 flex items-center gap-1">
        <Plus className="w-3.5 h-3.5" />
        إضافة دفعة / عُهدة / خصم مباشرة:
      </div>
      <div
        data-grid-nav=""
        onKeyDown={handleGridKeyDown}
        className="grid grid-cols-2 sm:grid-cols-6 gap-2"
      >
        <input
          type="date"
          data-grid-row={0}
          data-grid-col={0}
          required
          value={payDraft.date}
          onChange={(e) => setPayDraft({ ...payDraft, date: e.target.value })}
          className="col-span-2 sm:col-span-1 border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
        />
        <select
          data-grid-row={0}
          data-grid-col={1}
          value={payDraft.kind}
          onChange={(e) => setPayDraft({ ...payDraft, kind: e.target.value as PaymentKind })}
          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white font-bold"
        >
          <option value="payment">دفعة من الحساب</option>
          <option value="custody">عُهدة</option>
          <option value="discount">خصم / تسوية</option>
        </select>
        <select
          data-grid-row={0}
          data-grid-col={2}
          value={payDraft.method}
          onChange={(e) => setPayDraft({ ...payDraft, method: e.target.value as PaymentMethod })}
          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
        >
          <option value="نقدي">نقدي</option>
          <option value="تحويل">تحويل</option>
          <option value="شيك">شيك</option>
        </select>
        <input
          type="number"
          data-grid-row={0}
          data-grid-col={3}
          step="0.01"
          min="0.01"
          required
          value={payDraft.amount}
          onChange={(e) => setPayDraft({ ...payDraft, amount: e.target.value })}
          placeholder="المبلغ *"
          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white tabular-nums font-bold"
        />
        <input
          type="text"
          data-grid-row={0}
          data-grid-col={4}
          value={payDraft.notes}
          onChange={(e) => setPayDraft({ ...payDraft, notes: e.target.value })}
          placeholder="ملاحظة (اختياري)"
          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
        />
        <button
          type="submit"
          disabled={savingPay}
          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
        >
          <Plus className="w-3.5 h-3.5" />
          {savingPay ? '...' : 'إضافة'}
        </button>
      </div>
    </form>
  )

  return (
    <div className="space-y-4">
      {/* Screen Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
            {isWarehousesMode ? 'كشف حساب أصحاب المخازن (المشاون)' : 'كشف حساب الشركات'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isWarehousesMode
              ? 'إدخال مباشر سريع للبونات والدفعات لأصحاب المخازن والمشاون — مرتبط تلقائياً بالأرصدة والتقارير'
              : 'إدخال مباشر سريع للبونات والدفعات — مرتبط تلقائياً بالنقلات والأرصدة والتقارير'}
          </p>
        </div>
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shadow-sm"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 shadow-sm"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 shadow-sm"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>واتساب</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`no-print flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded hover:bg-black/5"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Controls Card */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-600">
                {isWarehousesMode ? 'صاحب المخزن / المشونة' : 'الشركة / العميل / المخزن / المورد'}
              </label>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickParty((v) => !v)
                    setQuickPartyError(null)
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-lg transition-colors"
                >
                  <UserPlus className="w-3 h-3" />
                  + جديد
                </button>
              )}
            </div>
            <select
              value={party.id}
              onChange={(e) => handlePartyChange(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              {isWarehousesMode ? (
                warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))
              ) : (
                <>
                  {customers.length > 0 && (
                    <optgroup label="العملاء / الشركات">
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {warehouses.length > 0 && (
                    <optgroup label="أصحاب المخازن / المشاون">
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {suppliers.length > 0 && (
                    <optgroup label="الموردين / المحاجر">
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {companyParties.length === 0 &&
                    data.parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </>
              )}
            </select>
            {quickPartyForm}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">من تاريخ</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setLayout('detailed')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                layout === 'detailed'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تفصيلي بالبونات
            </button>
            <button
              type="button"
              onClick={() => setLayout('ledger')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                layout === 'ledger'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              دائن ومدين
            </button>
          </div>

          {layout === 'ledger' && (
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={groupWeekly}
                onChange={(e) => setGroupWeekly(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-brand-900 focus:ring-brand-500"
              />
              تجميع أسبوعي (من السبت للجمعة)
            </label>
          )}
        </div>
      </div>

      <datalist id="st-locations">
        {locations.map((loc) => (
          <option key={loc} value={loc} />
        ))}
      </datalist>

      {/* Printable Statement Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 print-container">
        <PrintHeader
          company={data.company}
          party={party}
          from={from}
          to={to}
          layoutLabel={layout === 'detailed' ? 'كشف حساب تفصيلي بالبونات' : 'كشف حساب دائن ومدين'}
        />

        {/* On-screen statement identity bar */}
        <div className="no-print mb-4 pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  party.type === 'warehouse'
                    ? 'bg-teal-100 text-teal-900'
                    : party.type === 'customer'
                      ? 'bg-blue-100 text-brand-900'
                      : party.type === 'truck_owner'
                        ? 'bg-indigo-100 text-indigo-900'
                        : 'bg-amber-100 text-amber-900'
                }`}
              >
                {party.type === 'warehouse'
                  ? 'صاحب مخزن / مشونة'
                  : party.type === 'customer'
                    ? 'عميل / شركة'
                    : party.type === 'truck_owner'
                      ? 'صاحب عجل'
                      : 'مورد / محجر'}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900">{party.name}</h3>
            </div>
            {party.notes && <p className="text-xs text-slate-500 mt-0.5">{party.notes}</p>}
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            الفترة: <span className="font-bold">{formatDate(from)}</span> إلى{' '}
            <span className="font-bold">{formatDate(to)}</span>
          </div>
        </div>

        {/* Form #2: Detailed Trips with direct Excel-speed entry */}
        {layout === 'detailed' && (
          <div className="space-y-5">
            {canWrite && party.type === 'supplier' && (
              <div className="no-print flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs">
                <span className="font-bold text-amber-900">العميل / المخزن المرتبط بالبون الجديد:</span>
                <select
                  value={tripDraft.customerIdForSupplier}
                  onChange={(e) =>
                    setTripDraft({ ...tripDraft, customerIdForSupplier: e.target.value })
                  }
                  className="border border-amber-300 rounded-lg px-2 py-1 text-xs font-semibold bg-white"
                >
                  {customerLikeParties.length === 0 ? (
                    <option value="">لا يوجد عميل أو مخزن مسجل — أضفه أولاً</option>
                  ) : (
                    <>
                      {customers.length > 0 && (
                        <optgroup label="الشركات / العملاء">
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {warehouses.length > 0 && (
                        <optgroup label="أصحاب المخازن / المشاون">
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  )}
                </select>
              </div>
            )}

            {/* Mobile Quick-Add / Edit Trip Card (< md) */}
            {canWrite && (
              <div
                data-grid-nav=""
                onKeyDown={handleGridKeyDown}
                className={`md:hidden no-print rounded-2xl border-2 p-3.5 space-y-2.5 ${
                  tripDraft.id
                    ? 'border-amber-400 bg-amber-50/70'
                    : 'border-brand-700/30 bg-blue-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-brand-900 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    {tripDraft.id ? 'تعديل بون محدد' : 'إضافة بون سريع'}
                  </span>
                  {tripDraft.id && (
                    <button
                      type="button"
                      onClick={() => resetTripDraftToAdd(false)}
                      className="text-[11px] font-bold text-slate-600 underline"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">النوع *</label>
                    <MaterialComboInput
                      value={tripDraft.materialName}
                      onChange={(next) => setTripDraft({ ...tripDraft, materialName: next })}
                      options={materialOptions}
                      placeholder="اختر أو اكتب النوع..."
                      dataGridRow={0}
                      dataGridCol={0}
                      inputClassName="border border-slate-300 rounded-lg py-1.5 text-xs bg-white font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">التاريخ *</label>
                    <input
                      type="date"
                      data-grid-row={0}
                      data-grid-col={1}
                      value={tripDraft.date}
                      onChange={(e) => setTripDraft({ ...tripDraft, date: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">الموقع *</label>
                    <input
                      type="text"
                      data-grid-row={0}
                      data-grid-col={2}
                      list="st-locations"
                      value={tripDraft.location}
                      onChange={(e) => setTripDraft({ ...tripDraft, location: e.target.value })}
                      placeholder="الموقع"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      السيارة (اختيار سريع أو اكتب رقم جديد تحت)
                    </label>
                    <select
                      value={tripDraft.truckId}
                      onChange={(e) => handlePickTruck(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="">— سيارة مسجلة (أو اكتب رقم جديد تحت) —</option>
                      {data.trucks.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.plate}
                          {tr.trailerPlate ? `/${tr.trailerPlate}` : ''} ({tr.capacityM3})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">بابور</label>
                    <input
                      type="text"
                      data-grid-row={0}
                      data-grid-col={3}
                      value={tripDraft.tractorPlate}
                      onChange={(e) =>
                        setTripDraft({ ...tripDraft, truckId: '', tractorPlate: e.target.value })
                      }
                      placeholder="رقم البابور"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white text-center tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">مقطورة</label>
                    <input
                      type="text"
                      data-grid-row={0}
                      data-grid-col={4}
                      value={tripDraft.trailerPlate}
                      onChange={(e) =>
                        setTripDraft({ ...tripDraft, truckId: '', trailerPlate: e.target.value })
                      }
                      placeholder="رقم المقطورة"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white text-center tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">رقم البون *</label>
                    <input
                      type="text"
                      data-grid-row={0}
                      data-grid-col={5}
                      value={tripDraft.voucherNo}
                      onChange={(e) => setTripDraft({ ...tripDraft, voucherNo: e.target.value })}
                      placeholder="رقم البون"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">التكعيب</label>
                    <input
                      type="number"
                      data-grid-row={0}
                      data-grid-col={6}
                      step="0.01"
                      min="0"
                      value={tripDraft.cubic}
                      onChange={(e) => setTripDraft({ ...tripDraft, cubic: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs bg-white text-center tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">الخصم</label>
                    <input
                      type="number"
                      data-grid-row={0}
                      data-grid-col={7}
                      step="0.01"
                      min="0"
                      value={tripDraft.discount}
                      onChange={(e) => setTripDraft({ ...tripDraft, discount: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs bg-white text-center tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <div className="w-28">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">السعر *</label>
                    <input
                      type="number"
                      data-grid-row={0}
                      data-grid-col={8}
                      step="0.01"
                      min="0"
                      value={tripDraft.price}
                      onChange={(e) => setTripDraft({ ...tripDraft, price: e.target.value })}
                      placeholder="السعر"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white text-center tabular-nums font-bold"
                    />
                  </div>
                  <div className="flex-1 text-center bg-white border border-blue-200 rounded-lg py-1.5 px-2 text-xs">
                    <span className="text-slate-500">الإجمالي: </span>
                    <strong className="text-brand-900 tabular-nums">{formatMoney(draftAmount)}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={savingTrip}
                    onClick={() => void handleSaveTrip()}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold disabled:opacity-60 shrink-0"
                  >
                    {tripDraft.id ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {tripDraft.id ? 'حفظ' : 'إضافة'}
                  </button>
                </div>
              </div>
            )}

            {/* Mobile Cards View (< md, hidden in print) */}
            <div className="md:hidden no-print space-y-2.5">
              {statement.trips.length === 0 ? (
                <div className="py-6 text-center text-sm text-slate-400">
                  لا توجد نقلات في هذه الفترة
                </div>
              ) : (
                statement.trips.map((t, idx) => {
                  const c = calcTrip(t)
                  const tr = truckMap.get(t.truckId)
                  const price = getTripPriceForParty(t, party.type)
                  const amount = getTripAmountForParty(t, party.type)
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold bg-brand-900 text-white px-1.5 py-0.5 rounded tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {materialMap.get(t.materialId) ?? '—'}
                          </span>
                          <span className="text-[11px] font-bold bg-blue-50 text-brand-900 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                            بون {t.voucherNo}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatDate(t.date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-600">
                        <span>{t.location}</span>
                        <span className="tabular-nums">
                          بابور: <strong className="text-slate-800">{tr?.plate ?? '—'}</strong>
                          {tr?.trailerPlate ? (
                            <>
                              {' '}
                              • مقطورة:{' '}
                              <strong className="text-slate-800">{tr.trailerPlate}</strong>
                            </>
                          ) : null}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-2 text-center text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400">الصافي</div>
                          <div className="font-bold text-slate-800 tabular-nums">
                            {formatNumber(c.net)} م3
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">السعر</div>
                          <div className="font-bold text-slate-800 tabular-nums">
                            {formatMoney(price)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">الإجمالي</div>
                          <div className="font-extrabold text-brand-900 tabular-nums">
                            {formatMoney(amount)}
                          </div>
                        </div>
                      </div>

                      {canWrite && (
                        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => startEditTrip(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700"
                          >
                            <Pencil className="w-3 h-3" />
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => startDuplicateTrip(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-brand-900"
                          >
                            <Copy className="w-3 h-3" />
                            تكرار
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTripTarget(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700"
                          >
                            <Trash2 className="w-3 h-3" />
                            حذف
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })
              )}

              {/* Mobile Totals Card */}
              <div className="rounded-xl bg-slate-100 border-2 border-slate-300 p-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">الإجمالي ({summary.tripsCount} نقلة)</div>
                  <div className="font-extrabold text-brand-900 text-sm tabular-nums">
                    {formatMoney(summary.dueInPeriod)} ج.م
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">إجمالي التكعيب / الصافي</div>
                  <div className="font-extrabold text-slate-900 text-sm tabular-nums">
                    {formatNumber(summary.totalCubic)} / {formatNumber(summary.totalNetCubic)} م3
                  </div>
                </div>
              </div>
            </div>

            {/* Desktop & Print Table */}
            <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
              <table className="w-full text-xs sm:text-sm print-table border border-slate-300 border-collapse">
                <thead className="bg-brand-900 text-white">
                  <tr>
                    <th rowSpan={2} className="py-2 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      العدد
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      النوع
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التاريخ
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الموقع
                    </th>
                    <th colSpan={2} className="py-1.5 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      السيارة
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      رقم البون
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التكعيب
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الخصم
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      بعد الخصم
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      السعر
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الإجمالي
                    </th>
                    {canWrite && (
                      <th
                        rowSpan={2}
                        className="no-print py-2 px-1.5 text-center font-bold border border-brand-800 whitespace-nowrap"
                      >
                        إجراءات
                      </th>
                    )}
                  </tr>
                  <tr>
                    <th className="py-1 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      بابور
                    </th>
                    <th className="py-1 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      مقطورة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {statement.trips.length === 0 && (
                    <tr>
                      <td colSpan={12} className="py-6 text-center text-slate-400 border border-slate-200">
                        لا توجد نقلات في هذه الفترة{canWrite ? ' — ابدأ الإضافة من الصف بالأسفل' : ''}
                      </td>
                    </tr>
                  )}
                  {statement.trips.map((t, idx) => {
                    const c = calcTrip(t)
                    const tr = truckMap.get(t.truckId)
                    const price = getTripPriceForParty(t, party.type)
                    const amount = getTripAmountForParty(t, party.type)
                    const isEditingThis = tripDraft.id === t.id
                    return (
                      <tr
                        key={t.id}
                        className={
                          isEditingThis
                            ? 'bg-amber-50/90'
                            : 'odd:bg-white even:bg-slate-50/50'
                        }
                      >
                        <td className="py-1.5 px-2 text-center border border-slate-200 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap">
                          {materialMap.get(t.materialId) ?? '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                          {formatDate(t.date)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap">
                          {t.location}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 text-center whitespace-nowrap tabular-nums">
                          {tr?.plate ?? '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 text-center whitespace-nowrap tabular-nums">
                          {tr?.trailerPlate ?? '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                          {t.voucherNo}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                          {formatNumber(t.cubic)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                          {formatNumber(t.discount)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                          {formatNumber(c.net)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                          {formatMoney(price)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums font-bold">
                          {formatMoney(amount)}
                        </td>
                        {canWrite && (
                          <td className="no-print py-1 px-1 border border-slate-200 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startEditTrip(t)}
                                title="تعديل البون"
                                className="p-1 rounded text-slate-500 hover:text-amber-700 hover:bg-amber-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startDuplicateTrip(t)}
                                title="تكرار البون"
                                className="p-1 rounded text-slate-500 hover:text-brand-900 hover:bg-blue-50"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTripTarget(t)}
                                title="حذف البون"
                                className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}

                  {/* Inline Excel-speed Quick Entry / Edit Row */}
                  {canWrite && (
                    <tr
                      data-grid-nav=""
                      onKeyDown={handleGridKeyDown}
                      className={`no-print ${
                        tripDraft.id
                          ? 'bg-amber-50 border-t-2 border-amber-400'
                          : 'bg-blue-50/75 border-t-2 border-brand-800/40'
                      }`}
                    >
                      <td className="p-1 border border-slate-200 text-center text-[10px] font-extrabold text-brand-900">
                        {tripDraft.id ? 'تعديل' : 'جديد'}
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[130px]">
                        <MaterialComboInput
                          value={tripDraft.materialName}
                          onChange={(next) =>
                            setTripDraft({ ...tripDraft, materialName: next })
                          }
                          options={materialOptions}
                          placeholder="اختر أو اكتب النوع"
                          dataGridRow={0}
                          dataGridCol={0}
                          inputClassName="border border-slate-300 rounded py-1 text-xs bg-white font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[115px]">
                        <input
                          type="date"
                          data-grid-row={0}
                          data-grid-col={1}
                          value={tripDraft.date}
                          onChange={(e) => setTripDraft({ ...tripDraft, date: e.target.value })}
                          className="w-full border border-slate-300 rounded px-1 py-1 text-[11px] bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[96px]">
                        <input
                          type="text"
                          data-grid-row={0}
                          data-grid-col={2}
                          list="st-locations"
                          value={tripDraft.location}
                          onChange={(e) => setTripDraft({ ...tripDraft, location: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape' && tripDraft.id) resetTripDraftToAdd(false)
                          }}
                          placeholder="الموقع"
                          className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[100px]">
                        <select
                          value={tripDraft.truckId}
                          onChange={(e) => handlePickTruck(e.target.value)}
                          className="w-full text-[11px] border border-slate-200 rounded px-1 py-0.5 mb-1 bg-slate-50"
                        >
                          <option value="">مسجل (أو اكتب)</option>
                          {data.trucks.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.plate}
                              {tr.trailerPlate ? `/${tr.trailerPlate}` : ''} ({tr.capacityM3})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          data-grid-row={0}
                          data-grid-col={3}
                          value={tripDraft.tractorPlate}
                          onChange={(e) =>
                            setTripDraft({
                              ...tripDraft,
                              truckId: '',
                              tractorPlate: e.target.value,
                            })
                          }
                          placeholder="بابور"
                          className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[78px]">
                        <input
                          type="text"
                          data-grid-row={0}
                          data-grid-col={4}
                          value={tripDraft.trailerPlate}
                          onChange={(e) =>
                            setTripDraft({
                              ...tripDraft,
                              truckId: '',
                              trailerPlate: e.target.value,
                            })
                          }
                          placeholder="مقطورة"
                          className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[80px]">
                        <input
                          ref={voucherInputRef}
                          type="text"
                          data-grid-row={0}
                          data-grid-col={5}
                          value={tripDraft.voucherNo}
                          onChange={(e) => setTripDraft({ ...tripDraft, voucherNo: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape' && tripDraft.id) resetTripDraftToAdd(false)
                          }}
                          placeholder="رقم البون"
                          className="w-full border border-brand-500/70 rounded px-1.5 py-1 text-xs text-center tabular-nums font-bold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[65px]">
                        <input
                          type="number"
                          data-grid-row={0}
                          data-grid-col={6}
                          step="0.01"
                          min="0"
                          value={tripDraft.cubic}
                          onChange={(e) => setTripDraft({ ...tripDraft, cubic: e.target.value })}
                          placeholder="م3"
                          className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[58px]">
                        <input
                          type="number"
                          data-grid-row={0}
                          data-grid-col={7}
                          step="0.01"
                          min="0"
                          value={tripDraft.discount}
                          onChange={(e) => setTripDraft({ ...tripDraft, discount: e.target.value })}
                          className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums bg-white"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 text-center tabular-nums font-bold text-slate-800 bg-white/60">
                        {formatNumber(draftNet)}
                      </td>
                      <td className="p-1 border border-slate-200 min-w-[74px]">
                        <input
                          type="number"
                          data-grid-row={0}
                          data-grid-col={8}
                          step="0.01"
                          min="0"
                          value={tripDraft.price}
                          onChange={(e) => setTripDraft({ ...tripDraft, price: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              void handleSaveTrip()
                            } else if (e.key === 'Escape' && tripDraft.id) {
                              resetTripDraftToAdd(false)
                            }
                          }}
                          placeholder="السعر"
                          className="w-full border border-brand-500/70 rounded px-1.5 py-1 text-xs text-center tabular-nums font-bold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                      </td>
                      <td className="p-1 border border-slate-200 text-center tabular-nums font-extrabold text-brand-900 bg-white/60 whitespace-nowrap">
                        {formatMoney(draftAmount)}
                      </td>
                      <td className="p-1 border border-slate-200 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={savingTrip}
                            onClick={() => void handleSaveTrip()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-[11px] font-bold disabled:opacity-60"
                          >
                            {tripDraft.id ? (
                              <>
                                <Check className="w-3 h-3" />
                                حفظ
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                إضافة
                              </>
                            )}
                          </button>
                          {tripDraft.id && (
                            <button
                              type="button"
                              onClick={() => resetTripDraftToAdd(false)}
                              title="إلغاء التعديل"
                              className="p-1 rounded bg-white border border-slate-300 text-slate-600 hover:bg-slate-100"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-100 font-extrabold text-slate-900">
                  <tr>
                    <td colSpan={7} className="py-2 px-2 border border-slate-300 text-right">
                      الإجمالي ({summary.tripsCount} نقلة)
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalDiscountCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalNetCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300">—</td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap text-brand-900">
                      {formatMoney(summary.dueInPeriod)}
                    </td>
                    {canWrite && <td className="no-print border border-slate-300" />}
                  </tr>
                </tfoot>
              </table>
            </div>

            {canWrite && (
              <div className="no-print hidden md:flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 -mt-2">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                يمكنك التنقل بين الخانات بالأسهم (← →)، واضغط{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-mono text-[10px]">
                  Enter
                </kbd>{' '}
                في خانة السعر لحفظ البون فوراً وتجهيز البون التالي بنفس السيارة والموقع.
              </div>
            )}

            {/* Summary Box + Payments Table with direct quick-add */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="print-summary-box rounded-xl border-2 border-brand-900 overflow-hidden">
                <div className="bg-brand-900 text-white px-4 py-2 text-sm font-bold">
                  ملخص التصفية
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">إجمالي المستحق</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums">
                        {formatMoney(summary.dueInPeriod)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">رصيد سابق</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums">
                        {formatMoney(summary.previousBalance)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="py-2 px-4 font-extrabold text-slate-900">المجموع</td>
                      <td className="py-2 px-4 text-left font-extrabold tabular-nums">
                        {formatMoney(summary.totalWithPrevious)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">عُهدة</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums text-amber-800">
                        {formatMoney(summary.custodiesTotal)}
                      </td>
                    </tr>
                    {summary.discounts > 0 && (
                      <tr>
                        <td className="py-2 px-4 font-semibold text-slate-700">خصومات وتسويات</td>
                        <td className="py-2 px-4 text-left font-bold tabular-nums text-rose-700">
                          {formatMoney(summary.discounts)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">دفعة من الحساب</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums text-emerald-700">
                        {formatMoney(summary.paymentsTotal)}
                      </td>
                    </tr>
                    <tr className="bg-blue-50 border-t-2 border-brand-900">
                      <td className="py-2.5 px-4 text-base font-extrabold text-brand-900">
                        المتبقي
                      </td>
                      <td className="py-2.5 px-4 text-left text-base font-extrabold tabular-nums text-brand-900">
                        {formatMoney(summary.remaining)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="print-summary-box rounded-xl border border-slate-300 overflow-hidden">
                <div className="bg-slate-100 text-slate-800 px-4 py-2 text-sm font-bold border-b border-slate-300">
                  الدفعات والعُهد والخصومات خلال الفترة
                </div>

                {quickPaymentBar}

                {/* Mobile stacked payments */}
                <div className="md:hidden no-print divide-y divide-slate-100">
                  {statement.payments.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      لا توجد حركات مالية في هذه الفترة
                    </div>
                  ) : (
                    statement.payments.map((p) => (
                      <div
                        key={p.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-800">
                            {p.kind === 'discount'
                              ? 'خصم / تسوية'
                              : p.kind === 'custody'
                                ? 'عُهدة'
                                : 'دفعة من الحساب'}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDate(p.date)} • {p.method}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900 tabular-nums text-sm">
                            {formatMoney(p.amount)} ج.م
                          </span>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => setDeletePaymentTarget(p)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-50"
                              aria-label="حذف الحركة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="hidden md:block print-show-table">
                  <table className="w-full text-xs sm:text-sm print-table">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                          التاريخ
                        </th>
                        <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                          النوع
                        </th>
                        <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                          الطريقة
                        </th>
                        <th className="py-2 px-3 text-left font-bold border-b border-slate-200">
                          المبلغ
                        </th>
                        {canWrite && (
                          <th className="no-print py-2 px-1.5 border-b border-slate-200 w-9" />
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {statement.payments.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-5 text-center text-slate-400">
                            لا توجد حركات مالية في هذه الفترة
                          </td>
                        </tr>
                      ) : (
                        statement.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                              {formatDate(p.date)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {p.kind === 'discount'
                                ? 'خصم / تسوية'
                                : p.kind === 'custody'
                                  ? 'عُهدة'
                                  : 'دفعة من الحساب'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">{p.method}</td>
                            <td className="py-2 px-3 text-left font-bold tabular-nums whitespace-nowrap">
                              {formatMoney(p.amount)}
                            </td>
                            {canWrite && (
                              <td className="no-print py-1.5 px-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => setDeletePaymentTarget(p)}
                                  title="حذف الحركة"
                                  className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Form #3: Exact handwritten order: التاريخ | الكمية | السعر | بيان | دائن | مدين | رصيد */}
        {layout === 'ledger' && (
          <div className="space-y-4">
            {canWrite && (
              <div className="no-print rounded-xl border border-slate-200 overflow-hidden">
                {quickPaymentBar}
              </div>
            )}

            {/* Mobile Bank-Statement Style Cards (< md, hidden in print) */}
            <div className="md:hidden no-print space-y-2.5">
              {ledgerRows.map((row) => (
                <div
                  key={row.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    row.rowType === 'opening'
                      ? 'bg-slate-100 border-slate-300'
                      : row.rowType === 'payment'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : row.rowType === 'custody'
                          ? 'bg-amber-50/60 border-amber-200'
                          : row.rowType === 'discount'
                            ? 'bg-rose-50/50 border-rose-200'
                            : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 leading-snug">
                      {row.description}
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {row.dateLabel}
                    </span>
                  </div>
                  {row.qty !== null && row.price !== null && (
                    <div className="text-xs text-slate-600 tabular-nums">
                      الكمية: <strong>{formatNumber(row.qty)}</strong> م3 × السعر:{' '}
                      <strong>{formatMoney(row.price)}</strong> ج.م
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1.5 bg-white/80 rounded-lg p-2 border border-slate-200/70 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">دائن</div>
                      <div className="font-bold text-emerald-700 tabular-nums">
                        {row.credit > 0 ? formatMoney(row.credit) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">مدين</div>
                      <div className="font-bold text-slate-800 tabular-nums">
                        {row.debit > 0 ? formatMoney(row.debit) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">الرصيد</div>
                      <div className="font-extrabold text-brand-900 tabular-nums">
                        {formatMoney(row.balance)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <div className="rounded-xl bg-blue-50 border-2 border-brand-900 p-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <div className="text-slate-600">مجموع الدائن</div>
                  <div className="font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.credit)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-600">مجموع المدين</div>
                  <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.debit)}
                  </div>
                </div>
                <div>
                  <div className="text-brand-900 font-bold">الرصيد النهائي</div>
                  <div className="font-extrabold text-brand-900 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.balance)}
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
              <table className="w-full text-xs sm:text-sm print-table border border-slate-300 border-collapse">
                <thead className="bg-brand-900 text-white">
                  <tr>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التاريخ
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الكمية
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      السعر
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800">
                      بيان
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      دائن (ج.م)
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      مدين (ج.م)
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      رصيد (ج.م)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerRows.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.rowType === 'opening'
                          ? 'bg-slate-100 font-bold'
                          : row.rowType === 'payment'
                            ? 'bg-emerald-50/40'
                            : row.rowType === 'custody'
                              ? 'bg-amber-50/50'
                              : row.rowType === 'discount'
                                ? 'bg-rose-50/40'
                                : 'bg-white'
                      }
                    >
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.dateLabel}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.qty !== null ? formatNumber(row.qty) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.price !== null ? formatMoney(row.price) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 wrap-cell font-medium">
                        {row.description}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                        {row.credit > 0 ? formatMoney(row.credit) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                        {row.debit > 0 ? formatMoney(row.debit) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-extrabold text-brand-900">
                        {formatMoney(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 font-extrabold text-slate-900">
                  <tr>
                    <td colSpan={4} className="py-2.5 px-3 border border-slate-300 text-right">
                      المجموع
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatMoney(ledgerTotals.credit)}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatMoney(ledgerTotals.debit)}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap text-brand-900">
                      {formatMoney(ledgerTotals.balance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Print Signature Lines */}
        <div className="print-only print-signatures mt-10 pt-4 grid grid-cols-3 gap-6 text-center text-xs">
          <div>
            <div className="font-bold mb-8">توقيع الحسابات</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">المستلم / العميل</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">يعتمد / {data.company.name}</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteTripTarget !== null}
        title="حذف بون / نقلة"
        message={
          deleteTripTarget
            ? `هل أنت متأكد من حذف البون رقم ${deleteTripTarget.voucherNo}؟`
            : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTripTarget) {
            deleteTrip(deleteTripTarget.id)
              .then(() => {
                if (tripDraft.id === deleteTripTarget.id) resetTripDraftToAdd(false)
                setFeedback({ type: 'success', text: `تم حذف البون رقم ${deleteTripTarget.voucherNo}.` })
              })
              .catch(() => {})
          }
        }}
        onCancel={() => setDeleteTripTarget(null)}
      />

      <ConfirmDialog
        open={deletePaymentTarget !== null}
        title="حذف حركة مالية"
        message={
          deletePaymentTarget
            ? `هل أنت متأكد من حذف الحركة بمبلغ ${formatMoney(deletePaymentTarget.amount)} ج.م؟`
            : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deletePaymentTarget) {
            deletePayment(deletePaymentTarget.id)
              .then(() => {
                setFeedback({ type: 'success', text: 'تم حذف الحركة المالية وتحديث الرصيد.' })
              })
              .catch(() => {})
          }
        }}
        onCancel={() => setDeletePaymentTarget(null)}
      />
    </div>
  )
}
