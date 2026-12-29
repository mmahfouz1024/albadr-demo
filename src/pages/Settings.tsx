import React, { useEffect, useMemo, useState } from 'react'
import { Check, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useStore } from '../data/store'
import type { Material, Truck } from '../types'
import { makeId } from '../lib/format'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'

interface TruckFormState {
  id?: string
  plate: string
  trailerPlate: string
  driverName: string
  capacityM3: string
  supplierId: string
}

interface MaterialFormState {
  id?: string
  name: string
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'مدير النظام',
  accountant: 'محاسب',
  viewer: 'مشاهد فقط',
}

export function Settings() {
  const {
    data,
    updateCompany,
    upsertTruck,
    deleteTruck,
    upsertMaterial,
    deleteMaterial,
  } = useStore()

  const [companyName, setCompanyName] = useState(data.company.name)
  const [companyOwner, setCompanyOwner] = useState(data.company.owner)
  const [companyPhones, setCompanyPhones] = useState(data.company.phones)
  const [savedFlag, setSavedFlag] = useState(false)
  const [savingCompany, setSavingCompany] = useState(false)

  useEffect(() => {
    setCompanyName(data.company.name)
    setCompanyOwner(data.company.owner)
    setCompanyPhones(data.company.phones)
  }, [data.company])

  const [truckModal, setTruckModal] = useState(false)
  const [truckForm, setTruckForm] = useState<TruckFormState | null>(null)
  const [deleteTruckTarget, setDeleteTruckTarget] = useState<Truck | null>(null)

  const [materialModal, setMaterialModal] = useState(false)
  const [materialForm, setMaterialForm] = useState<MaterialFormState | null>(null)
  const [deleteMaterialTarget, setDeleteMaterialTarget] = useState<Material | null>(null)

  const owners = useMemo(
    () => data.parties.filter((p) => p.type === 'truck_owner' || p.type === 'supplier'),
    [data.parties],
  )
  const ownerMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p.name])), [data.parties])

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingCompany(true)
    try {
      await updateCompany({
        id: data.company.id,
        name: companyName.trim(),
        owner: companyOwner.trim(),
        phones: companyPhones.trim(),
        address: data.company.address,
      })
      setSavedFlag(true)
      setTimeout(() => setSavedFlag(false), 2500)
    } catch {
      // store surfaces error banner
    } finally {
      setSavingCompany(false)
    }
  }

  const handleSaveTruck = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!truckForm) return
    try {
      await upsertTruck({
        id: truckForm.id ?? makeId(),
        plate: truckForm.plate.trim(),
        trailerPlate: truckForm.trailerPlate.trim() || undefined,
        driverName: truckForm.driverName.trim() || undefined,
        capacityM3: Number(truckForm.capacityM3) || 0,
        supplierId: truckForm.supplierId || undefined,
      })
      setTruckModal(false)
      setTruckForm(null)
    } catch {
      // store surfaces error
    }
  }

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!materialForm) return
    try {
      await upsertMaterial({
        id: materialForm.id ?? makeId(),
        name: materialForm.name.trim(),
        unit: 'م3',
      })
      setMaterialModal(false)
      setMaterialForm(null)
    } catch {
      // store surfaces error
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
          الإعدادات والبيانات الأساسية
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          بيانات الشركة والسيارات (بابور / مقطورة) وأنواع الخامات والمستخدمين المصرح لهم
        </p>
      </div>

      {/* Company Info */}
      <form
        onSubmit={handleSaveCompany}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">بيانات الشركة (تظهر في الطباعة)</h3>
          {savedFlag && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              <Check className="w-3.5 h-3.5" />
              تم الحفظ في قاعدة البيانات
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">اسم الشركة</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">اسم المالك / المسؤول</label>
            <input
              type="text"
              required
              value={companyOwner}
              onChange={(e) => setCompanyOwner(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">أرقام التليفون</label>
            <input
              type="text"
              required
              value={companyPhones}
              onChange={(e) => setCompanyPhones(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
              dir="ltr"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingCompany}
            className="px-5 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 disabled:opacity-60"
          >
            {savingCompany ? 'جاري الحفظ...' : 'حفظ بيانات الشركة'}
          </button>
        </div>
      </form>

      {/* Trucks */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              السيارات والتكعيب الثابت ({data.trucks.length})
            </h3>
            <p className="text-xs text-slate-500">
              عند اختيار السيارة يتم ملء الباور والمقطورة والتكعيب تلقائياً
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTruckForm({
                plate: '',
                trailerPlate: '',
                driverName: '',
                capacityM3: '',
                supplierId: owners[0]?.id ?? '',
              })
              setTruckModal(true)
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shrink-0"
          >
            <Plus className="w-4 h-4" />
            إضافة سيارة
          </button>
        </div>
        {/* Mobile Truck Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {data.trucks.map((tr) => (
            <div key={tr.id} className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums" dir="ltr">
                      {tr.plate}
                      {tr.trailerPlate ? ` / ${tr.trailerPlate}` : ''}
                    </span>
                    <span className="text-[11px] font-bold bg-blue-50 text-brand-900 px-2 py-0.5 rounded-full tabular-nums">
                      {tr.capacityM3} م3
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {tr.driverName ? `السائق: ${tr.driverName}` : 'بدون سائق مسجل'}
                  </div>
                  {tr.supplierId && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ownerMap.get(tr.supplierId) ?? '—'}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setTruckForm({
                        id: tr.id,
                        plate: tr.plate,
                        trailerPlate: tr.trailerPlate ?? '',
                        driverName: tr.driverName ?? '',
                        capacityM3: String(tr.capacityM3),
                        supplierId: tr.supplierId ?? '',
                      })
                      setTruckModal(true)
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 bg-slate-50"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTruckTarget(tr)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 bg-slate-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">بابور</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">مقطورة</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">السائق</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">التكعيب (م3)</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                  صاحب العجل / المورد
                </th>
                <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.trucks.map((tr) => (
                <tr key={tr.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 tabular-nums font-bold">{tr.plate}</td>
                  <td className="py-2 px-3 tabular-nums">{tr.trailerPlate ?? '—'}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{tr.driverName ?? '—'}</td>
                  <td className="py-2 px-3 tabular-nums font-bold text-brand-900">
                    {tr.capacityM3} م3
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    {tr.supplierId ? (ownerMap.get(tr.supplierId) ?? '—') : '—'}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTruckForm({
                            id: tr.id,
                            plate: tr.plate,
                            trailerPlate: tr.trailerPlate ?? '',
                            driverName: tr.driverName ?? '',
                            capacityM3: String(tr.capacityM3),
                            supplierId: tr.supplierId ?? '',
                          })
                          setTruckModal(true)
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-blue-50"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTruckTarget(tr)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Materials */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            أنواع الخامات والأصناف ({data.materials.length})
          </h3>
          <button
            type="button"
            onClick={() => {
              setMaterialForm({ name: '' })
              setMaterialModal(true)
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shrink-0"
          >
            <Plus className="w-4 h-4" />
            إضافة صنف
          </button>
        </div>
        <div className="p-4 flex flex-wrap gap-2.5">
          {data.materials.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
            >
              <span className="font-bold text-slate-800">{m.name}</span>
              <span className="text-xs text-slate-400">({m.unit})</span>
              <button
                type="button"
                onClick={() => {
                  setMaterialForm({ id: m.id, name: m.name })
                  setMaterialModal(true)
                }}
                className="p-1 text-slate-400 hover:text-brand-800"
                title="تعديل"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteMaterialTarget(m)}
                className="p-1 text-slate-400 hover:text-rose-700"
                title="حذف"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Authorized Users (read-only from public.profiles) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              المستخدمون المصرح لهم ({data.profiles.length})
            </h3>
            <p className="text-xs text-slate-500">
              إدارة إضافة أو إيقاف الحسابات تتم من لوحة Supabase Auth للحفاظ على الأمان
            </p>
          </div>
        </div>
        {/* Mobile User Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {data.profiles.map((u) => (
            <div key={u.userId} className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-brand-900 text-sm tabular-nums" dir="ltr">
                  {u.username ?? '—'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-900">
                    {ROLE_LABELS[u.role] ?? u.role}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {u.isActive ? 'نشط' : 'موقوف'}
                  </span>
                </div>
              </div>
              <div className="text-sm font-bold text-slate-800">{u.fullName}</div>
              <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                {u.email}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold">اسم المستخدم</th>
                <th className="py-2.5 px-3 text-right font-bold">الاسم</th>
                <th className="py-2.5 px-3 text-right font-bold">البريد الإلكتروني</th>
                <th className="py-2.5 px-3 text-right font-bold">الصلاحية</th>
                <th className="py-2.5 px-3 text-right font-bold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.profiles.map((u) => (
                <tr key={u.userId}>
                  <td className="py-2.5 px-3 font-extrabold text-brand-900 tabular-nums" dir="ltr">
                    {u.username ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-800">{u.fullName}</td>
                  <td className="py-2.5 px-3 text-slate-600 tabular-nums" dir="ltr">
                    {u.email}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-900">
                      {ROLE_LABELS[u.role] ?? u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {u.isActive ? 'نشط' : 'موقوف'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Truck Modal */}
      <Modal
        open={truckModal && truckForm !== null}
        title={truckForm?.id ? 'تعديل سيارة' : 'إضافة سيارة جديدة'}
        onClose={() => {
          setTruckModal(false)
          setTruckForm(null)
        }}
        maxWidthClass="max-w-lg"
      >
        {truckForm && (
          <form onSubmit={handleSaveTruck} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم البابور *</label>
                <input
                  type="text"
                  required
                  value={truckForm.plate}
                  onChange={(e) => setTruckForm({ ...truckForm, plate: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم المقطورة</label>
                <input
                  type="text"
                  value={truckForm.trailerPlate}
                  onChange={(e) => setTruckForm({ ...truckForm, trailerPlate: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم السائق</label>
                <input
                  type="text"
                  value={truckForm.driverName}
                  onChange={(e) => setTruckForm({ ...truckForm, driverName: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  التكعيب الثابت (م3) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={truckForm.capacityM3}
                  onChange={(e) => setTruckForm({ ...truckForm, capacityM3: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                صاحب العجل / المورد
              </label>
              <select
                value={truckForm.supplierId}
                onChange={(e) => setTruckForm({ ...truckForm, supplierId: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="">— غير محدد —</option>
                {owners.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setTruckModal(false)
                  setTruckForm(null)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800"
              >
                حفظ
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Material Modal */}
      <Modal
        open={materialModal && materialForm !== null}
        title={materialForm?.id ? 'تعديل صنف' : 'إضافة صنف جديد'}
        onClose={() => {
          setMaterialModal(false)
          setMaterialForm(null)
        }}
        maxWidthClass="max-w-md"
      >
        {materialForm && (
          <form onSubmit={handleSaveMaterial} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">اسم الصنف *</label>
              <input
                type="text"
                required
                value={materialForm.name}
                onChange={(e) => setMaterialForm({ ...materialForm, name: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMaterialModal(false)
                  setMaterialForm(null)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800"
              >
                حفظ
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTruckTarget !== null}
        title="حذف سيارة"
        message={
          deleteTruckTarget ? `هل أنت متأكد من حذف السيارة رقم ${deleteTruckTarget.plate}؟` : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTruckTarget) deleteTruck(deleteTruckTarget.id).catch(() => {})
        }}
        onCancel={() => setDeleteTruckTarget(null)}
      />

      <ConfirmDialog
        open={deleteMaterialTarget !== null}
        title="حذف صنف"
        message={
          deleteMaterialTarget ? `هل أنت متأكد من حذف الصنف "${deleteMaterialTarget.name}"؟` : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteMaterialTarget) deleteMaterial(deleteMaterialTarget.id).catch(() => {})
        }}
        onCancel={() => setDeleteMaterialTarget(null)}
      />
    </div>
  )
}
