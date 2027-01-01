import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  MessageCircle,
  Mountain,
  Pencil,
  Plus,
  Printer,
  Save,
  Scale,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import {
  buildCrusherReconciliation,
  calcCrusherStatementSummary,
  formatWithdrawalsHeading,
  inferCrusherSourceKind,
  round2,
  STANDARD_CRUSHER_MATERIALS,
  STANDARD_QUARRY_MATERIALS,
} from '../lib/calc'
import { exportCsv, openExternalUrl } from '../lib/exportCsv'
import { formatDate, formatMoney, formatNumber, makeId } from '../lib/format'
import { handleGridKeyDown } from '../lib/gridNav'
import type {
  CrusherSourceKind,
  CrusherStatement,
  CrusherStatementRow,
  StatementStatus,
} from '../types'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { AlBadrLogo } from '../components/AlBadrLogo'
import { MaterialComboInput } from '../components/MaterialComboInput'

type CrusherTab = 'statement' | 'reconcile' | 'list'

interface RowDraft {
  id: string
  serialNo: string
  receiptDate: string
  receiptNo: string
  accountName: string
  truckId: string
  tractorPlate: string
  trailerPlate: string
  cubic: string
  materialName: string
}

interface EditorState {
  id?: string
  partyId: string
  sourceKind: CrusherSourceKind
  quarryMaterial: string
  periodFrom: string
  periodTo: string
  previousBalance: string
  paymentAmount: string
  materialPrices: Record<string, string>
  status: StatementStatus
  notes: string
  rows: RowDraft[]
}

function emptyRow(date: string, defaultMaterial = 'سن 1.5', defaultAccount = ''): RowDraft {
  return {
    id: makeId(),
    serialNo: '',
    receiptDate: date,
    receiptNo: '',
    accountName: defaultAccount,
    truckId: '',
    tractorPlate: '',
    trailerPlate: '',
    cubic: '',
    materialName: defaultMaterial,
  }
}

export function Crushers() {
  const { profile } = useAuth()
  const {
    data,
    upsertParty,
    ensureTruckByPlate,
    ensureMaterialByName,
    saveCrusherStatement,
    deleteCrusherStatement,
  } = useStore()
  const canWrite = profile?.role !== 'viewer'

  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )
  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p])), [data.parties])

  const allMaterialOptions = useMemo(() => {
    const set = new Set<string>([...STANDARD_CRUSHER_MATERIALS, ...STANDARD_QUARRY_MATERIALS])
    for (const m of data.materials) {
      if (m.name.trim()) set.add(m.name.trim())
    }
    return Array.from(set)
  }, [data.materials])

  const quarryMaterialOptions = useMemo(() => {
    const crusherSet = new Set<string>(STANDARD_CRUSHER_MATERIALS)
    const set = new Set<string>(STANDARD_QUARRY_MATERIALS)
    for (const m of data.materials) {
      const name = m.name.trim()
      if (name && !crusherSet.has(name)) set.add(name)
    }
    return Array.from(set)
  }, [data.materials])

  const [activeTab, setActiveTab] = useState<CrusherTab>(canWrite ? 'statement' : 'list')
  const [viewMode, setViewMode] = useState<'edit' | 'view'>(canWrite ? 'edit' : 'view')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CrusherStatement | null>(null)

  // Quick-add crusher/quarry inline panel
  const [showQuickCrusher, setShowQuickCrusher] = useState(false)
  const [quickKind, setQuickKind] = useState<CrusherSourceKind>('crusher')
  const [quickName, setQuickName] = useState('')
  const [quickPhone, setQuickPhone] = useState('')
  const [quickSaving, setQuickSaving] = useState(false)
  const [quickError, setQuickError] = useState<string | null>(null)

  // Reconciliation filters
  const today = new Date().toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 7)}-01`
  const [recPartyId, setRecPartyId] = useState<string>('')
  const [recFrom, setRecFrom] = useState<string>(monthStart)
  const [recTo, setRecTo] = useState<string>(today)

  const pendingPrintRef = useRef(false)
  const pendingFocusRowId = useRef<string | null>(null)
  const receiptInputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const suggestPreviousBalance = useCallback(
    (partyId: string, excludeId?: string): number => {
      const prev = data.crusherStatements
        .filter((s) => s.partyId === partyId && s.id !== excludeId)
        .sort((a, b) => b.periodTo.localeCompare(a.periodTo))
      if (prev.length > 0) {
        return calcCrusherStatementSummary(prev[0]).remaining
      }
      return round2(partyMap.get(partyId)?.openingBalance ?? 0)
    },
    [data.crusherStatements, partyMap],
  )

  const suggestMaterialPrices = useCallback(
    (partyId: string): Record<string, string> => {
      const prev = data.crusherStatements
        .filter((s) => s.partyId === partyId)
        .sort((a, b) => b.periodTo.localeCompare(a.periodTo))
      const out: Record<string, string> = {}
      if (prev[0]) {
        for (const [k, v] of Object.entries(prev[0].materialPrices ?? {})) {
          out[k] = v > 0 ? String(v) : ''
        }
      }
      return out
    },
    [data.crusherStatements],
  )

  const suggestSourceKind = useCallback(
    (partyId: string): CrusherSourceKind => {
      const prev = data.crusherStatements
        .filter((s) => s.partyId === partyId)
        .sort((a, b) => b.periodTo.localeCompare(a.periodTo))
      if (prev[0]?.sourceKind) return prev[0].sourceKind
      return inferCrusherSourceKind(partyMap.get(partyId)?.name)
    },
    [data.crusherStatements, partyMap],
  )

  const suggestQuarryMaterial = useCallback(
    (partyId: string): string => {
      const prev = data.crusherStatements
        .filter((s) => s.partyId === partyId)
        .sort((a, b) => b.periodTo.localeCompare(a.periodTo))
      const crusherSet = new Set<string>(STANDARD_CRUSHER_MATERIALS)
      const prevMat = prev[0]?.rows[0]?.materialName?.trim()
      if (prevMat && !crusherSet.has(prevMat)) return prevMat
      return 'رمل'
    },
    [data.crusherStatements],
  )

  const [editor, setEditor] = useState<EditorState>(() => {
    const initialParty = suppliers[0]?.id ?? ''
    const initialKind = inferCrusherSourceKind(partyMap.get(initialParty)?.name)
    const initialMat = initialKind === 'quarry' ? 'رمل' : 'سن 1.5'
    const defaultAccount = data.company.name
    return {
      partyId: initialParty,
      sourceKind: initialKind,
      quarryMaterial: 'رمل',
      periodFrom: monthStart,
      periodTo: today,
      previousBalance: '0',
      paymentAmount: '0',
      materialPrices: {},
      status: 'open',
      notes: '',
      rows: [emptyRow(today, initialMat, defaultAccount)],
    }
  })

  useEffect(() => {
    if (!editor.partyId && !editor.id && suppliers[0]?.id) {
      const pid = suppliers[0].id
      const nextKind = suggestSourceKind(pid)
      const nextQuarryMat = suggestQuarryMaterial(pid)
      setEditor((prev) => ({
        ...prev,
        partyId: pid,
        sourceKind: nextKind,
        quarryMaterial: nextQuarryMat,
        previousBalance: String(suggestPreviousBalance(pid)),
        materialPrices: suggestMaterialPrices(pid),
        rows:
          nextKind === 'quarry'
            ? prev.rows.map((r) => ({ ...r, materialName: nextQuarryMat }))
            : prev.rows,
      }))
    }
  }, [
    suppliers,
    editor.partyId,
    editor.id,
    suggestPreviousBalance,
    suggestMaterialPrices,
    suggestSourceKind,
    suggestQuarryMaterial,
  ])

  useEffect(() => {
    if (activeTab === 'statement' && viewMode === 'view' && pendingPrintRef.current) {
      pendingPrintRef.current = false
      const t = window.setTimeout(() => window.print(), 250)
      return () => window.clearTimeout(t)
    }
  }, [activeTab, viewMode, editor.id])

  useEffect(() => {
    if (pendingFocusRowId.current && activeTab === 'statement' && viewMode === 'edit') {
      const id = pendingFocusRowId.current
      const el = receiptInputRefs.current[id]
      if (el) {
        pendingFocusRowId.current = null
        el.focus()
        el.select()
      }
    }
  }, [editor.rows, activeTab, viewMode])

  const openNewStatement = (presetPartyId?: string) => {
    const pid = presetPartyId || suppliers[0]?.id || ''
    const nextKind = pid ? suggestSourceKind(pid) : 'crusher'
    const nextQuarryMat = pid ? suggestQuarryMaterial(pid) : 'رمل'
    const initialMat = nextKind === 'quarry' ? nextQuarryMat : 'سن 1.5'
    setEditor({
      partyId: pid,
      sourceKind: nextKind,
      quarryMaterial: nextQuarryMat,
      periodFrom: monthStart,
      periodTo: today,
      previousBalance: pid ? String(suggestPreviousBalance(pid)) : '0',
      paymentAmount: '0',
      materialPrices: pid ? suggestMaterialPrices(pid) : {},
      status: 'open',
      notes: '',
      rows: [emptyRow(today, initialMat, data.company.name)],
    })
    setFeedback(null)
    setViewMode('edit')
    setActiveTab('statement')
  }

  const openExistingStatement = (stmt: CrusherStatement, nextView: 'edit' | 'view') => {
    const prices: Record<string, string> = {}
    for (const [k, v] of Object.entries(stmt.materialPrices ?? {})) {
      prices[k] = v ? String(v) : ''
    }
    const kind = stmt.sourceKind ?? inferCrusherSourceKind(partyMap.get(stmt.partyId)?.name, stmt.rows)
    const firstRowMat = stmt.rows[0]?.materialName?.trim()
    const priceKey = Object.keys(prices).find((k) => Number(prices[k]) > 0)
    const quarryMat = firstRowMat || priceKey || 'رمل'
    setEditor({
      id: stmt.id,
      partyId: stmt.partyId,
      sourceKind: kind,
      quarryMaterial: quarryMat,
      periodFrom: stmt.periodFrom,
      periodTo: stmt.periodTo,
      previousBalance: String(stmt.previousBalance),
      paymentAmount: String(stmt.paymentAmount),
      materialPrices: prices,
      status: stmt.status,
      notes: stmt.notes ?? '',
      rows: stmt.rows.map((r) => ({
        id: r.id,
        serialNo: r.serialNo ?? '',
        receiptDate: r.receiptDate,
        receiptNo: r.receiptNo ?? '',
        accountName: r.accountName ?? '',
        truckId: r.truckId ?? '',
        tractorPlate: r.tractorPlate,
        trailerPlate: r.trailerPlate ?? '',
        cubic: String(r.cubic),
        materialName: r.materialName,
      })),
    })
    setFeedback(null)
    setViewMode(nextView)
    setActiveTab('statement')
  }

  const handleSelectCrusher = (nextPartyId: string) => {
    setEditor((prev) => {
      if (prev.id) {
        return { ...prev, partyId: nextPartyId }
      }
      const nextKind = suggestSourceKind(nextPartyId)
      const nextQuarryMat = suggestQuarryMaterial(nextPartyId)
      return {
        ...prev,
        partyId: nextPartyId,
        sourceKind: nextKind,
        quarryMaterial: nextQuarryMat,
        previousBalance: String(suggestPreviousBalance(nextPartyId)),
        materialPrices: suggestMaterialPrices(nextPartyId),
        rows:
          nextKind === 'quarry'
            ? prev.rows.map((r) => ({ ...r, materialName: nextQuarryMat }))
            : prev.rows.map((r) =>
                !r.cubic && !r.receiptNo && r.materialName === 'رمل'
                  ? { ...r, materialName: 'سن 1.5' }
                  : r,
              ),
      }
    })
  }

  const handleChangeSourceKind = (nextKind: CrusherSourceKind) => {
    setEditor((prev) => {
      if (prev.sourceKind === nextKind) return prev
      if (nextKind === 'quarry') {
        const crusherSet = new Set<string>(STANDARD_CRUSHER_MATERIALS)
        const existingMat = prev.quarryMaterial.trim()
        const targetMat =
          existingMat && !crusherSet.has(existingMat)
            ? existingMat
            : suggestQuarryMaterial(prev.partyId) || 'رمل'
        return {
          ...prev,
          sourceKind: 'quarry',
          quarryMaterial: targetMat,
          rows: prev.rows.map((r) => ({ ...r, materialName: targetMat })),
        }
      }
      return {
        ...prev,
        sourceKind: 'crusher',
        rows:
          prev.rows.length === 1 && !prev.rows[0].cubic && !prev.rows[0].receiptNo
            ? [{ ...prev.rows[0], materialName: 'سن 1.5' }]
            : prev.rows,
      }
    })
  }

  const handleChangeQuarryMaterial = (nextMaterial: string) => {
    setEditor((prev) => {
      const oldMat = prev.quarryMaterial.trim()
      const nextTrim = nextMaterial
      const nextPrices = { ...prev.materialPrices }
      if (oldMat && nextTrim.trim() && oldMat !== nextTrim.trim()) {
        if (nextPrices[oldMat] && !nextPrices[nextTrim.trim()]) {
          nextPrices[nextTrim.trim()] = nextPrices[oldMat]
        }
      }
      return {
        ...prev,
        quarryMaterial: nextTrim,
        materialPrices: nextPrices,
        rows: prev.rows.map((r) => ({ ...r, materialName: nextTrim || 'رمل' })),
      }
    })
  }

  const handleQuickAddCrusher = async () => {
    const trimmed = quickName.trim()
    if (trimmed.length < 2) {
      setQuickError('اكتب اسم الكسّارة أو المحجر (حرفين على الأقل).')
      return
    }
    setQuickSaving(true)
    setQuickError(null)
    try {
      const saved = await upsertParty({
        id: makeId(),
        name: trimmed,
        type: 'supplier',
        phone: quickPhone.trim() || undefined,
        openingBalance: 0,
      })
      if (activeTab === 'reconcile') {
        setRecPartyId(saved.id)
      } else {
        setEditor((prev) => ({
          ...prev,
          partyId: saved.id,
          sourceKind: quickKind,
          quarryMaterial: quickKind === 'quarry' ? 'رمل' : prev.quarryMaterial,
          previousBalance: '0',
          rows:
            quickKind === 'quarry'
              ? prev.rows.map((r) => ({ ...r, materialName: 'رمل' }))
              : prev.rows.map((r) =>
                  !r.cubic && !r.receiptNo && r.materialName === 'رمل'
                    ? { ...r, materialName: 'سن 1.5' }
                    : r,
                ),
        }))
      }
      setQuickName('')
      setQuickPhone('')
      setShowQuickCrusher(false)
      setFeedback({
        type: 'success',
        text: `تمت إضافة "${saved.name}" (${quickKind === 'quarry' ? 'محجر' : 'كسّارة'}) واختيارها مباشرة.`,
      })
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'تعذر إضافة الكسّارة / المحجر.')
    } finally {
      setQuickSaving(false)
    }
  }

  const updateRow = (rowId: string, patch: Partial<RowDraft>) => {
    setEditor((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    }))
  }

  const handlePickTruck = (rowId: string, truckId: string) => {
    const tr = data.trucks.find((t) => t.id === truckId)
    if (!tr) {
      updateRow(rowId, { truckId: '' })
      return
    }
    updateRow(rowId, {
      truckId: tr.id,
      tractorPlate: tr.plate,
      trailerPlate: tr.trailerPlate ?? '',
      cubic: String(tr.capacityM3),
    })
  }

  const addRowBelow = (afterRowId?: string, rowMode: 'inherit' | 'duplicate' = 'inherit') => {
    const idx = afterRowId
      ? editor.rows.findIndex((r) => r.id === afterRowId)
      : editor.rows.length - 1
    const base = idx >= 0 ? editor.rows[idx] : editor.rows[editor.rows.length - 1]
    const newId = makeId()

    const nextRow: RowDraft =
      rowMode === 'duplicate' && base
        ? { ...base, id: newId, receiptNo: '', serialNo: '' }
        : {
            id: newId,
            serialNo: '',
            receiptDate: base?.receiptDate || editor.periodTo || today,
            receiptNo: '',
            accountName: base?.accountName || data.company.name,
            truckId: '',
            tractorPlate: '',
            trailerPlate: '',
            cubic: '',
            materialName:
              editor.sourceKind === 'quarry'
                ? editor.quarryMaterial.trim() || 'رمل'
                : base?.materialName || 'سن 1.5',
          }

    const nextRows = [...editor.rows]
    const insertAt = idx >= 0 ? idx + 1 : nextRows.length
    nextRows.splice(insertAt, 0, nextRow)
    pendingFocusRowId.current = newId
    setEditor((prev) => ({ ...prev, rows: nextRows }))
  }

  const parsedRows: CrusherStatementRow[] = useMemo(() => {
    const quarryMat = editor.quarryMaterial.trim() || 'رمل'
    return editor.rows.map((r, idx) => ({
      id: r.id,
      sortOrder: idx + 1,
      serialNo: r.serialNo.trim() || undefined,
      receiptDate: r.receiptDate || editor.periodTo || today,
      receiptNo: r.receiptNo.trim() || undefined,
      accountName: r.accountName.trim() || undefined,
      truckId: r.truckId || undefined,
      tractorPlate: r.tractorPlate.trim(),
      trailerPlate: r.trailerPlate.trim() || undefined,
      cubic: Number(r.cubic) || 0,
      materialName: editor.sourceKind === 'quarry' ? quarryMat : r.materialName.trim() || 'سن 1.5',
    }))
  }, [editor.rows, editor.periodTo, editor.sourceKind, editor.quarryMaterial, today])

  const numericPrices = useMemo(() => {
    const map: Record<string, number> = {}
    for (const [k, v] of Object.entries(editor.materialPrices)) {
      const n = Number(v)
      if (Number.isFinite(n) && n > 0) map[k] = round2(n)
    }
    return map
  }, [editor.materialPrices])

  const summary = useMemo(
    () =>
      calcCrusherStatementSummary({
        rows: parsedRows,
        materialPrices: numericPrices,
        previousBalance: Number(editor.previousBalance) || 0,
        paymentAmount: Number(editor.paymentAmount) || 0,
        sourceKind: editor.sourceKind,
        singleMaterialName: editor.sourceKind === 'quarry' ? editor.quarryMaterial : undefined,
      }),
    [
      parsedRows,
      numericPrices,
      editor.previousBalance,
      editor.paymentAmount,
      editor.sourceKind,
      editor.quarryMaterial,
    ],
  )

  const visibleMaterialRows = useMemo(() => {
    if (editor.sourceKind === 'quarry') return summary.materialRows
    if (viewMode === 'view') {
      const active = summary.materialRows.filter((m) => m.cubic > 0 || m.price > 0)
      return active.length > 0 ? active : summary.materialRows
    }
    return summary.materialRows
  }, [editor.sourceKind, viewMode, summary.materialRows])

  const handleSave = async (afterAction: 'view' | 'print' = 'view') => {
    if (!editor.partyId) {
      setFeedback({ type: 'error', text: 'اختر الكسّارة أو المحجر أولاً (أو أضفه من زر + جديد).' })
      return
    }
    const validRows = parsedRows.filter((r) => r.tractorPlate || r.cubic > 0 || r.receiptNo)
    if (validRows.length === 0) {
      setFeedback({ type: 'error', text: 'أضف إيصالاً واحداً على الأقل في جدول الإيصالات.' })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const saved = await saveCrusherStatement({
        id: editor.id,
        partyId: editor.partyId,
        sourceKind: editor.sourceKind,
        periodFrom: editor.periodFrom,
        periodTo: editor.periodTo,
        previousBalance: Number(editor.previousBalance) || 0,
        paymentAmount: Number(editor.paymentAmount) || 0,
        materialPrices: numericPrices,
        status: editor.status,
        notes: editor.notes.trim() || undefined,
        rows: validRows,
      })
      // Non-blocking auto-register of newly typed trucks & materials for future autocomplete
      const seenPlates = new Set(
        data.trucks.map((t) => `${t.plate.trim()}|${(t.trailerPlate ?? '').trim()}`),
      )
      const seenMaterials = new Set(
        data.materials.map((m) => m.name.trim().replace(/\s+/g, ' ')),
      )
      for (const r of validRows) {
        const plateKey = `${r.tractorPlate.trim()}|${(r.trailerPlate ?? '').trim()}`
        if (r.tractorPlate.trim() && !seenPlates.has(plateKey)) {
          seenPlates.add(plateKey)
          void ensureTruckByPlate(r.tractorPlate, r.trailerPlate, r.cubic).catch(() => {})
        }
        const matKey = r.materialName.trim().replace(/\s+/g, ' ')
        if (matKey && !seenMaterials.has(matKey)) {
          seenMaterials.add(matKey)
          void ensureMaterialByName(matKey).catch(() => {})
        }
      }
      if (afterAction === 'print') pendingPrintRef.current = true
      openExistingStatement(saved, 'view')
      setFeedback({
        type: 'success',
        text: `تم حفظ مستخلص ${formatWithdrawalsHeading(saved.sourceKind, partyMap.get(saved.partyId)?.name)} بنجاح.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ الكشف.',
      })
    } finally {
      setSaving(false)
    }
  }

  const selectedCrusher = partyMap.get(editor.partyId)
  const withdrawalsHeading = formatWithdrawalsHeading(editor.sourceKind, selectedCrusher?.name)
  const sourceLabel = editor.sourceKind === 'quarry' ? 'المحجر' : 'الكسّارة'

  const handleExportStatementCsv = () => {
    const name = selectedCrusher?.name ?? editor.sourceKind
    const headers = ['مسلسل', 'التاريخ', 'رقم الإيصال', 'العميل / الحساب', 'بابور', 'مقطورة', 'التكعيب (م3)', 'النوع']
    const rows: Array<Array<string | number>> = [
      [withdrawalsHeading, `الفترة من ${formatDate(editor.periodFrom)} إلى ${formatDate(editor.periodTo)}`, 'التعامل بالمتر المكعب (م3)'],
      [],
      ...parsedRows.map((r, i) => [
        r.serialNo || String(i + 1),
        formatDate(r.receiptDate),
        r.receiptNo ?? '',
        r.accountName ?? '',
        r.tractorPlate,
        r.trailerPlate ?? '',
        r.cubic,
        r.materialName,
      ]),
    ]
    rows.push([])
    rows.push(['ملخص الأصناف', 'الكمية (م3)', 'سعر المتر (ج.م)', 'الإجمالي (ج.م)'])
    for (const m of visibleMaterialRows) {
      if (m.cubic > 0 || m.price > 0) {
        rows.push([m.materialName, m.cubic, m.price, m.total])
      }
    }
    rows.push(['إجمالي الفترة', summary.totalCubic, '', summary.periodTotal])
    rows.push(['رصيد سابق', '', '', summary.previousBalance])
    rows.push(['الإجمالي الكلي', '', '', summary.grandTotal])
    if (summary.paymentAmount > 0) {
      rows.push(['المدفوع', '', '', summary.paymentAmount])
      rows.push(['المتبقي', '', '', summary.remaining])
    }
    exportCsv(`${editor.sourceKind}-${name}-${editor.periodFrom}-to-${editor.periodTo}.csv`, headers, rows)
  }

  const handleWhatsAppStatement = () => {
    const lines = [
      `*${data.company.name}*`,
      `*${withdrawalsHeading}*`,
      `الفترة: من ${formatDate(editor.periodFrom)} إلى ${formatDate(editor.periodTo)}`,
      `عدد الإيصالات: ${summary.totalTrips} (${formatNumber(summary.totalCubic)} م3)`,
      `------------------`,
      ...visibleMaterialRows
        .filter((m) => m.cubic > 0)
        .map((m) => `${m.materialName}: ${formatNumber(m.cubic)} م3 × ${formatMoney(m.price)} = ${formatMoney(m.total)} ج.م`),
      `إجمالي الفترة: ${formatMoney(summary.periodTotal)} ج.م`,
      `رصيد سابق: ${formatMoney(summary.previousBalance)} ج.م`,
      `الإجمالي الكلي: ${formatMoney(summary.grandTotal)} ج.م`,
      summary.paymentAmount > 0 ? `المدفوع: ${formatMoney(summary.paymentAmount)} ج.م` : '',
      `*المتبقي: ${formatMoney(summary.remaining)} ج.م*`,
    ].filter(Boolean)
    void openExternalUrl(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`)
  }

  // Reconciliation data
  const recSummary = useMemo(
    () =>
      buildCrusherReconciliation(
        recPartyId,
        recFrom,
        recTo,
        data.crusherStatements,
        data.truckStatements,
        data.parties,
        data.trucks,
        data.trips,
        data.materials,
      ),
    [
      recPartyId,
      recFrom,
      recTo,
      data.crusherStatements,
      data.truckStatements,
      data.parties,
      data.trucks,
      data.trips,
      data.materials,
    ],
  )

  const handleExportRecCsv = () => {
    const headers = [
      'السيارة',
      'صاحب العجل',
      'الكسّارة / المحجر',
      'نقلات الكسارة / المحجر',
      'أمتار الكسارة / المحجر (م3)',
      'النقلات المسلّمة (العجل / المواقع)',
      'الأمتار المسلّمة (م3)',
      'فرق النقلات (العجز)',
      'فرق الأمتار (م3)',
      'الحالة',
      'الأصناف',
      'المواقع',
    ]
    const rows = recSummary.rows.map((r) => [
      r.displayPlate,
      r.ownerNames.join(' / ') || '—',
      r.crusherNames.join(' / ') || '—',
      r.crusherTrips,
      r.crusherMeters,
      r.truckTrips,
      r.truckMeters,
      r.diffTrips,
      r.diffMeters,
      r.status === 'shortage'
        ? `عجز ${r.diffTrips} نقلة مسلّبة`
        : r.status === 'surplus'
          ? `زيادة ${Math.abs(r.diffTrips)} نقلة`
          : r.status === 'cubic_diff'
            ? 'فرق تكعيب'
            : 'مطابق',
      r.materialsSummary,
      r.locationsSummary,
    ])
    exportCsv(`crusher-reconciliation-${recFrom}-to-${recTo}.csv`, headers, rows)
  }

  const openReconcileForStatement = (stmt: CrusherStatement) => {
    setRecPartyId(stmt.partyId)
    setRecFrom(stmt.periodFrom)
    setRecTo(stmt.periodTo)
    setActiveTab('reconcile')
  }

  const quickCrusherBox = showQuickCrusher && canWrite && (
    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-extrabold text-emerald-950">
          إضافة كسّارة أو محجر جديد:
        </div>
        <div className="inline-flex rounded-lg border border-emerald-300 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setQuickKind('crusher')}
            className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
              quickKind === 'crusher'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 hover:text-emerald-900'
            }`}
          >
            كسّارة
          </button>
          <button
            type="button"
            onClick={() => setQuickKind('quarry')}
            className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
              quickKind === 'quarry'
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 hover:text-amber-900'
            }`}
          >
            محجر
          </button>
        </div>
      </div>
      {quickError && (
        <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
          {quickError}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder={
            quickKind === 'quarry'
              ? 'مثال: محجر رمل برج العرب *'
              : 'مثال: كسارة سعد البس *'
          }
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
        />
        <input
          type="text"
          dir="ltr"
          value={quickPhone}
          onChange={(e) => setQuickPhone(e.target.value)}
          placeholder="رقم الهاتف (اختياري)"
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-right bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
        />
      </div>
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => {
            setShowQuickCrusher(false)
            setQuickError(null)
          }}
          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[11px] font-bold"
        >
          إلغاء
        </button>
        <button
          type="button"
          disabled={quickSaving}
          onClick={() => void handleQuickAddCrusher()}
          className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold disabled:opacity-60"
        >
          {quickSaving ? 'جاري الإضافة...' : 'إضافة واختيار'}
        </button>
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Top 3-Tab Switcher */}
      <div className="no-print flex flex-wrap items-center gap-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5">
        {canWrite && (
          <button
            type="button"
            onClick={() => setActiveTab('statement')}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex-1 sm:flex-initial ${
              activeTab === 'statement'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>كشف كسّارة / محجر</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('reconcile')}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex-1 sm:flex-initial ${
            activeTab === 'reconcile'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-amber-50 hover:text-amber-900'
          }`}
        >
          <Scale className="w-4 h-4 shrink-0" />
          <span>المطابقة وكشف المسلبات</span>
          {recSummary.shortageTrips > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
              {recSummary.shortageTrips}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex-1 sm:flex-initial ${
            activeTab === 'list'
              ? 'bg-brand-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FolderOpen className="w-4 h-4 shrink-0" />
          <span>الكشوفات المحفوظة ({data.crusherStatements.length})</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`no-print rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <datalist id="crusher-materials-list">
        {allMaterialOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <datalist id="quarry-materials-list">
        {quarryMaterialOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {/* ============== TAB 1: GREEN CRUSHER / QUARRY STATEMENT ============== */}
      {activeTab === 'statement' && (
        <div className="space-y-4">
          <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-900 flex items-center gap-2">
                <Mountain className="w-6 h-6" />
                {withdrawalsHeading}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {editor.sourceKind === 'quarry'
                  ? 'وضع المحجر: خامة واحدة بالمتر (م3) مع نفس جدول الإيصالات والسيريال والمطابقة'
                  : 'وضع الكسّارة: خامات متعددة بالمتر (م3) مع تجميعة تلقائية وتفاصيل الإيصالات'}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              {viewMode === 'view' ? (
                <>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-sm font-bold hover:bg-amber-600 shadow-sm"
                    >
                      <Pencil className="w-4 h-4" />
                      تعديل
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 text-white text-sm font-bold hover:bg-emerald-900 shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    طباعة A4
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('print')}
                    className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 text-white text-sm font-extrabold hover:bg-emerald-900 disabled:opacity-60 shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    {saving ? 'جاري الحفظ...' : 'حفظ وطباعة فوراً'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('view')}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 disabled:opacity-60 shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    حفظ فقط
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleExportStatementCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 shadow-sm"
              >
                <Download className="w-4 h-4" />
                Excel
              </button>
              <button
                type="button"
                onClick={handleWhatsAppStatement}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold hover:bg-emerald-100"
              >
                <MessageCircle className="w-4 h-4" />
                واتساب
              </button>
            </div>
          </div>

          {viewMode === 'edit' && (
            <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
              {/* Source Kind Toggle + Quarry Single-Material Picker */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-600">نوع المستخلص:</span>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => handleChangeSourceKind('crusher')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                        editor.sourceKind === 'crusher'
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-600 hover:text-emerald-900'
                      }`}
                    >
                      كسّارة (أصناف متعددة)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeSourceKind('quarry')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                        editor.sourceKind === 'quarry'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-amber-900'
                      }`}
                    >
                      محجر (خامة واحدة)
                    </button>
                  </div>
                </div>

                {editor.sourceKind === 'quarry' && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <span className="text-xs font-extrabold text-amber-900 whitespace-nowrap">
                      خامة المحجر (بالمتر م3):
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STANDARD_QUARRY_MATERIALS.map((mat) => (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => handleChangeQuarryMaterial(mat)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                            editor.quarryMaterial.trim() === mat
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {mat}
                        </button>
                      ))}
                      <input
                        type="text"
                        list="quarry-materials-list"
                        value={editor.quarryMaterial}
                        onChange={(e) => handleChangeQuarryMaterial(e.target.value)}
                        placeholder="خامة أخرى..."
                        className="w-28 border border-amber-300 rounded-lg px-2 py-1 text-xs font-bold bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-600">
                      اسم {sourceLabel} *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickCrusher((v) => !v)
                        setQuickError(null)
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg"
                    >
                      <UserPlus className="w-3 h-3" />
                      + جديد
                    </button>
                  </div>
                  <select
                    value={editor.partyId}
                    onChange={(e) => handleSelectCrusher(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">اختر الكسّارة / المحجر</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {quickCrusherBox}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">الفترة من</label>
                  <input
                    type="date"
                    value={editor.periodFrom}
                    onChange={(e) => setEditor({ ...editor, periodFrom: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">إلى</label>
                  <input
                    type="date"
                    value={editor.periodTo}
                    onChange={(e) => setEditor({ ...editor, periodTo: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">حالة الكشف</label>
                  <select
                    value={editor.status}
                    onChange={(e) =>
                      setEditor({ ...editor, status: e.target.value as StatementStatus })
                    }
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold bg-white"
                  >
                    <option value="open">مفتوح</option>
                    <option value="settled">تمت التصفية</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">رصيد سابق (ج.م)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editor.previousBalance}
                    onChange={(e) => setEditor({ ...editor, previousBalance: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    المدفوع لـ{sourceLabel} (ج.م)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editor.paymentAmount}
                    onChange={(e) => setEditor({ ...editor, paymentAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">ملاحظات (اختياري)</label>
                  <input
                    type="text"
                    value={editor.notes}
                    onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
                    placeholder="ملاحظات على الكشف..."
                    className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ========= PRINTABLE GREEN CRUSHER STATEMENT (EXACT PDF MATCH) ========= */}
          <div className="print-container bg-white rounded-2xl border-2 border-emerald-900 shadow-sm p-4 sm:p-6 space-y-5">
            {/* Green Header Band */}
            <div className="border-2 border-emerald-900 rounded-xl overflow-hidden">
              {/* Prominent Withdrawals Banner Title */}
              <div className="bg-emerald-900 text-white px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-center sm:text-right">
                <div className="text-base sm:text-xl font-extrabold tracking-tight">
                  {withdrawalsHeading}
                </div>
                <span className="inline-flex items-center justify-center self-center sm:self-auto px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
                  التعامل بالمتر المكعب (م3)
                </span>
              </div>
              <div className="bg-emerald-200/80 grid grid-cols-1 sm:grid-cols-3 items-center divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-emerald-900">
                <div className="px-4 py-2.5 text-center sm:text-right">
                  <div className="text-[11px] font-bold text-emerald-900/80">
                    {editor.sourceKind === 'quarry' ? 'المحجر / الخامة :-' : 'الكسّارة :-'}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-emerald-950">
                    {selectedCrusher?.name ?? '—'}
                    {editor.sourceKind === 'quarry' && (
                      <span className="mr-1.5 inline-block px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold">
                        {editor.quarryMaterial.trim() || 'رمل'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="px-4 py-2 text-center bg-emerald-100/70">
                  <div className="text-xs sm:text-sm font-extrabold text-emerald-950 tabular-nums">
                    الفترة من {formatDate(editor.periodFrom)} إلى {formatDate(editor.periodTo)}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-900/80 mt-0.5">
                    إجمالي الإيصالات: {summary.totalTrips} • الأمتار: {formatNumber(summary.totalCubic)} م3
                  </div>
                </div>
                <div className="px-4 py-2 flex items-center justify-center sm:justify-end gap-2.5">
                  <div className="text-right">
                    <div className="text-xs font-extrabold text-emerald-950">{data.company.name}</div>
                    <div className="text-[10px] font-bold text-emerald-900/80 tabular-nums" dir="ltr">
                      {data.company.phones}
                    </div>
                  </div>
                  <AlBadrLogo variant="brand" className="w-11 h-8 shrink-0" />
                </div>
              </div>
            </div>

            {/* Upper Table: Material Totals Summary */}
            <div className="overflow-x-auto print-table-wrap">
              <table className="w-full max-w-2xl text-xs sm:text-sm border-collapse border-2 border-emerald-900 print-table">
                <thead className="bg-emerald-200/80 text-emerald-950">
                  <tr>
                    <th className="py-1.5 px-3 border border-emerald-900 text-right font-extrabold">النوع</th>
                    <th className="py-1.5 px-3 border border-emerald-900 text-center font-extrabold">الكمية (م3)</th>
                    <th className="py-1.5 px-3 border border-emerald-900 text-center font-extrabold">سعر المتر (ج.م)</th>
                    <th className="py-1.5 px-3 border border-emerald-900 text-left font-extrabold">الإجمالي (ج.م)</th>
                  </tr>
                </thead>
                <tbody data-grid-nav={viewMode === 'edit' ? '' : undefined} onKeyDown={viewMode === 'edit' ? handleGridKeyDown : undefined}>
                  {visibleMaterialRows.map((m, mIdx) => (
                    <tr key={m.materialName} className={m.cubic > 0 ? 'bg-white' : 'bg-slate-50/60'}>
                      <td className="py-1.5 px-3 border border-emerald-900 font-bold text-emerald-950 whitespace-nowrap">
                        {m.materialName}
                      </td>
                      <td className="py-1.5 px-3 border border-emerald-900 text-center tabular-nums font-semibold">
                        {m.cubic > 0 ? formatNumber(m.cubic) : '—'}
                      </td>
                      <td className="py-1 px-2 border border-emerald-900 text-center tabular-nums w-28">
                        {viewMode === 'edit' ? (
                          <input
                            type="number"
                            data-grid-row={mIdx}
                            data-grid-col={0}
                            step="0.01"
                            min="0"
                            value={editor.materialPrices[m.materialName] ?? ''}
                            onChange={(e) =>
                              setEditor((prev) => ({
                                ...prev,
                                materialPrices: {
                                  ...prev.materialPrices,
                                  [m.materialName]: e.target.value,
                                },
                              }))
                            }
                            placeholder="السعر"
                            className="w-full border border-emerald-300 rounded px-1.5 py-0.5 text-xs text-center tabular-nums bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                          />
                        ) : m.price > 0 ? (
                          formatMoney(m.price)
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-1.5 px-3 border border-emerald-900 text-left tabular-nums font-extrabold text-emerald-950">
                        {m.total > 0 ? formatMoney(m.total) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-extrabold text-emerald-950">
                  <tr className="bg-emerald-200/80">
                    <td className="py-1.5 px-3 border border-emerald-900">المجموع</td>
                    <td className="py-1.5 px-3 border border-emerald-900 text-center tabular-nums">
                      {formatNumber(summary.totalCubic)}
                    </td>
                    <td className="py-1.5 px-3 border border-emerald-900 text-center">—</td>
                    <td className="py-1.5 px-3 border border-emerald-900 text-left tabular-nums">
                      {formatMoney(summary.periodTotal)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-100/80">
                    <td colSpan={3} className="py-1.5 px-3 border border-emerald-900">
                      رصيد سابق
                    </td>
                    <td className="py-1.5 px-3 border border-emerald-900 text-left tabular-nums">
                      {formatMoney(summary.previousBalance)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-300/80 text-sm sm:text-base">
                    <td colSpan={3} className="py-2 px-3 border border-emerald-900">
                      الإجمالي الكلي
                    </td>
                    <td className="py-2 px-3 border border-emerald-900 text-left tabular-nums">
                      {formatMoney(summary.grandTotal)}
                    </td>
                  </tr>
                  {(summary.paymentAmount > 0 || viewMode === 'edit') && (
                    <>
                      <tr className="bg-white">
                        <td colSpan={3} className="py-1.5 px-3 border border-emerald-900">
                          المدفوع
                        </td>
                        <td className="py-1.5 px-3 border border-emerald-900 text-left tabular-nums text-emerald-700">
                          {formatMoney(summary.paymentAmount)}
                        </td>
                      </tr>
                      <tr className="bg-emerald-200">
                        <td colSpan={3} className="py-2 px-3 border border-emerald-900">
                          المتبقي
                        </td>
                        <td className="py-2 px-3 border border-emerald-900 text-left tabular-nums">
                          {formatMoney(summary.remaining)}
                        </td>
                      </tr>
                    </>
                  )}
                </tfoot>
              </table>
            </div>

            {/* Lower Table: Detailed Receipts (Mobile Cards + Desktop/Print Table) */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-950">تفاصيل الإيصالات والنقلات</h4>

              {/* Mobile Cards (< md) */}
              <div className="md:hidden no-print space-y-2.5">
                {editor.rows.map((r, idx) =>
                  viewMode === 'view' ? (
                    <div
                      key={r.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/25 p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="bg-emerald-800 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums">
                            {r.serialNo || idx + 1}
                          </span>
                          <span className="font-extrabold text-emerald-950 tabular-nums" dir="ltr">
                            {r.tractorPlate}
                            {r.trailerPlate ? `/${r.trailerPlate}` : ''}
                          </span>
                        </div>
                        <span className="text-slate-500 tabular-nums">{formatDate(r.receiptDate)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-700">
                          {r.materialName} • {r.cubic} م3
                        </span>
                        <span className="font-semibold text-slate-600 tabular-nums">
                          إيصال: {r.receiptNo || '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={r.id}
                      className="rounded-xl border-2 border-emerald-200 bg-emerald-50/25 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-full tabular-nums">
                          إيصال #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => addRowBelow(r.id, 'duplicate')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-900 px-2 py-1 rounded bg-white border border-emerald-200"
                          >
                            <Copy className="w-3 h-3" />
                            تكرار
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditor((prev) => ({
                                ...prev,
                                rows:
                                  prev.rows.length > 1
                                    ? prev.rows.filter((x) => x.id !== r.id)
                                    : prev.rows,
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 px-2 py-1 rounded bg-rose-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={r.receiptDate}
                          onChange={(e) => updateRow(r.id, { receiptDate: e.target.value })}
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={r.receiptNo}
                          onChange={(e) => updateRow(r.id, { receiptNo: e.target.value })}
                          placeholder="رقم الإيصال"
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums font-bold bg-white"
                        />
                      </div>
                      <select
                        value={r.truckId}
                        onChange={(e) => handlePickTruck(r.id, e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="">— سيارة مسجلة (أو اكتب تحت) —</option>
                        {data.trucks.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.plate}
                            {tr.trailerPlate ? `/${tr.trailerPlate}` : ''} ({tr.capacityM3} م3)
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={r.tractorPlate}
                          onChange={(e) => updateRow(r.id, { truckId: '', tractorPlate: e.target.value })}
                          placeholder="بابور"
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums bg-white"
                        />
                        <input
                          type="text"
                          value={r.trailerPlate}
                          onChange={(e) => updateRow(r.id, { truckId: '', trailerPlate: e.target.value })}
                          placeholder="مقطورة"
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums bg-white"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={r.cubic}
                          onChange={(e) => updateRow(r.id, { cubic: e.target.value })}
                          placeholder="التكعيب"
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center tabular-nums font-bold bg-white"
                        />
                      </div>
                      <MaterialComboInput
                        value={editor.sourceKind === 'quarry' ? editor.quarryMaterial : r.materialName}
                        onChange={(next) =>
                          editor.sourceKind === 'quarry'
                            ? handleChangeQuarryMaterial(next)
                            : updateRow(r.id, { materialName: next })
                        }
                        options={editor.sourceKind === 'quarry' ? quarryMaterialOptions : allMaterialOptions}
                        readOnly={editor.sourceKind === 'quarry'}
                        placeholder={
                          editor.sourceKind === 'quarry'
                            ? 'خامة المحجر المحددة بالأعلى'
                            : 'اختر أو اكتب النوع...'
                        }
                        inputClassName={`border border-slate-300 rounded-lg py-1.5 text-xs font-semibold ${
                          editor.sourceKind === 'quarry' ? 'bg-amber-50 text-amber-950' : 'bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none'
                        }`}
                      />
                    </div>
                  ),
                )}
              </div>

              {/* Desktop & Print Table */}
              <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
                <table className="w-full text-xs sm:text-sm border-collapse border-2 border-emerald-900 print-table">
                  <thead className="bg-amber-100/90 text-emerald-950">
                    <tr>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">مسلسل</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">التاريخ</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">رقم الإيصال</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">العميل / الحساب</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">رقم السيارة</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">التكعيب (م3)</th>
                      <th className="py-1.5 px-2 border border-emerald-900 text-center font-extrabold whitespace-nowrap">النوع</th>
                      {viewMode === 'edit' && (
                        <th className="no-print py-1.5 px-1.5 border border-emerald-900 text-center font-extrabold whitespace-nowrap">
                          إجراءات
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody data-grid-nav={viewMode === 'edit' ? '' : undefined} onKeyDown={viewMode === 'edit' ? handleGridKeyDown : undefined}>
                    {editor.rows.map((r, idx) =>
                      viewMode === 'view' ? (
                        <tr key={r.id} className="odd:bg-white even:bg-emerald-50/25">
                          <td className="py-1.5 px-2 border border-emerald-900 text-center tabular-nums">
                            {r.serialNo || idx + 1}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center tabular-nums whitespace-nowrap">
                            {formatDate(r.receiptDate)}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center tabular-nums font-semibold">
                            {r.receiptNo || '—'}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center whitespace-nowrap">
                            {r.accountName || data.company.name}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center tabular-nums font-bold" dir="ltr">
                            {r.tractorPlate}
                            {r.trailerPlate ? `/${r.trailerPlate}` : ''}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center tabular-nums font-bold">
                            {formatNumber(Number(r.cubic) || 0)}
                          </td>
                          <td className="py-1.5 px-2 border border-emerald-900 text-center font-semibold">
                            {r.materialName}
                          </td>
                        </tr>
                      ) : (
                        <tr key={r.id} className="bg-white">
                          <td className="p-1 border border-emerald-900 w-16">
                            <input
                              type="text"
                              data-grid-row={idx}
                              data-grid-col={0}
                              value={r.serialNo}
                              onChange={(e) => updateRow(r.id, { serialNo: e.target.value })}
                              placeholder={String(idx + 1)}
                              className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums"
                            />
                          </td>
                          <td className="p-1 border border-emerald-900 min-w-[118px]">
                            <input
                              type="date"
                              data-grid-row={idx}
                              data-grid-col={1}
                              value={r.receiptDate}
                              onChange={(e) => updateRow(r.id, { receiptDate: e.target.value })}
                              className="w-full border border-slate-300 rounded px-1 py-1 text-[11px]"
                            />
                          </td>
                          <td className="p-1 border border-emerald-900 min-w-[85px]">
                            <input
                              ref={(el) => {
                                receiptInputRefs.current[r.id] = el
                              }}
                              type="text"
                              data-grid-row={idx}
                              data-grid-col={2}
                              value={r.receiptNo}
                              onChange={(e) => updateRow(r.id, { receiptNo: e.target.value })}
                              placeholder="رقم الإيصال"
                              className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1 border border-emerald-900 min-w-[115px]">
                            <input
                              type="text"
                              data-grid-row={idx}
                              data-grid-col={3}
                              value={r.accountName}
                              onChange={(e) => updateRow(r.id, { accountName: e.target.value })}
                              placeholder={data.company.name}
                              className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center"
                            />
                          </td>
                          <td className="p-1 border border-emerald-900 min-w-[170px]">
                            <select
                              value={r.truckId}
                              onChange={(e) => handlePickTruck(r.id, e.target.value)}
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
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                type="text"
                                data-grid-row={idx}
                                data-grid-col={4}
                                value={r.tractorPlate}
                                onChange={(e) => updateRow(r.id, { truckId: '', tractorPlate: e.target.value })}
                                placeholder="بابور"
                                className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums"
                              />
                              <input
                                type="text"
                                data-grid-row={idx}
                                data-grid-col={5}
                                value={r.trailerPlate}
                                onChange={(e) => updateRow(r.id, { truckId: '', trailerPlate: e.target.value })}
                                placeholder="مقطورة"
                                className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums"
                              />
                            </div>
                          </td>
                          <td className="p-1 border border-emerald-900 w-20">
                            <input
                              type="number"
                              data-grid-row={idx}
                              data-grid-col={6}
                              step="0.01"
                              min="0"
                              value={r.cubic}
                              onChange={(e) => updateRow(r.id, { cubic: e.target.value })}
                              onKeyDown={(e) => {
                                if (
                                  editor.sourceKind === 'quarry' &&
                                  e.key === 'Enter' &&
                                  !e.shiftKey &&
                                  !e.ctrlKey &&
                                  !e.altKey
                                ) {
                                  e.preventDefault()
                                  addRowBelow(r.id, 'inherit')
                                }
                              }}
                              placeholder="م3"
                              className="w-full border border-slate-300 rounded px-1 py-1 text-xs text-center tabular-nums font-bold"
                            />
                          </td>
                          <td className="p-1 border border-emerald-900 min-w-[110px]">
                            {editor.sourceKind === 'quarry' ? (
                              <span className="inline-block w-full rounded bg-amber-50 border border-amber-200 px-1.5 py-1 text-xs text-center font-bold text-amber-950">
                                {editor.quarryMaterial.trim() || 'رمل'}
                              </span>
                            ) : (
                              <MaterialComboInput
                                value={r.materialName}
                                onChange={(next) => updateRow(r.id, { materialName: next })}
                                options={allMaterialOptions}
                                dataGridRow={idx}
                                dataGridCol={7}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                                    e.preventDefault()
                                    addRowBelow(r.id, 'inherit')
                                  }
                                }}
                                placeholder="اختر أو اكتب النوع"
                                inputClassName="border border-slate-300 rounded py-1 text-xs text-center font-semibold bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                              />
                            )}
                          </td>
                          <td className="no-print p-1 border border-emerald-900 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => addRowBelow(r.id, 'duplicate')}
                                title="تكرار الصف"
                                className="p-1 rounded text-slate-500 hover:text-emerald-800 hover:bg-emerald-50"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditor((prev) => ({
                                    ...prev,
                                    rows:
                                      prev.rows.length > 1
                                        ? prev.rows.filter((x) => x.id !== r.id)
                                        : prev.rows,
                                  }))
                                }
                                title="حذف الصف"
                                className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>

              {viewMode === 'edit' && (
                <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => addRowBelow(undefined, 'inherit')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold hover:bg-emerald-100"
                  >
                    <Plus className="w-4 h-4" />
                    إضافة إيصال جديد
                  </button>
                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    تنقّل بين الخانات بالأسهم (← → ↑ ↓)، واضغط{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-mono text-[10px]">Enter</kbd>{' '}
                    {editor.sourceKind === 'quarry'
                      ? 'في خانة التكعيب لإضافة إيصال جديد فوراً'
                      : 'في خانة النوع لإضافة إيصال جديد فوراً'}
                  </span>
                </div>
              )}
            </div>

            {/* Print Signatures (3 columns horizontal) */}
            <div className="print-only print-signatures mt-10 pt-4 grid grid-cols-3 gap-6 text-center text-xs">
              <div>
                <div className="font-bold mb-8">الحسابات</div>
                <div className="border-t border-black pt-1">................................</div>
              </div>
              <div>
                <div className="font-bold mb-8">
                  {editor.sourceKind === 'quarry' ? 'مندوب المحجر' : 'مندوب الكسّارة'}
                </div>
                <div className="border-t border-black pt-1">................................</div>
              </div>
              <div>
                <div className="font-bold mb-8">يعتمد / {data.company.name}</div>
                <div className="border-t border-black pt-1">................................</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============== TAB 2: RECONCILIATION & SHORTAGE DETECTOR ============== */}
      {activeTab === 'reconcile' && (
        <div className="space-y-4">
          <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900 flex items-center gap-2">
                <Scale className="w-6 h-6 text-amber-600" />
                مطابقة الكسّارات وكشف المسلبات (العجز)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                مقارنة تلقائية عربية بعربية بين مسحوبات الكسّارة/المحجر والنقلات المسجلة لأصحاب العجل والمواقع (الشركات)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800"
              >
                <Printer className="w-4 h-4" />
                طباعة
              </button>
              <button
                type="button"
                onClick={handleExportRecCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold hover:bg-slate-50"
              >
                <Download className="w-4 h-4" />
                Excel
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">الكسّارة / المحجر</label>
              <select
                value={recPartyId}
                onChange={(e) => setRecPartyId(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-white"
              >
                <option value="">الكل ({suppliers.length})</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">من تاريخ</label>
              <input
                type="date"
                value={recFrom}
                onChange={(e) => setRecFrom(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">إلى تاريخ</label>
              <input
                type="date"
                value={recTo}
                onChange={(e) => setRecTo(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-bold text-slate-500">نقلات الكسّارة / المحجر</div>
              <div className="text-2xl font-extrabold text-emerald-800 tabular-nums mt-1">
                {recSummary.totalCrusherTrips}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 tabular-nums mt-0.5">
                {formatNumber(recSummary.totalCrusherMeters)} م3
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-bold text-slate-500">نقلات أصحاب العجل المسلّمة</div>
              <div className="text-2xl font-extrabold text-brand-900 tabular-nums mt-1">
                {recSummary.totalTruckTrips}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 tabular-nums mt-0.5">
                {formatNumber(recSummary.totalTruckMeters)} م3
              </div>
            </div>
            <div
              className={`rounded-2xl border p-4 shadow-sm ${
                recSummary.shortageTrips > 0
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              <div
                className={`text-xs font-bold ${
                  recSummary.shortageTrips > 0 ? 'text-rose-800' : 'text-emerald-800'
                }`}
              >
                العجز / النقلات المسلّبة
              </div>
              <div
                className={`text-2xl font-extrabold tabular-nums mt-1 ${
                  recSummary.shortageTrips > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {recSummary.shortageTrips} نقلة
              </div>
              <div
                className={`text-[11px] font-bold tabular-nums mt-0.5 ${
                  recSummary.shortageTrips > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {recSummary.shortageTrips > 0
                  ? `عجز ${formatNumber(recSummary.shortageMeters)} م3`
                  : 'مفيش عجز مسجّل ✓'}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-bold text-slate-500">صافي فرق الأمتار</div>
              <div
                className={`text-2xl font-extrabold tabular-nums mt-1 ${
                  Math.abs(recSummary.diffMeters) > 0.01 ? 'text-amber-700' : 'text-emerald-700'
                }`}
                dir="ltr"
              >
                {recSummary.diffMeters > 0 ? '+' : ''}
                {formatNumber(recSummary.diffMeters)} م3
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                (الكسّارة ناقص أصحاب العجل)
              </div>
            </div>
          </div>

          {/* Reconciliation Results */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print-container">
            {recSummary.rows.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-slate-500 text-sm">
                <Scale className="w-10 h-10 text-slate-300 mx-auto" />
                <p>لا توجد إيصالات كسّارات أو صفوف مرتبطة بكسّارة خلال هذه الفترة.</p>
                <p className="text-xs text-slate-400">
                  سجّل كشف الكسّارة في التبويب الأول، واربط الكسّارة في صفوف كشف أصحاب العجل لتظهر المطابقة فوراً.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden no-print divide-y divide-slate-100">
                  {recSummary.rows.map((r) => (
                    <div
                      key={r.key}
                      className={`p-3.5 space-y-2 ${
                        r.status === 'shortage'
                          ? 'bg-rose-50/70'
                          : r.status === 'cubic_diff'
                            ? 'bg-amber-50/60'
                            : r.status === 'surplus'
                              ? 'bg-blue-50/50'
                              : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-slate-900 tabular-nums text-sm" dir="ltr">
                            {r.displayPlate}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {r.ownerNames.join(' / ') || 'غير محدد'}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                            r.status === 'shortage'
                              ? 'bg-rose-600 text-white'
                              : r.status === 'surplus'
                                ? 'bg-blue-100 text-brand-900'
                                : r.status === 'cubic_diff'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {r.status === 'shortage' && <AlertTriangle className="w-3 h-3" />}
                          {r.status === 'matched' && <CheckCircle2 className="w-3 h-3" />}
                          {r.status === 'shortage'
                            ? `عجز ${r.diffTrips} نقلة`
                            : r.status === 'surplus'
                              ? `زيادة ${Math.abs(r.diffTrips)} نقلة`
                              : r.status === 'cubic_diff'
                                ? 'فرق تكعيب'
                                : 'مطابق'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 bg-white/80 rounded-lg p-2 border border-slate-200 text-center text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400">الكسّارة / المحجر</div>
                          <div className="font-bold tabular-nums">
                            {r.crusherTrips} ({formatNumber(r.crusherMeters)})
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">المسلّم (عجل/مواقع)</div>
                          <div className="font-bold tabular-nums">
                            {r.truckTrips} ({formatNumber(r.truckMeters)})
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">فرق م3</div>
                          <div
                            className={`font-extrabold tabular-nums ${
                              r.diffMeters > 0 ? 'text-rose-700' : 'text-slate-800'
                            }`}
                            dir="ltr"
                          >
                            {r.diffMeters > 0 ? '+' : ''}
                            {formatNumber(r.diffMeters)}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        {!recPartyId && r.crusherNames.length > 0 && (
                          <span>
                            <strong>المصدر:</strong> {r.crusherNames.join(' / ')}
                          </span>
                        )}
                        <span>
                          <strong>الأصناف:</strong> {r.materialsSummary}
                        </span>
                        {r.locationsSummary !== '—' && (
                          <span>
                            <strong>المواقع:</strong> {r.locationsSummary}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Print Table */}
                <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
                  <table className="w-full text-xs sm:text-sm border-collapse print-table">
                    <thead className="bg-slate-800 text-white">
                      <tr>
                        <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">السيارة</th>
                        <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">صاحب العجل</th>
                        {!recPartyId && (
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الكسّارة / المحجر</th>
                        )}
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">نقلات المسحوبات</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">أمتار (م3)</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">النقلات المسلّمة</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">أمتار (م3)</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">فرق النقلات</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">فرق الأمتار</th>
                        <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">الحالة</th>
                        <th className="py-2.5 px-3 text-right font-bold">الأصناف</th>
                        <th className="py-2.5 px-3 text-right font-bold">المواقع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {recSummary.rows.map((r) => (
                        <tr
                          key={r.key}
                          className={
                            r.status === 'shortage'
                              ? 'bg-rose-50/80'
                              : r.status === 'cubic_diff'
                                ? 'bg-amber-50/60'
                                : r.status === 'surplus'
                                  ? 'bg-blue-50/40'
                                  : 'bg-white'
                          }
                        >
                          <td className="py-2 px-3 font-extrabold text-slate-900 tabular-nums whitespace-nowrap" dir="ltr">
                            {r.displayPlate}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">{r.ownerNames.join(' / ') || '—'}</td>
                          {!recPartyId && (
                            <td className="py-2 px-3 whitespace-nowrap text-emerald-900 font-semibold">
                              {r.crusherNames.join(' / ') || '—'}
                            </td>
                          )}
                          <td className="py-2 px-3 text-center tabular-nums font-bold text-emerald-800">
                            {r.crusherTrips}
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums">{formatNumber(r.crusherMeters)}</td>
                          <td className="py-2 px-3 text-center tabular-nums font-bold text-brand-900">
                            {r.truckTrips}
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums">{formatNumber(r.truckMeters)}</td>
                          <td
                            className={`py-2 px-3 text-center tabular-nums font-extrabold ${
                              r.diffTrips > 0 ? 'text-rose-700' : r.diffTrips < 0 ? 'text-brand-900' : 'text-emerald-700'
                            }`}
                            dir="ltr"
                          >
                            {r.diffTrips > 0 ? `+${r.diffTrips}` : r.diffTrips}
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums font-bold" dir="ltr">
                            {r.diffMeters > 0 ? `+${formatNumber(r.diffMeters)}` : formatNumber(r.diffMeters)}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                r.status === 'shortage'
                                  ? 'bg-rose-600 text-white'
                                  : r.status === 'surplus'
                                    ? 'bg-blue-100 text-brand-900'
                                    : r.status === 'cubic_diff'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {r.status === 'shortage' && <AlertTriangle className="w-3.5 h-3.5" />}
                              {r.status === 'matched' && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {r.status === 'shortage'
                                ? `عجز ${r.diffTrips} نقلة مسلّبة`
                                : r.status === 'surplus'
                                  ? `زيادة ${Math.abs(r.diffTrips)} نقلة`
                                  : r.status === 'cubic_diff'
                                    ? 'فرق تكعيب'
                                    : 'مطابق'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-600">{r.materialsSummary}</td>
                          <td className="py-2 px-3 text-slate-600">{r.locationsSummary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============== TAB 3: SAVED CRUSHER STATEMENTS ============== */}
      {activeTab === 'list' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
                كشوفات الكسّارات والمحاجر المحفوظة
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                إجمالي {data.crusherStatements.length} كشف محفوظ
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => openNewStatement()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                كشف كسّارة جديد
              </button>
            )}
          </div>

          {data.crusherStatements.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <Mountain className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-slate-500 text-sm">لا توجد كشوفات كسّارات أو محاجر محفوظة بعد.</p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => openNewStatement()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold"
                >
                  <Plus className="w-4 h-4" />
                  إنشاء أول كشف كسّارة
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {data.crusherStatements.map((stmt) => {
                const p = partyMap.get(stmt.partyId)
                const kind = stmt.sourceKind ?? inferCrusherSourceKind(p?.name, stmt.rows)
                const cardHeading = formatWithdrawalsHeading(kind, p?.name)
                const s = calcCrusherStatementSummary({
                  rows: stmt.rows,
                  materialPrices: stmt.materialPrices,
                  previousBalance: stmt.previousBalance,
                  paymentAmount: stmt.paymentAmount,
                  sourceKind: kind,
                  singleMaterialName: kind === 'quarry' ? stmt.rows[0]?.materialName : undefined,
                })
                return (
                  <div
                    key={stmt.id}
                    className="bg-white rounded-2xl border border-emerald-200 shadow-sm overflow-hidden flex flex-col justify-between hover:border-emerald-500 transition-colors"
                  >
                    <div>
                      <div
                        className={`border-b px-4 py-2.5 flex items-center justify-between gap-2 ${
                          kind === 'quarry'
                            ? 'bg-amber-50 border-amber-200'
                            : 'bg-emerald-100/80 border-emerald-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-extrabold text-emerald-950 text-sm block truncate">
                            {cardHeading}
                          </span>
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              kind === 'quarry'
                                ? 'bg-amber-200/80 text-amber-950'
                                : 'bg-emerald-200/80 text-emerald-950'
                            }`}
                          >
                            {kind === 'quarry'
                              ? `محجر • ${stmt.rows[0]?.materialName || 'خامة واحدة'}`
                              : 'كسّارة'}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                            stmt.status === 'settled'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {stmt.status === 'settled' ? 'مسدّد' : 'مفتوح'}
                        </span>
                      </div>
                      <div className="p-4 space-y-2.5 text-xs">
                        <div className="text-slate-500 tabular-nums">
                          من {formatDate(stmt.periodFrom)} إلى {formatDate(stmt.periodTo)}
                        </div>
                        <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
                          <div>
                            <div className="text-slate-400">الإيصالات</div>
                            <div className="font-extrabold text-slate-900 text-sm tabular-nums">
                              {s.totalTrips}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">الأمتار</div>
                            <div className="font-extrabold text-emerald-800 text-sm tabular-nums">
                              {formatNumber(s.totalCubic)} م3
                            </div>
                          </div>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-100">
                          <span className="text-slate-500">إجمالي الفترة:</span>
                          <span className="font-bold tabular-nums">{formatMoney(s.periodTotal)} ج.م</span>
                        </div>
                        <div className="flex justify-between text-sm font-extrabold text-emerald-950">
                          <span>المتبقي:</span>
                          <span className="tabular-nums">{formatMoney(s.remaining)} ج.م</span>
                        </div>
                      </div>
                    </div>

                    <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openExistingStatement(stmt, 'view')}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        فتح / طباعة
                      </button>
                      <button
                        type="button"
                        onClick={() => openReconcileForStatement(stmt)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-bold"
                        title="مطابقة وكشف المسلبات"
                      >
                        <Scale className="w-3.5 h-3.5" />
                      </button>
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => openExistingStatement(stmt, 'edit')}
                            className="p-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-blue-50"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(stmt)}
                            className="p-2 rounded-xl bg-white border border-slate-300 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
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

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف كشف كسّارة / محجر"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف كشف "${partyMap.get(deleteTarget.partyId)?.name ?? ''}" للفترة من ${formatDate(deleteTarget.periodFrom)} إلى ${formatDate(deleteTarget.periodTo)}؟`
            : ''
        }
        confirmLabel="حذف"
        danger
        onConfirm={() => {
          if (deleteTarget) {
            deleteCrusherStatement(deleteTarget.id)
              .then(() => setFeedback({ type: 'success', text: 'تم حذف كشف الكسّارة بنجاح.' }))
              .catch(() => {})
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
