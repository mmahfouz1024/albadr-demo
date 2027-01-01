import React, { useEffect, useMemo, useState } from 'react'
import { Check, Pencil, Plus, Trash2, Truck as TruckIcon, X } from 'lucide-react'
import { useStore } from '../data/store'
import type { Party, PartyType, Truck } from '../types'
import { formatNumber, makeId } from '../lib/format'
import { Modal } from './Modal'

interface OwnerEditModalProps {
  open: boolean
  party: Party | null
  defaultType?: PartyType
  onClose: () => void
  onSaved?: (saved: Party) => void
}

const SINGLE_LABELS: Record<PartyType, string> = {
  truck_owner: 'صاحب عجل',
  customer: 'عميل / شركة',
  warehouse: 'صاحب مخزن / مشونة',
  supplier: 'مورد / محجر',
}

interface TruckDraft {
  id?: string
  plate: string
  trailerPlate: string
  capacityM3: string
  driverName: string
}

export function OwnerEditModal({
  open,
  party,
  defaultType = 'truck_owner',
  onClose,
  onSaved,
}: OwnerEditModalProps) {
  const { data, upsertParty, upsertTruck, deleteTruck } = useStore()

  const [type, setType] = useState<PartyType>(defaultType)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [openingBalance, setOpeningBalance] = useState('0')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Registered trucks inline management
  const [truckDraft, setTruckDraft] = useState<TruckDraft | null>(null)
  const [truckSaving, setTruckSaving] = useState(false)
  const [truckFeedback, setTruckFeedback] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)
  const [confirmDeleteTruckId, setConfirmDeleteTruckId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setType(party?.type ?? defaultType)
    setName(party?.name ?? '')
    setPhone(party?.phone ?? '')
    setOpeningBalance(party ? String(party.openingBalance) : '0')
    setNotes(party?.notes ?? '')
    setError(null)
    setTruckDraft(null)
    setTruckFeedback(null)
    setConfirmDeleteTruckId(null)
  }, [open, party, defaultType])

  const ownerTrucks = useMemo(() => {
    if (!party) return []
    return data.trucks.filter((t) => t.supplierId === party.id)
  }, [data.trucks, party])

  const showTrucksSection = Boolean(party && (type === 'truck_owner' || ownerTrucks.length > 0))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (trimmedName.length < 2) {
      setError('برجاء إدخال الاسم (حرفين على الأقل).')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await upsertParty({
        id: party?.id ?? makeId(),
        name: trimmedName,
        type,
        phone: phone.trim() || undefined,
        notes: notes.trim() || undefined,
        openingBalance: Number(openingBalance) || 0,
      })
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ البيانات.')
    } finally {
      setSaving(false)
    }
  }

  const startEditTruck = (truck: Truck) => {
    setTruckDraft({
      id: truck.id,
      plate: truck.plate,
      trailerPlate: truck.trailerPlate ?? '',
      capacityM3: String(truck.capacityM3),
      driverName: truck.driverName ?? '',
    })
    setTruckFeedback(null)
    setConfirmDeleteTruckId(null)
  }

  const startNewTruck = () => {
    setTruckDraft({
      plate: '',
      trailerPlate: '',
      capacityM3: '',
      driverName: '',
    })
    setTruckFeedback(null)
    setConfirmDeleteTruckId(null)
  }

  const handleSaveTruck = async () => {
    if (!party || !truckDraft) return
    const plate = truckDraft.plate.trim()
    const cap = Number(truckDraft.capacityM3)
    if (!plate) {
      setTruckFeedback({ tone: 'error', text: 'برجاء كتابة رقم البابور.' })
      return
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      setTruckFeedback({ tone: 'error', text: 'برجاء إدخال تكعيب صحيح أكبر من صفر.' })
      return
    }
    setTruckSaving(true)
    setTruckFeedback(null)
    try {
      await upsertTruck({
        id: truckDraft.id ?? makeId(),
        plate,
        trailerPlate: truckDraft.trailerPlate.trim() || undefined,
        driverName: truckDraft.driverName.trim() || undefined,
        capacityM3: cap,
        supplierId: party.id,
      })
      setTruckDraft(null)
      setTruckFeedback({ tone: 'success', text: 'تم حفظ بيانات السيارة بنجاح.' })
    } catch (err) {
      setTruckFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ بيانات السيارة.',
      })
    } finally {
      setTruckSaving(false)
    }
  }

  const handleDeleteTruck = async (truckId: string) => {
    setTruckSaving(true)
    setTruckFeedback(null)
    try {
      await deleteTruck(truckId)
      setConfirmDeleteTruckId(null)
      if (truckDraft?.id === truckId) setTruckDraft(null)
      setTruckFeedback({ tone: 'success', text: 'تم حذف السيارة بنجاح.' })
    } catch (err) {
      setTruckFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'تعذر حذف السيارة.',
      })
    } finally {
      setTruckSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={party ? `تعديل بيانات ${SINGLE_LABELS[type]}` : `إضافة ${SINGLE_LABELS[type]}`}
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PartyType)}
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
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
              <input
                type="text"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-right tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رصيد افتتاحي (ج.م)
              </label>
              <input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات / المشروع</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800 disabled:opacity-60"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ البيانات'}
            </button>
          </div>
        </form>

        {showTrucksSection && (
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-brand-900">
                <TruckIcon className="w-4 h-4" />
                <span>السيارات المسجلة ({ownerTrucks.length})</span>
              </div>
              {!truckDraft && (
                <button
                  type="button"
                  onClick={startNewTruck}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-brand-900 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة سيارة
                </button>
              )}
            </div>

            {truckFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                  truckFeedback.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {truckFeedback.text}
              </div>
            )}

            {truckDraft && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2.5">
                <div className="text-xs font-extrabold text-brand-900">
                  {truckDraft.id ? 'تعديل بيانات السيارة' : 'إضافة سيارة جديدة لصاحب العجل'}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      بابور *
                    </label>
                    <input
                      type="text"
                      value={truckDraft.plate}
                      onChange={(e) => setTruckDraft({ ...truckDraft, plate: e.target.value })}
                      placeholder="مثال: 7936"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      مقطورة
                    </label>
                    <input
                      type="text"
                      value={truckDraft.trailerPlate}
                      onChange={(e) =>
                        setTruckDraft({ ...truckDraft, trailerPlate: e.target.value })
                      }
                      placeholder="مثال: 2579"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      التكعيب (م3) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={truckDraft.capacityM3}
                      onChange={(e) =>
                        setTruckDraft({ ...truckDraft, capacityM3: e.target.value })
                      }
                      placeholder="60"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      السائق
                    </label>
                    <input
                      type="text"
                      value={truckDraft.driverName}
                      onChange={(e) =>
                        setTruckDraft({ ...truckDraft, driverName: e.target.value })
                      }
                      placeholder="اختياري"
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={truckSaving}
                    onClick={() => {
                      setTruckDraft(null)
                      setTruckFeedback(null)
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" />
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={truckSaving}
                    onClick={() => void handleSaveTruck()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {truckSaving ? 'جاري الحفظ...' : 'حفظ السيارة'}
                  </button>
                </div>
              </div>
            )}

            {ownerTrucks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                لا توجد سيارات مربوطة بصاحب العجل هذا بعد.
              </div>
            ) : (
              <div className="space-y-2">
                {ownerTrucks.map((tr) => {
                  const isConfirming = confirmDeleteTruckId === tr.id
                  return (
                    <div
                      key={tr.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="font-extrabold text-brand-900 tabular-nums bg-white border border-blue-200 rounded-lg px-2 py-0.5"
                          dir="ltr"
                        >
                          {tr.plate}
                          {tr.trailerPlate ? ` / ${tr.trailerPlate}` : ''}
                        </span>
                        <span className="font-bold text-slate-700 tabular-nums">
                          {formatNumber(tr.capacityM3)} م3
                        </span>
                        {tr.driverName && (
                          <span className="text-slate-500">• {tr.driverName}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isConfirming ? (
                          <>
                            <span className="text-[11px] font-bold text-rose-700 ml-1">
                              تأكيد الحذف؟
                            </span>
                            <button
                              type="button"
                              disabled={truckSaving}
                              onClick={() => void handleDeleteTruck(tr.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 disabled:opacity-60"
                            >
                              حذف
                            </button>
                            <button
                              type="button"
                              disabled={truckSaving}
                              onClick={() => setConfirmDeleteTruckId(null)}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[11px] font-bold"
                            >
                              إلغاء
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditTruck(tr)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-brand-900 hover:bg-blue-50 text-[11px] font-bold"
                              title="تعديل السيارة"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteTruckId(tr.id)
                                setTruckFeedback(null)
                              }}
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                              title="حذف السيارة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
