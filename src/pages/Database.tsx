import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database as DatabaseIcon,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import {
  cleanupDbData,
  exportDbBackup,
  fetchDbStats,
  formatBytes,
  restoreDbBackup,
} from '../lib/dbAdmin'
import { exportCsv } from '../lib/exportCsv'
import { formatDate, formatMoney } from '../lib/format'
import { calcTruckStatementSummary } from '../lib/calc'
import type { DbBackupPayload, DbCleanupScope, DbStats } from '../types'
import { Modal } from '../components/Modal'

const OPERATIONAL_TABLES = [
  'parties',
  'materials',
  'trucks',
  'trips',
  'payments',
  'truck_statements',
  'truck_statement_rows',
  'truck_statement_custodies',
] as const

const TABLE_LABELS: Record<string, string> = {
  trips: 'سجل النقلات والبونات',
  truck_statements: 'كشوفات أصحاب العجل',
  truck_statement_rows: 'سطور كشوفات العجل',
  truck_statement_custodies: 'عُهد كشوفات العجل',
  crusher_statements: 'كشوفات الكسّارات والمحاجر',
  crusher_statement_rows: 'إيصالات الكسّارات والمحاجر',
  payments: 'الدفعات والعُهد',
  parties: 'الجهات والأرصدة',
  trucks: 'السيارات والتكعيب',
  materials: 'الخامات والأصناف',
  profiles: 'المستخدمون',
  company_settings: 'بيانات الشركة',
}

const PARTY_TYPE_LABELS: Record<string, string> = {
  customer: 'عميل / شركة',
  supplier: 'مورد / محجر',
  truck_owner: 'صاحب عجل',
}

const PAYMENT_KIND_LABELS: Record<string, string> = {
  payment: 'دفعة حساب',
  custody: 'عُهدة',
  discount: 'خصم',
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'مدير النظام',
  accountant: 'محاسب',
  viewer: 'مشاهد فقط',
}

type ExplorerTableKey =
  | 'trips'
  | 'truck_statements'
  | 'payments'
  | 'parties'
  | 'trucks'
  | 'materials'
  | 'profiles'

const EXPLORER_TABS: Array<{ key: ExplorerTableKey; label: string }> = [
  { key: 'trips', label: 'النقلات' },
  { key: 'truck_statements', label: 'كشوفات العجل' },
  { key: 'payments', label: 'الدفعات' },
  { key: 'parties', label: 'الجهات' },
  { key: 'trucks', label: 'السيارات' },
  { key: 'materials', label: 'الخامات' },
  { key: 'profiles', label: 'المستخدمون' },
]

const CLEANUP_OPTIONS: Array<{
  scope: DbCleanupScope
  title: string
  description: string
  buttonLabel: string
  highlight?: boolean
}> = [
  {
    scope: 'trips',
    title: 'حذف سجل النقلات فقط',
    description: 'يمسح جميع بونات النقلات ويعيد عدّادها، مع بقاء الجهات والسيارات والدفعات والكشوفات.',
    buttonLabel: 'تنظيف النقلات',
  },
  {
    scope: 'payments',
    title: 'حذف الدفعات والعُهد فقط',
    description: 'يمسح جميع حركات الدفعات والعُهد والخصومات ويعيد ترقيمها.',
    buttonLabel: 'تنظيف الدفعات',
  },
  {
    scope: 'truck_statements',
    title: 'حذف كشوفات أصحاب العجل فقط',
    description: 'يمسح جميع الكشوفات المجمّعة وسطورها وعُهدها ويعيد ترقيم الكشف إلى 1867.',
    buttonLabel: 'تنظيف الكشوفات',
  },
  {
    scope: 'transactions',
    title: 'تصفير جميع الحركات والبدء من جديد',
    description:
      'يمسح النقلات والدفعات وكشوفات أصحاب العجل بالكامل، مع الحفاظ على الجهات والسيارات والخامات والمستخدمين وبيانات الشركة.',
    buttonLabel: 'تصفير جميع الحركات',
    highlight: true,
  },
]

const PAGE_SIZE = 20

function buildTimestamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

function normalizeArabic(value: string): string {
  return value.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا')
}

export function Database() {
  const { profile } = useAuth()
  const { data, refreshAll } = useStore()
  const isAdmin = profile?.role === 'admin'

  const [stats, setStats] = useState<DbStats | null>(null)
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [statsError, setStatsError] = useState<string | null>(null)

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [exportingJson, setExportingJson] = useState(false)

  // Restore state
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingBackup, setPendingBackup] = useState<{ filename: string; payload: DbBackupPayload } | null>(null)
  const [restoreConfirmText, setRestoreConfirmText] = useState('')
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)

  // Explorer state
  const [activeTable, setActiveTable] = useState<ExplorerTableKey>('trips')
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)

  // Cleanup state
  const [cleanupScope, setCleanupScope] = useState<DbCleanupScope | null>(null)
  const [cleanupConfirmText, setCleanupConfirmText] = useState('')
  const [cleanupError, setCleanupError] = useState<string | null>(null)
  const [resetOpeningBalances, setResetOpeningBalances] = useState(false)
  const [cleaning, setCleaning] = useState(false)

  const loadStats = useCallback(async () => {
    if (!isAdmin) return
    setStatsLoading(true)
    setStatsError(null)
    try {
      const res = await fetchDbStats()
      setStats(res.stats)
      setLatencyMs(res.latencyMs)
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'تعذر فحص حالة قاعدة البيانات.')
    } finally {
      setStatsLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p.name])), [data.parties])
  const materialMap = useMemo(() => new Map(data.materials.map((m) => [m.id, m.name])), [data.materials])
  const truckMap = useMemo(() => new Map(data.trucks.map((t) => [t.id, t])), [data.trucks])

  const totalDbRecords = useMemo(
    () => (stats ? stats.tables.reduce((s, t) => s + t.rowCount, 0) : 0),
    [stats],
  )

  const handleExportFullJson = async () => {
    setNotice(null)
    setExportingJson(true)
    try {
      const backup = await exportDbBackup()
      const filename = `albadr-backup-${buildTimestamp()}.json`
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      const totalExported = OPERATIONAL_TABLES.reduce((sum, t) => sum + (backup.counts[t] ?? 0), 0)
      setNotice({
        type: 'success',
        text: `تم تحميل النسخة الاحتياطية الكاملة بنجاح (${filename}) — إجمالي ${totalExported} سجل تشغيلي.`,
      })
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تصدير النسخة الاحتياطية.',
      })
    } finally {
      setExportingJson(false)
    }
  }

  const getTableExportData = useCallback(
    (key: ExplorerTableKey): { headers: string[]; rows: Array<Array<string | number>> } => {
      switch (key) {
        case 'trips':
          return {
            headers: ['التاريخ', 'رقم البون', 'العميل', 'المورد', 'البابور / المقطورة', 'الخامة', 'الموقع', 'التكعيب', 'الخصم', 'سعر البيع', 'سعر الشراء'],
            rows: data.trips.map((t) => {
              const tr = truckMap.get(t.truckId)
              const plate = tr ? `${tr.plate}${tr.trailerPlate ? ` / ${tr.trailerPlate}` : ''}` : '—'
              return [
                t.date,
                t.voucherNo,
                partyMap.get(t.customerId) ?? '—',
                t.supplierId ? (partyMap.get(t.supplierId) ?? '—') : '—',
                plate,
                materialMap.get(t.materialId) ?? '—',
                t.location,
                t.cubic,
                t.discount,
                t.salePrice,
                t.purchasePrice,
              ]
            }),
          }
        case 'truck_statements':
          return {
            headers: ['رقم الكشف', 'التاريخ', 'صاحب العجل', 'من', 'إلى', 'الإجمالي المستحق', 'رصيد سابق', 'عُهدة مخصومة', 'دفعة', 'المتبقي', 'الحالة'],
            rows: data.truckStatements.map((s) => {
              const sum = calcTruckStatementSummary(s)
              return [
                s.statementNo,
                s.issueDate,
                partyMap.get(s.partyId) ?? '—',
                s.periodFrom,
                s.periodTo,
                sum.dueTotal,
                s.previousBalance,
                s.custodyDeduction,
                s.paymentOnAccount,
                sum.remaining,
                s.status === 'settled' ? 'مسدّد' : 'مفتوح',
              ]
            }),
          }
        case 'payments':
          return {
            headers: ['التاريخ', 'الجهة', 'النوع', 'المبلغ', 'طريقة الدفع', 'ملاحظات'],
            rows: data.payments.map((p) => [
              p.date,
              partyMap.get(p.partyId) ?? '—',
              PAYMENT_KIND_LABELS[p.kind] ?? p.kind,
              p.amount,
              p.method,
              p.notes ?? '',
            ]),
          }
        case 'parties':
          return {
            headers: ['الاسم', 'التصنيف', 'الهاتف', 'رصيد افتتاحي', 'ملاحظات'],
            rows: data.parties.map((p) => [
              p.name,
              PARTY_TYPE_LABELS[p.type] ?? p.type,
              p.phone ?? '',
              p.openingBalance,
              p.notes ?? '',
            ]),
          }
        case 'trucks':
          return {
            headers: ['بابور', 'مقطورة', 'السائق', 'التكعيب (م3)', 'صاحب العجل / المورد'],
            rows: data.trucks.map((tr) => [
              tr.plate,
              tr.trailerPlate ?? '',
              tr.driverName ?? '',
              tr.capacityM3,
              tr.supplierId ? (partyMap.get(tr.supplierId) ?? '—') : '—',
            ]),
          }
        case 'materials':
          return {
            headers: ['اسم الصنف', 'الوحدة'],
            rows: data.materials.map((m) => [m.name, m.unit]),
          }
        case 'profiles':
          return {
            headers: ['اسم المستخدم', 'الاسم الكامل', 'البريد الإلكتروني', 'الصلاحية', 'الحالة'],
            rows: data.profiles.map((u) => [
              u.username ?? '—',
              u.fullName,
              u.email,
              ROLE_LABELS[u.role] ?? u.role,
              u.isActive ? 'نشط' : 'موقوف',
            ]),
          }
      }
    },
    [data, partyMap, materialMap, truckMap],
  )

  const handleQuickCsv = (key: ExplorerTableKey) => {
    const { headers, rows } = getTableExportData(key)
    exportCsv(`albadr-${key}-${buildTimestamp()}`, headers, rows)
  }

  const handlePickBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setNotice(null)
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as Partial<DbBackupPayload>
      if (parsed.schemaVersion !== 1 || parsed.app !== 'albadr-system' || !parsed.tables || typeof parsed.tables !== 'object') {
        throw new Error('هذا الملف ليس نسخة احتياطية صالحة ومتوافقة مع نظام البدر.')
      }
      for (const tbl of OPERATIONAL_TABLES) {
        if (!Array.isArray(parsed.tables[tbl])) {
          throw new Error(`الملف ناقص: الجدول (${TABLE_LABELS[tbl] ?? tbl}) غير موجود أو تالف.`)
        }
      }
      setRestoreConfirmText('')
      setRestoreError(null)
      setPendingBackup({ filename: file.name, payload: parsed as DbBackupPayload })
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر قراءة ملف النسخة الاحتياطية.',
      })
    }
  }

  const isRestoreConfirmed = normalizeArabic(restoreConfirmText) === normalizeArabic('استعادة')
  const isCleanupConfirmed = normalizeArabic(cleanupConfirmText) === normalizeArabic('تأكيد الحذف')

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingBackup || !isRestoreConfirmed) return
    setRestoring(true)
    setRestoreError(null)
    setNotice(null)
    try {
      await restoreDbBackup(pendingBackup.payload, restoreConfirmText.trim())
      setPendingBackup(null)
      setRestoreConfirmText('')
      setRestoreError(null)
      await Promise.all([refreshAll(), loadStats()])
      setNotice({
        type: 'success',
        text: 'تمت استعادة النسخة الاحتياطية بالكامل بنجاح وتحديث جميع البيانات.',
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشلت عملية الاستعادة، لم تتغير بياناتك.'
      setRestoreError(msg)
      setNotice({ type: 'error', text: msg })
    } finally {
      setRestoring(false)
    }
  }

  const handleConfirmCleanup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cleanupScope || !isCleanupConfirmed) return
    setCleaning(true)
    setCleanupError(null)
    setNotice(null)
    try {
      const res = await cleanupDbData(
        cleanupScope,
        cleanupConfirmText.trim(),
        cleanupScope === 'transactions' && resetOpeningBalances,
      )
      setCleanupScope(null)
      setCleanupConfirmText('')
      setCleanupError(null)
      setResetOpeningBalances(false)
      await Promise.all([refreshAll(), loadStats()])
      const totalDeleted = Object.values(res.deleted).reduce((s, n) => s + Number(n || 0), 0)
      setNotice({
        type: 'success',
        text: `تم تنفيذ عملية التنظيف بنجاح (تم حذف ${totalDeleted} سجل${res.openingBalancesReset > 0 ? ` وتصفير رصيد ${res.openingBalancesReset} جهة` : ''}).`,
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنفيذ عملية التنظيف.'
      setCleanupError(msg)
      setNotice({ type: 'error', text: msg })
    } finally {
      setCleaning(false)
    }
  }

  const explorerData = useMemo(() => getTableExportData(activeTable), [getTableExportData, activeTable])

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return explorerData.rows
    return explorerData.rows.filter((row) =>
      row.some((cell) => String(cell ?? '').toLowerCase().includes(q)),
    )
  }, [explorerData.rows, searchTerm])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredRows.slice(start, start + PAGE_SIZE)
  }, [filteredRows, safePage])

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">
            إدارة قاعدة البيانات متاحة لمدير النظام فقط
          </h2>
          <p className="text-sm text-slate-500">
            هذه الصفحة تحتوي على أدوات النسخ الاحتياطي والاستعادة وصيانة البيانات المحمية بصلاحيات الإدارة العليا.
          </p>
          <Link
            to="/home"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-sm font-bold"
          >
            <ArrowRight className="w-4 h-4" />
            العودة إلى الرئيسية
          </Link>
        </div>
      </div>
    )
  }

  const activeCleanupMeta = CLEANUP_OPTIONS.find((c) => c.scope === cleanupScope)

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
              إدارة قاعدة البيانات
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200/70">
              للمدير فقط
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            مراقبة حالة Supabase PostgreSQL، النسخ الاحتياطي والاستعادة، استعراض الجداول، وصيانة البيانات
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={statsLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${statsLoading ? 'animate-spin' : ''}`} />
          <span>{statsLoading ? 'جاري الفحص...' : 'فحص الاتصال وتحديث'}</span>
        </button>
      </div>

      {/* Global Notice */}
      {notice && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Section 1: DB Status & Health */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-brand-900" />
            <h3 className="text-base font-bold text-slate-900">حالة قاعدة البيانات والاتصال</h3>
          </div>
          {statsError ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              خطأ في الاتصال
            </span>
          ) : stats ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              متصل • نشط
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
              جاري الفحص...
            </span>
          )}
        </div>

        {statsError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5">
            {statsError}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <DatabaseIcon className="w-3.5 h-3.5 text-brand-800" />
              إصدار المحرك
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums mt-1" dir="ltr">
              {stats ? `PostgreSQL ${stats.serverVersion}` : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <HardDrive className="w-3.5 h-3.5 text-cyan-700" />
              حجم قاعدة البيانات
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums mt-1">
              {stats ? formatBytes(stats.databaseSizeBytes) : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              زمن الاستجابة
            </div>
            <div className="text-base sm:text-lg font-extrabold text-emerald-700 tabular-nums mt-1" dir="ltr">
              {latencyMs !== null ? `${latencyMs} ms` : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Table2 className="w-3.5 h-3.5 text-indigo-700" />
              إجمالي السجلات
            </div>
            <div className="text-base sm:text-lg font-extrabold text-brand-900 tabular-nums mt-1">
              {stats ? totalDbRecords.toLocaleString('en-US') : '—'}
            </div>
          </div>
        </div>

        {/* Per-table counts grid */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {stats.tables.map((t) => (
              <div
                key={t.name}
                className="rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-300 transition-colors"
              >
                <div className="text-xs font-bold text-slate-800 truncate">
                  {TABLE_LABELS[t.name] ?? t.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5" dir="ltr">
                  {t.name}
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-2">
                  <span className="text-lg font-extrabold text-brand-900 tabular-nums">
                    {t.rowCount.toLocaleString('en-US')}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                    {formatBytes(t.sizeBytes)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Backup & Restore */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Export Backup */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">تصدير نسخة احتياطية كاملة</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يحفظ جميع الجداول التشغيلية وبيانات الشركة في ملف JSON واحد قابل للاستعادة لاحقاً.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleExportFullJson()}
            disabled={exportingJson}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{exportingJson ? 'جاري تجهيز النسخة الاحتياطية...' : 'تحميل نسخة احتياطية كاملة (JSON)'}</span>
          </button>

          <div className="pt-2 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-brand-800" />
              تصدير سريع لكل جدول (CSV / Excel):
            </div>
            <div className="flex flex-wrap gap-2">
              {EXPLORER_TABS.filter((t) => t.key !== 'profiles').map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleQuickCsv(t.key)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-xs font-bold text-slate-700 hover:text-brand-900 transition-colors"
                >
                  <Download className="w-3 h-3" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Restore Backup */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-brand-900 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">استعادة نسخة احتياطية</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                اختر ملف JSON تم تصديره من نظام البدر لاستعادة الجداول التشغيلية في عملية ذرّية واحدة (لا تمس المستخدمين أو بيانات الشركة).
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handlePickBackupFile(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex-1 min-h-[108px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-brand-600 bg-slate-50 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 p-4 text-center"
          >
            <Upload className="w-6 h-6 text-brand-800" />
            <span className="text-sm font-bold text-slate-800">اختر ملف النسخة الاحتياطية (.json)</span>
            <span className="text-[11px] text-slate-500">
              سيتم فحص الملف وعرض معاينة بعدد السجلات قبل تأكيد الاستعادة
            </span>
          </button>
        </div>
      </section>

      {/* Section 3: Interactive Table Explorer */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Table2 className="w-5 h-5 text-brand-900" />
              <h3 className="text-base font-bold text-slate-900">مستعرض بيانات الجداول</h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">
                {filteredRows.length} سجل
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  `albadr-${activeTable}-filtered-${buildTimestamp()}`,
                  explorerData.headers,
                  filteredRows,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-brand-900 text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير المعروض CSV
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EXPLORER_TABS.map((tab) => {
              const active = activeTable === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTable(tab.key)
                    setPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    active
                      ? 'bg-brand-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
              placeholder="ابحث داخل الجدول المعروض..."
              className="w-full border border-slate-300 rounded-xl pr-9 pl-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {pagedRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">لا توجد سجلات مطابقة للبحث.</div>
          ) : (
            pagedRows.map((row, idx) => (
              <div key={idx} className="p-3.5 space-y-1.5">
                {explorerData.headers.map((header, cIdx) => {
                  const raw = row[cIdx]
                  const display =
                    header === 'التاريخ' || header === 'من' || header === 'إلى'
                      ? formatDate(String(raw ?? ''))
                      : typeof raw === 'number' &&
                          (header.includes('سعر') ||
                            header.includes('مبلغ') ||
                            header.includes('إجمالي') ||
                            header.includes('متبقي') ||
                            header.includes('رصيد') ||
                            header.includes('دفعة') ||
                            header.includes('مخصومة'))
                        ? formatMoney(raw)
                        : String(raw ?? '—')
                  return (
                    <div key={header} className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-slate-500 font-semibold shrink-0">{header}</span>
                      <span className="text-slate-800 font-bold text-left break-all tabular-nums">
                        {display || '—'}
                      </span>
                    </div>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Desktop table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                {explorerData.headers.map((h) => (
                  <th key={h} className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={explorerData.headers.length}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    لا توجد سجلات مطابقة للبحث.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => {
                      const header = explorerData.headers[cIdx]
                      const display =
                        header === 'التاريخ' || header === 'من' || header === 'إلى'
                          ? formatDate(String(cell ?? ''))
                          : typeof cell === 'number' &&
                              (header.includes('سعر') ||
                                header.includes('مبلغ') ||
                                header.includes('إجمالي') ||
                                header.includes('متبقي') ||
                                header.includes('رصيد') ||
                                header.includes('دفعة') ||
                                header.includes('مخصومة'))
                            ? formatMoney(cell)
                            : String(cell ?? '—')
                      return (
                        <td
                          key={cIdx}
                          className="py-2 px-3 whitespace-nowrap text-slate-700 tabular-nums"
                        >
                          {display || '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredRows.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
            <span>
              صفحة {safePage} من {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                السابق
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                التالي
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 4: Danger Zone — Cleanup & Reset */}
      <section className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 bg-rose-50/80 border-b border-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <h3 className="text-base font-bold text-rose-900">صيانة وتنظيف البيانات (منطقة خطرة)</h3>
            <p className="text-xs text-rose-700">
              يُنصح بشدة بتحميل نسخة احتياطية كاملة (JSON) قبل تنفيذ أي عملية حذف أو تصفير.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CLEANUP_OPTIONS.map((opt) => (
            <div
              key={opt.scope}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                opt.highlight
                  ? 'border-rose-300 bg-rose-50/50'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">{opt.title}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{opt.description}</p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCleanupConfirmText('')
                    setCleanupError(null)
                    setResetOpeningBalances(false)
                    setCleanupScope(opt.scope)
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    opt.highlight
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {opt.buttonLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Restore Preview & Confirmation Modal */}
      <Modal
        open={pendingBackup !== null}
        title="تأكيد استعادة النسخة الاحتياطية"
        onClose={() => {
          if (restoring) return
          setPendingBackup(null)
          setRestoreConfirmText('')
          setRestoreError(null)
        }}
        maxWidthClass="max-w-lg"
      >
        {pendingBackup && (
          <form onSubmit={handleConfirmRestore} className="space-y-4">
            {restoreError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{restoreError}</span>
              </div>
            )}
            <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm p-3 leading-relaxed">
              <strong>تنبيه هام:</strong> سيتم استبدال البيانات التشغيلية الحالية بالكامل بمحتوى الملف{' '}
              <span className="font-mono font-bold" dir="ltr">
                {pendingBackup.filename}
              </span>
              . حسابات المستخدمين وبيانات الشركة لن تتأثر.
            </div>

            <div className="text-xs text-slate-500">
              تاريخ التصدير:{' '}
              <span className="font-bold text-slate-800 tabular-nums" dir="ltr">
                {pendingBackup.payload.exportedAt
                  ? new Date(pendingBackup.payload.exportedAt).toLocaleString('ar-EG')
                  : 'غير محدد'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="grid grid-cols-2 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                <span>الجدول</span>
                <span className="text-left">عدد السجلات بالملف</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                {OPERATIONAL_TABLES.map((tbl) => (
                  <div key={tbl} className="grid grid-cols-2 px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-700">{TABLE_LABELS[tbl] ?? tbl}</span>
                    <span className="text-left font-extrabold text-brand-900 tabular-nums">
                      {(pendingBackup.payload.tables[tbl]?.length ?? 0).toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                اكتب كلمة <span className="text-brand-900 font-extrabold">استعادة</span> للتأكيد:
              </label>
              <input
                type="text"
                value={restoreConfirmText}
                onChange={(e) => setRestoreConfirmText(e.target.value)}
                placeholder="استعادة"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={restoring}
                onClick={() => {
                  setPendingBackup(null)
                  setRestoreConfirmText('')
                  setRestoreError(null)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={restoring || !isRestoreConfirmed}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-brand-900 hover:bg-brand-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {restoring ? 'جاري الاستعادة...' : 'تأكيد الاستعادة'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cleanup Confirmation Modal */}
      <Modal
        open={cleanupScope !== null && activeCleanupMeta !== undefined}
        title={activeCleanupMeta?.title ?? 'تنظيف البيانات'}
        onClose={() => {
          if (cleaning) return
          setCleanupScope(null)
          setCleanupConfirmText('')
          setCleanupError(null)
          setResetOpeningBalances(false)
        }}
        maxWidthClass="max-w-md"
      >
        {activeCleanupMeta && (
          <form onSubmit={handleConfirmCleanup} className="space-y-4">
            {cleanupError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cleanupError}</span>
              </div>
            )}
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm p-3 leading-relaxed">
              <strong>تحذير:</strong> {activeCleanupMeta.description} لا يمكن التراجع عن هذه العملية إلا من خلال نسخة احتياطية محفوظة مسبقاً.
            </div>

            {cleanupScope === 'transactions' && (
              <label className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetOpeningBalances}
                  onChange={(e) => setResetOpeningBalances(e.target.checked)}
                  className="accent-rose-600 w-4 h-4"
                />
                <span>تصفير الأرصدة الافتتاحية للجهات أيضاً</span>
              </label>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                اكتب عبارة <span className="text-rose-700 font-extrabold">تأكيد الحذف</span> للمتابعة:
              </label>
              <input
                type="text"
                value={cleanupConfirmText}
                onChange={(e) => setCleanupConfirmText(e.target.value)}
                placeholder="تأكيد الحذف"
                className="w-full border border-rose-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={cleaning}
                onClick={() => {
                  setCleanupScope(null)
                  setCleanupConfirmText('')
                  setCleanupError(null)
                  setResetOpeningBalances(false)
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={cleaning || !isCleanupConfirmed}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {cleaning ? 'جاري التنفيذ...' : 'تنفيذ الحذف النهائي'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
