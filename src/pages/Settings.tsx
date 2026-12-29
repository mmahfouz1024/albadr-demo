import React, { useMemo, useState } from 'react'
import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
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

export function Settings() {
  const {
    data,
    updateCompany,
    upsertTruck,
    deleteTruck,
    upsertMaterial,
    deleteMaterial,
    resetDemo,
  } = useStore()

  // Company form
  const [companyName, setCompanyName] = useState(data.company.name)
  const [companyOwner, setCompanyOwner] = useState(data.company.owner)
  const [companyPhones, setCompanyPhones] = useState(data.company.phones)
  const [savedFlag, setSavedFlag] = useState(false)

  // Trucks modal
  const [truckModal, setTruckModal] = useState(false)
  const [truckForm, setTruckForm] = useState<TruckFormState | null>(null)
  const [deleteTruckTarget, setDeleteTruckTarget] = useState<Truck | null>(null)

  // Materials modal
  const [materialModal, setMaterialModal] = useState(false)
  const [materialForm, setMaterialForm] = useState<MaterialFormState | null>(null)
  const [deleteMaterialTarget, setDeleteMaterialTarget] = useState<Material | null>(null)

  // Reset confirm
  const [resetOpen, setResetOpen] = useState(false)

  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )
  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers])

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault()
    updateCompany({
      name: companyName.trim(),
      owner: companyOwner.trim(),
      phones: companyPhones.trim(),
    })
    setSavedFlag(true)
    setTimeout(() => setSavedFlag(false), 2000)
  }

  const handleSaveTruck = (e: React.FormEvent) => {
    e.preventDefault()
    if (!truckForm) return
    upsertTruck({
      id: truckForm.id ?? makeId(),
      plate: truckForm.plate.trim(),
      trailerPlate: truckForm.trailerPlate.trim() || undefined,
      driverName: truckForm.driverName.trim() || undefined,
      capacityM3: Number(truckForm.capacityM3) || 0,
      supplierId: truckForm.supplierId || undefined,
    })
    setTruckModal(false)
    setTruckForm(null)
  }

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault()
    if (!materialForm) return
    upsertMaterial({
      id: materialForm.id ?? makeId(),
      name: materialForm.name.trim(),
      unit: 'م3',
    })
    setMaterialModal(false)
    setMaterialForm(null)
  }

  const handleReset = () => {
    resetDemo()
    setCompanyName('شركة البدر للتوريدات')
    setCompanyOwner('جمعة فرحات السرحاني')
    setCompanyPhones('01001263271 - 01207460891')
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
          الإعدادات والبيانات الأساسية
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          بيانات الشركة والسيارات والتكعيب الثابت وأنواع الخامات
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
              تم الحفظ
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
            className="px-5 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800"
          >
            حفظ بيانات الشركة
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
              عند اختيار السيارة في النقلة يتم ملء التكعيب والمورد تلقائياً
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
                supplierId: suppliers[0]?.id ?? '',
              })
              setTruckModal(true)
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shrink-0"
          >
            <Plus className="w-4 h-4" />
            إضافة سيارة
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">باور</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">مقطورة</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">السائق</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">التكعيب (م3)</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                  المورد / شركة النقل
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
                    {tr.supplierId ? (supplierMap.get(tr.supplierId) ?? '—') : '—'}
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

      {/* Reset Demo */}
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-rose-900">إعادة البيانات التجريبية</h3>
          <p className="text-xs sm:text-sm text-rose-700 mt-0.5">
            سيتم مسح أي تعديلات قمت بها وإرجاع بيانات العرض الأصلية (أجياد والفرسان).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
          إعادة البيانات التجريبية
        </button>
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
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم الباور *</label>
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
              <label className="block text-xs font-bold text-slate-700 mb-1">المورد التابع له</label>
              <select
                value={truckForm.supplierId}
                onChange={(e) => setTruckForm({ ...truckForm, supplierId: e.target.value })}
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
          if (deleteTruckTarget) deleteTruck(deleteTruckTarget.id)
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
          if (deleteMaterialTarget) deleteMaterial(deleteMaterialTarget.id)
        }}
        onCancel={() => setDeleteMaterialTarget(null)}
      />

      <ConfirmDialog
        open={resetOpen}
        title="إعادة البيانات التجريبية"
        message="هل أنت متأكد؟ سيتم حذف كل التعديلات المحلية وإعادة البيانات التجريبية الأصلية."
        confirmLabel="إعادة التعيين"
        danger
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  )
}
