import React, { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import {
  checkForDesktopUpdate,
  getAppVersion,
  installDesktopUpdate,
  isDesktopApp,
  type DesktopUpdateHandle,
} from '../lib/updater'
import type { Material, Truck, UserProfile, UserRole } from '../types'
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

interface UserFormState {
  userId?: string
  username: string
  fullName: string
  password: string
  role: UserRole
  isActive: boolean
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير النظام',
  accountant: 'محاسب',
  viewer: 'مشاهد فقط',
}

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: 'bg-indigo-50 text-indigo-800 border border-indigo-200/70',
  accountant: 'bg-blue-50 text-brand-900 border border-blue-200/70',
  viewer: 'bg-slate-100 text-slate-700 border border-slate-200',
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'كامل الصلاحيات + إدارة المستخدمين والصلاحيات',
  accountant: 'إضافة وتعديل وحذف النقلات والدفعات والكشوفات والسيارات',
  viewer: 'عرض وطباعة جميع التقارير والكشوفات فقط بدون تعديل',
}

export function Settings() {
  const { profile, refreshProfile } = useAuth()
  const {
    data,
    upsertTruck,
    deleteTruck,
    upsertMaterial,
    deleteMaterial,
    createUser,
    updateUser,
    deleteUser,
  } = useStore()

  const isAdmin = profile?.role === 'admin'
  const canWrite = profile?.role !== 'viewer'

  const [truckModal, setTruckModal] = useState(false)
  const [truckForm, setTruckForm] = useState<TruckFormState | null>(null)
  const [deleteTruckTarget, setDeleteTruckTarget] = useState<Truck | null>(null)

  const [materialModal, setMaterialModal] = useState(false)
  const [materialForm, setMaterialForm] = useState<MaterialFormState | null>(null)
  const [deleteMaterialTarget, setDeleteMaterialTarget] = useState<Material | null>(null)

  const [userModal, setUserModal] = useState(false)
  const [userForm, setUserForm] = useState<UserFormState | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [savingUser, setSavingUser] = useState(false)
  const [userError, setUserError] = useState<string | null>(null)
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null)
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserProfile | null>(null)
  const [userActionError, setUserActionError] = useState<string | null>(null)

  const desktopMode = isDesktopApp()
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [availableUpdate, setAvailableUpdate] = useState<DesktopUpdateHandle | null>(null)
  const [updateInstalling, setUpdateInstalling] = useState(false)
  const [updateProgress, setUpdateProgress] = useState<number | null>(null)
  const [updateStatus, setUpdateStatus] = useState<{
    tone: 'idle' | 'ok' | 'info' | 'error'
    text: string
  }>({ tone: 'idle', text: '' })

  useEffect(() => {
    let active = true
    void getAppVersion().then((v) => {
      if (active) setAppVersion(v)
    })
    return () => {
      active = false
    }
  }, [])

  const handleManualUpdateCheck = async () => {
    setUpdateChecking(true)
    setUpdateStatus({ tone: 'idle', text: '' })
    setAvailableUpdate(null)
    try {
      const found = await checkForDesktopUpdate()
      if (found) {
        setAvailableUpdate(found)
        setUpdateStatus({
          tone: 'info',
          text: `يتوفر تحديث جديد للبرنامج: الإصدار v${found.version}`,
        })
      } else {
        setUpdateStatus({
          tone: 'ok',
          text: `أنت تستخدم أحدث إصدار حاليًا (v${appVersion}).`,
        })
      }
    } catch (err) {
      setUpdateStatus({
        tone: 'error',
        text:
          err instanceof Error
            ? `تعذر التحقق من التحديثات: ${err.message}`
            : 'تعذر التحقق من التحديثات. تأكد من الاتصال بالإنترنت.',
      })
    } finally {
      setUpdateChecking(false)
    }
  }

  const handleManualUpdateInstall = async () => {
    if (!availableUpdate) return
    setUpdateInstalling(true)
    setUpdateProgress(0)
    setUpdateStatus({ tone: 'info', text: 'جاري تحميل وتثبيت التحديث...' })
    try {
      await installDesktopUpdate(availableUpdate, (pct) => setUpdateProgress(pct))
    } catch (err) {
      setUpdateInstalling(false)
      setUpdateProgress(null)
      setUpdateStatus({
        tone: 'error',
        text:
          err instanceof Error
            ? `تعذر تثبيت التحديث: ${err.message}`
            : 'تعذر تثبيت التحديث الآن.',
      })
    }
  }

  const owners = useMemo(
    () => data.parties.filter((p) => p.type === 'truck_owner' || p.type === 'supplier'),
    [data.parties],
  )
  const ownerMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p.name])), [data.parties])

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

  const openCreateUser = () => {
    setUserError(null)
    setShowPassword(false)
    setUserForm({
      username: '',
      fullName: '',
      password: '',
      role: 'accountant',
      isActive: true,
    })
    setUserModal(true)
  }

  const openEditUser = (u: UserProfile) => {
    setUserError(null)
    setShowPassword(false)
    setUserForm({
      userId: u.userId,
      username: u.username ?? '',
      fullName: u.fullName,
      password: '',
      role: u.role,
      isActive: u.isActive,
    })
    setUserModal(true)
  }

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userForm) return
    setUserError(null)
    setSavingUser(true)
    try {
      const normalizedUsername = userForm.username.trim().toLowerCase()
      const trimmedName = userForm.fullName.trim()
      if (userForm.userId) {
        await updateUser({
          userId: userForm.userId,
          username: normalizedUsername,
          fullName: trimmedName,
          password: userForm.password || undefined,
          role: userForm.role,
          isActive: userForm.isActive,
        })
        if (userForm.userId === profile?.userId) {
          await refreshProfile()
        }
      } else {
        await createUser({
          username: normalizedUsername,
          fullName: trimmedName,
          password: userForm.password,
          role: userForm.role,
          isActive: userForm.isActive,
        })
      }
      setUserModal(false)
      setUserForm(null)
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المستخدم.')
    } finally {
      setSavingUser(false)
    }
  }

  const handleToggleUserActive = async (u: UserProfile) => {
    setUserActionError(null)
    setTogglingUserId(u.userId)
    try {
      await updateUser({
        userId: u.userId,
        isActive: !u.isActive,
      })
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'تعذر تغيير حالة الحساب.')
    } finally {
      setTogglingUserId(null)
    }
  }

  const isEditingSelf = Boolean(userForm?.userId && userForm.userId === profile?.userId)
  const isEditingPrimaryAdmin = Boolean(userForm?.userId && userForm.username === 'admin')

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

      {/* App Version & Desktop Updates */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-brand-900 border border-blue-200/70 flex items-center justify-center shrink-0">
              {desktopMode ? <Monitor className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                إصدار البرنامج وتحديثات سطح المكتب
              </h3>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span
                  className="text-xs font-extrabold bg-brand-900 text-white px-2.5 py-0.5 rounded-full tabular-nums"
                  dir="ltr"
                >
                  v{appVersion}
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  {desktopMode ? 'برنامج ويندوز (Tauri Desktop)' : 'نسخة المتصفح (الويب)'}
                </span>
              </div>
            </div>
          </div>

          {desktopMode && (
            <div className="flex flex-wrap items-center gap-2">
              {availableUpdate ? (
                <button
                  type="button"
                  disabled={updateInstalling}
                  onClick={() => void handleManualUpdateInstall()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-extrabold disabled:opacity-60 shadow-sm"
                >
                  {updateInstalling ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {updateInstalling
                      ? `جاري التحديث${updateProgress !== null ? ` (${updateProgress}%)` : '...'}`
                      : `تحميل وتثبيت v${availableUpdate.version}`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updateChecking}
                  onClick={() => void handleManualUpdateCheck()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold disabled:opacity-60 shadow-sm"
                >
                  <RefreshCw className={`w-4 h-4 ${updateChecking ? 'animate-spin' : ''}`} />
                  <span>{updateChecking ? 'جاري الفحص...' : 'التحقق من التحديثات الآن'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {desktopMode && updateInstalling && (
          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
            <div
              className={`h-full bg-gradient-to-l from-emerald-700 to-emerald-400 transition-all duration-200 ${
                updateProgress === null ? 'w-1/2 animate-pulse' : ''
              }`}
              style={updateProgress !== null ? { width: `${updateProgress}%` } : undefined}
            />
          </div>
        )}

        {updateStatus.text && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold ${
              updateStatus.tone === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : updateStatus.tone === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-blue-50 border-blue-200 text-brand-900'
            }`}
          >
            {updateStatus.tone === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{updateStatus.text}</span>
          </div>
        )}

        {!desktopMode && (
          <p className="text-xs text-slate-500">
            تعمل نسخة المتصفح تلقائيًا بأحدث إصدار منشور. عند تشغيل برنامج الويندوز (.exe) يمكنك
            التحقق من التحديثات وتثبيتها مباشرة من هنا أو عبر الإشعار التلقائي.
          </p>
        )}
      </div>

      {/* Company Info (read-only) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-base font-bold text-slate-900">بيانات الشركة (تظهر في الطباعة)</h3>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
            <Lock className="w-3.5 h-3.5" />
            للعرض فقط
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <div className="text-xs font-bold text-slate-600 mb-1">اسم الشركة</div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800">
              {data.company.name}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-600 mb-1">اسم المالك / المسؤول</div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800">
              {data.company.owner}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-600 mb-1">أرقام التليفون</div>
            <div
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 tabular-nums text-right"
              dir="ltr"
            >
              {data.company.phones}
            </div>
          </div>
        </div>
      </div>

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
          {canWrite && (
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
          )}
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
                {canWrite && (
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
                )}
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
                {canWrite && (
                  <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">إجراءات</th>
                )}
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
                  {canWrite && (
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
                  )}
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
          {canWrite && (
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
          )}
        </div>
        <div className="p-4 flex flex-wrap gap-2.5">
          {data.materials.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
            >
              <span className="font-bold text-slate-800">{m.name}</span>
              <span className="text-xs text-slate-400">({m.unit})</span>
              {canWrite && (
                <>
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
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* User Management & Permissions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                إدارة المستخدمين والصلاحيات ({data.profiles.length})
              </h3>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? 'إضافة وتعديل وإيقاف وحذف حسابات المستخدمين وتحديد صلاحية كل مستخدم'
                  : 'إدارة حسابات المستخدمين متاحة لمدير النظام فقط'}
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              إضافة مستخدم
            </button>
          )}
        </div>

        {userActionError && (
          <div className="mx-4 mt-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5">
            {userActionError}
          </div>
        )}

        {/* Mobile User Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {data.profiles.map((u) => {
            const isSelf = u.userId === profile?.userId
            const isPrimaryAdmin = u.username === 'admin'
            const isLocked = isSelf || isPrimaryAdmin
            const lockReason = isSelf
              ? 'لا يمكن إيقاف أو حذف حسابك الحالي'
              : 'لا يمكن إيقاف أو حذف حساب المدير الرئيسي'
            return (
              <div key={u.userId} className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-brand-900 text-sm tabular-nums" dir="ltr">
                        {u.username ?? '—'}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          أنت
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-800 mt-0.5">{u.fullName}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ROLE_BADGE_CLASSES[u.role]}`}>
                      {ROLE_LABELS[u.role]}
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
                {isAdmin && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditUser(u)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-brand-800 border border-slate-200 text-xs font-bold"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      تعديل
                    </button>
                    <button
                      type="button"
                      disabled={isLocked || togglingUserId === u.userId}
                      onClick={() => handleToggleUserActive(u)}
                      title={isLocked ? lockReason : u.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed ${
                        u.isActive
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {u.isActive ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          {togglingUserId === u.userId ? '...' : 'إيقاف'}
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          {togglingUserId === u.userId ? '...' : 'تفعيل'}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => setDeleteUserTarget(u)}
                      title={isLocked ? lockReason : 'حذف المستخدم'}
                      className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold">اسم المستخدم</th>
                <th className="py-2.5 px-3 text-right font-bold">الاسم</th>
                <th className="py-2.5 px-3 text-right font-bold">الصلاحية</th>
                <th className="py-2.5 px-3 text-right font-bold">الحالة</th>
                {isAdmin && (
                  <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">إجراءات</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.profiles.map((u) => {
                const isSelf = u.userId === profile?.userId
                const isPrimaryAdmin = u.username === 'admin'
                const isLocked = isSelf || isPrimaryAdmin
                const lockReason = isSelf
                  ? 'لا يمكن إيقاف أو حذف حسابك الحالي'
                  : 'لا يمكن إيقاف أو حذف حساب المدير الرئيسي'
                return (
                  <tr key={u.userId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-extrabold text-brand-900 tabular-nums" dir="ltr">
                          {u.username ?? '—'}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            أنت
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">{u.fullName}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${ROLE_BADGE_CLASSES[u.role]}`}>
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.isActive ? 'نشط' : 'موقوف'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            title="تعديل المستخدم"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-blue-50"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isLocked || togglingUserId === u.userId}
                            onClick={() => handleToggleUserActive(u)}
                            title={isLocked ? lockReason : u.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                            className={`p-1.5 rounded-lg disabled:opacity-35 disabled:cursor-not-allowed ${
                              u.isActive
                                ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50'
                                : 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
                            }`}
                          >
                            {u.isActive ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => setDeleteUserTarget(u)}
                            title={isLocked ? lockReason : 'حذف المستخدم'}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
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

      {/* User Modal */}
      <Modal
        open={userModal && userForm !== null}
        title={userForm?.userId ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد'}
        onClose={() => {
          if (savingUser) return
          setUserModal(false)
          setUserForm(null)
          setUserError(null)
        }}
        maxWidthClass="max-w-lg"
      >
        {userForm && (
          <form onSubmit={handleSaveUser} className="space-y-3.5">
            {userError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5">
                {userError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل *</label>
              <input
                type="text"
                required
                minLength={2}
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                placeholder="مثال: أحمد محمد"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المستخدم *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  disabled={isEditingPrimaryAdmin}
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  placeholder="ahmed.ali"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-left tabular-nums disabled:bg-slate-100 disabled:text-slate-500 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {isEditingPrimaryAdmin
                    ? 'لا يمكن تغيير اسم المدير الرئيسي (admin)'
                    : 'حروف إنجليزية صغيرة أو أرقام أو (._-)'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {userForm.userId ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!userForm.userId}
                    minLength={6}
                    dir="ltr"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder={userForm.userId ? 'اتركها فارغة بدون تغيير' : '6 أحرف على الأقل'}
                    className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm text-left focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">الصلاحية *</label>
              <div className="grid grid-cols-1 gap-2">
                {(['admin', 'accountant', 'viewer'] as UserRole[]).map((roleOption) => {
                  const selected = userForm.role === roleOption
                  return (
                    <label
                      key={roleOption}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition-colors ${
                        isEditingSelf ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                      } ${
                        selected
                          ? 'border-brand-600 bg-blue-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="user-role"
                        value={roleOption}
                        disabled={isEditingSelf}
                        checked={selected}
                        onChange={() => setUserForm({ ...userForm, role: roleOption })}
                        className="mt-0.5 accent-brand-900"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                          {ROLE_LABELS[roleOption]}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {ROLE_DESCRIPTIONS[roleOption]}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
              {isEditingSelf && (
                <p className="text-[11px] text-amber-700 mt-1">
                  لا يمكن تخفيض صلاحية حسابك الحالي لحماية النظام من فقدان الإدارة.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">حالة الحساب</label>
              <select
                value={userForm.isActive ? 'active' : 'suspended'}
                disabled={isEditingSelf}
                onChange={(e) =>
                  setUserForm({ ...userForm, isActive: e.target.value === 'active' })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="active">نشط (يمكنه تسجيل الدخول)</option>
                <option value="suspended">موقوف (ممنوع من الدخول)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingUser}
                onClick={() => {
                  setUserModal(false)
                  setUserForm(null)
                  setUserError(null)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingUser}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800 disabled:opacity-60"
              >
                {savingUser ? 'جاري الحفظ...' : userForm.userId ? 'حفظ التعديلات' : 'إضافة المستخدم'}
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

      <ConfirmDialog
        open={deleteUserTarget !== null}
        title="حذف مستخدم"
        message={
          deleteUserTarget
            ? `هل أنت متأكد من حذف المستخدم "${deleteUserTarget.fullName}" (${deleteUserTarget.username ?? deleteUserTarget.email}) نهائياً؟`
            : ''
        }
        confirmLabel="حذف نهائي"
        danger
        onConfirm={() => {
          if (deleteUserTarget) {
            setUserActionError(null)
            deleteUser(deleteUserTarget.userId).catch((err) => {
              setUserActionError(err instanceof Error ? err.message : 'تعذر حذف المستخدم.')
            })
          }
        }}
        onCancel={() => setDeleteUserTarget(null)}
      />
    </div>
  )
}
