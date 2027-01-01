import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Copy,
  Download,
  Eye,
  FastForward,
  FileDown,
  FileText,
  FolderOpen,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  Truck as TruckIcon,
  UserPlus,
  X,
  Zap,
} from 'lucide-react'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'
import type {
  Party,
  StatementStatus,
  TruckStatement,
  TruckStatementCustody,
  TruckStatementRow,
} from '../types'
import {
  calcTruckStatementRow,
  calcTruckStatementSummary,
  getUniqueLocations,
  round2,
} from '../lib/calc'
import { exportCsv, openExternalUrl } from '../lib/exportCsv'
import { exportTruckStatementPdf } from '../lib/exportPdf'
import { formatDate, formatMoney, formatNumber, makeId } from '../lib/format'
import { handleGridKeyDown } from '../lib/gridNav'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { AlBadrLogo } from '../components/AlBadrLogo'
import { MaterialComboInput } from '../components/MaterialComboInput'
import { OwnerEditModal } from '../components/OwnerEditModal'

interface EditorState {
  id?: string
  statementNo?: number
  partyId: string
  issueDate: string
  periodFrom: string
  periodTo: string
  previousBalance: string
  custodyDeduction: string
  paymentOnAccount: string
  status: StatementStatus
  notes: string
  rows: Array<{
    id: string
    truckId: string
    tractorPlate: string
    trailerPlate: string
    tripsCount: string
    cubic: string
    discount: string
    unitPrice: string
    materialName: string
    location: string
    crusherPartyId: string
  }>
  custodies: Array<{
    id: string
    custodyDate: string
    amount: string
    notes: string
  }>
}

function emptyRow(defaultMaterial = '', defaultLocation = '') {
  return {
    id: makeId(),
    truckId: '',
    tractorPlate: '',
    trailerPlate: '',
    tripsCount: '1',
    cubic: '',
    discount: '0',
    unitPrice: '',
    materialName: defaultMaterial,
    location: defaultLocation,
    crusherPartyId: '',
  }
}

function formatStatementNo(n?: number): string {
  if (!n) return 'جديد'
  return String(n).padStart(6, '0')
}

function normalizeSearchText(v: string): string {
  return v
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
}

export function TruckStatements() {
  const { profile } = useAuth()
  const {
    data,
    upsertParty,
    ensureTruckByPlate,
    ensureMaterialByName,
    saveTruckStatement,
    deleteTruckStatement,
  } = useStore()
  const canWrite = profile?.role !== 'viewer'
  const [searchParams, setSearchParams] = useSearchParams()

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
  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p])), [data.parties])
  const materialOptions = useMemo(() => data.materials.map((m) => m.name), [data.materials])
  const locations = useMemo(
    () => getUniqueLocations(data.trips, data.truckStatements),
    [data.trips, data.truckStatements],
  )

  const [partyFilter, setPartyFilter] = useState(searchParams.get('partyId') ?? '')
  const [searchQuery, setSearchQuery] = useState('')
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [mode, setMode] = useState<'list' | 'edit' | 'view'>('list')
  const [saving, setSaving] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackTone, setFeedbackTone] = useState<'info' | 'success' | 'error'>('info')
  const [showCrusherInPrint, setShowCrusherInPrint] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TruckStatement | null>(null)
  const [editOwnerTarget, setEditOwnerTarget] = useState<Party | null>(null)

  // Quick-add truck owner inline panel
  const [showQuickOwner, setShowQuickOwner] = useState(false)
  const [quickOwnerName, setQuickOwnerName] = useState('')
  const [quickOwnerPhone, setQuickOwnerPhone] = useState('')
  const [quickOwnerSaving, setQuickOwnerSaving] = useState(false)
  const [quickOwnerError, setQuickOwnerError] = useState<string | null>(null)

  // Refs for instant Excel-speed focus, auto-open, and save-and-print
  const autoOpenedRef = useRef(false)
  const pendingPrintRef = useRef(false)
  const pendingFocusRowId = useRef<string | null>(null)
  const rowTripsInputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    const pid = searchParams.get('partyId')
    if (pid) setPartyFilter(pid)
  }, [searchParams])

  useEffect(() => {
    if (mode === 'view' && pendingPrintRef.current) {
      pendingPrintRef.current = false
      const timer = window.setTimeout(() => window.print(), 250)
      return () => window.clearTimeout(timer)
    }
  }, [mode, editor?.id])

  useEffect(() => {
    if (pendingFocusRowId.current && mode === 'edit') {
      const targetId = pendingFocusRowId.current
      const el = rowTripsInputRefs.current[targetId]
      if (el) {
        pendingFocusRowId.current = null
        el.focus()
        el.select()
      }
    }
  }, [editor?.rows, mode])

  const filteredStatements = useMemo(() => {
    const q = normalizeSearchText(searchQuery)
    const tokens = q ? q.split(' ').filter(Boolean) : []
    return data.truckStatements.filter((s) => {
      if (partyFilter && s.partyId !== partyFilter) return false
      if (tokens.length > 0) {
        const ownerName = partyMap.get(s.partyId)?.name ?? ''
        const statusLabel = s.status === 'settled' ? 'تمت التصفية' : 'مفتوح'
        const rowsText = s.rows
          .map((r) => `${r.tractorPlate} ${r.trailerPlate ?? ''} ${r.materialName} ${r.location}`)
          .join(' ')
        const haystack = normalizeSearchText(
          [
            ownerName,
            String(s.statementNo),
            formatStatementNo(s.statementNo),
            s.issueDate,
            s.periodFrom,
            s.periodTo,
            formatDate(s.issueDate),
            formatDate(s.periodFrom),
            formatDate(s.periodTo),
            s.notes ?? '',
            statusLabel,
            rowsText,
          ].join(' '),
        )
        if (!tokens.every((tok) => haystack.includes(tok))) return false
      }
      return true
    })
  }, [data.truckStatements, partyFilter, searchQuery, partyMap])

  const suggestPreviousBalance = useCallback(
    (partyId: string, excludeId?: string): number => {
      const previous = data.truckStatements
        .filter((s) => s.partyId === partyId && s.id !== excludeId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.statementNo - a.statementNo)
      if (previous.length > 0) {
        return calcTruckStatementSummary(previous[0]).remaining
      }
      return round2(partyMap.get(partyId)?.openingBalance ?? 0)
    },
    [data.truckStatements, partyMap],
  )

  const suggestPreviousCustody = useCallback(
    (partyId: string, excludeId?: string): number => {
      const previous = data.truckStatements
        .filter((s) => s.partyId === partyId && s.id !== excludeId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.statementNo - a.statementNo)
      if (previous.length > 0) {
        return calcTruckStatementSummary(previous[0]).custodyTotal
      }
      return 0
    },
    [data.truckStatements],
  )

  const openNewStatement = useCallback(
    (presetPartyId?: string, allowEmpty = false) => {
      const targetPartyId = allowEmpty
        ? (presetPartyId ?? '')
        : presetPartyId || partyFilter || truckOwners[0]?.id || data.parties[0]?.id || ''
      const today = new Date().toISOString().slice(0, 10)
      const monthStart = `${today.slice(0, 7)}-01`
      const prevBal = targetPartyId ? suggestPreviousBalance(targetPartyId) : 0
      const prevCustody = targetPartyId ? suggestPreviousCustody(targetPartyId) : 0
      const defaultTruck = targetPartyId
        ? data.trucks.find((t) => t.supplierId === targetPartyId)
        : undefined

      const initialRow = emptyRow('', locations[0] ?? '')
      if (defaultTruck) {
        initialRow.truckId = defaultTruck.id
        initialRow.tractorPlate = defaultTruck.plate
        initialRow.trailerPlate = defaultTruck.trailerPlate ?? ''
        initialRow.cubic = String(defaultTruck.capacityM3)
      }

      setEditor({
        partyId: targetPartyId,
        issueDate: today,
        periodFrom: monthStart,
        periodTo: today,
        previousBalance: String(prevBal),
        custodyDeduction: String(prevCustody),
        paymentOnAccount: '0',
        status: 'open',
        notes: '',
        rows: [initialRow],
        custodies: [],
      })
      setShowQuickOwner(false)
      setQuickOwnerError(null)
      setFeedback(null)
      setFeedbackTone('info')
      setMode('edit')
    },
    [partyFilter, truckOwners, data.parties, data.trucks, data.materials, locations, suggestPreviousBalance, suggestPreviousCustody],
  )

  // Auto-open fast entry sheet on initial load (unless viewer or ?partyId / ?tab=list)
  useEffect(() => {
    const wantsNew = searchParams.get('new') === '1'
    if (wantsNew && canWrite) {
      openNewStatement()
      const next = new URLSearchParams(searchParams)
      next.delete('new')
      setSearchParams(next, { replace: true })
      autoOpenedRef.current = true
      return
    }
    if (autoOpenedRef.current) return
    autoOpenedRef.current = true
    if (canWrite && !searchParams.get('partyId') && searchParams.get('tab') !== 'list') {
      openNewStatement()
    }
  }, [canWrite, openNewStatement, searchParams, setSearchParams])

  const openExistingStatement = (stmt: TruckStatement, targetMode: 'view' | 'edit') => {
    setEditor({
      id: stmt.id,
      statementNo: stmt.statementNo,
      partyId: stmt.partyId,
      issueDate: stmt.issueDate,
      periodFrom: stmt.periodFrom,
      periodTo: stmt.periodTo,
      previousBalance: String(stmt.previousBalance),
      custodyDeduction: String(stmt.custodyDeduction ?? 0),
      paymentOnAccount: String(stmt.paymentOnAccount),
      status: stmt.status,
      notes: stmt.notes ?? '',
      rows: stmt.rows.map((r) => ({
        id: r.id,
        truckId: r.truckId ?? '',
        tractorPlate: r.tractorPlate,
        trailerPlate: r.trailerPlate ?? '',
        tripsCount: String(r.tripsCount),
        cubic: String(r.cubic),
        discount: String(r.discount),
        unitPrice: String(r.unitPrice),
        materialName: r.materialName,
        location: r.location,
        crusherPartyId: r.crusherPartyId ?? '',
      })),
      custodies: stmt.custodies.map((c) => ({
        id: c.id,
        custodyDate: c.custodyDate,
        amount: String(c.amount),
        notes: c.notes ?? '',
      })),
    })
    setShowQuickOwner(false)
    setQuickOwnerError(null)
    setFeedback(null)
    setFeedbackTone('info')
    setMode(targetMode)
  }

  const addRowBelow = (afterRowId?: string, rowMode: 'inherit' | 'duplicate' = 'inherit') => {
    if (!editor) return
    const idx = afterRowId
      ? editor.rows.findIndex((r) => r.id === afterRowId)
      : editor.rows.length - 1
    const baseRow = idx >= 0 ? editor.rows[idx] : editor.rows[editor.rows.length - 1]
    const newId = makeId()

    const nextRow =
      rowMode === 'duplicate' && baseRow
        ? { ...baseRow, id: newId }
        : {
            id: newId,
            truckId: baseRow?.truckId ?? '',
            tractorPlate: baseRow?.tractorPlate ?? '',
            trailerPlate: baseRow?.trailerPlate ?? '',
            tripsCount: '1',
            cubic: baseRow?.cubic ?? '',
            discount: '0',
            unitPrice: '',
            materialName: baseRow?.materialName || data.materials[0]?.name || '',
            location: '',
            crusherPartyId: baseRow?.crusherPartyId ?? '',
          }

    const nextRows = [...editor.rows]
    const insertAt = idx >= 0 ? idx + 1 : nextRows.length
    nextRows.splice(insertAt, 0, nextRow)
    pendingFocusRowId.current = newId
    setEditor({ ...editor, rows: nextRows })
  }

  const handleQuickAddOwner = async () => {
    const trimmedName = quickOwnerName.trim()
    if (trimmedName.length < 2) {
      setQuickOwnerError('اكتب اسم صاحب العجل (حرفين على الأقل).')
      return
    }
    setQuickOwnerSaving(true)
    setQuickOwnerError(null)
    try {
      const saved = await upsertParty({
        id: makeId(),
        name: trimmedName,
        type: 'truck_owner',
        phone: quickOwnerPhone.trim() || undefined,
        openingBalance: 0,
      })
      if (editor) {
        setEditor({
          ...editor,
          partyId: saved.id,
          previousBalance: '0',
          custodyDeduction: '0',
        })
      }
      setQuickOwnerName('')
      setQuickOwnerPhone('')
      setShowQuickOwner(false)
      setFeedbackTone('success')
      setFeedback(`تمت إضافة صاحب العجل "${saved.name}" واختياره في الكشف مباشرة.`)
    } catch (err) {
      setQuickOwnerError(err instanceof Error ? err.message : 'تعذر إضافة صاحب العجل.')
    } finally {
      setQuickOwnerSaving(false)
    }
  }

  const handlePartySelect = (nextPartyId: string) => {
    if (!editor) return
    const nextPrev = editor.id ? Number(editor.previousBalance) || 0 : suggestPreviousBalance(nextPartyId)
    const nextCustody = editor.id
      ? Number(editor.custodyDeduction) || 0
      : suggestPreviousCustody(nextPartyId)
    let nextRows = editor.rows
    if (!editor.id && nextPartyId && editor.rows.length > 0 && !editor.rows[0].tractorPlate.trim()) {
      const defaultTruck = data.trucks.find((t) => t.supplierId === nextPartyId)
      if (defaultTruck) {
        nextRows = editor.rows.map((r, i) =>
          i === 0
            ? {
                ...r,
                truckId: defaultTruck.id,
                tractorPlate: defaultTruck.plate,
                trailerPlate: defaultTruck.trailerPlate ?? '',
                cubic: String(defaultTruck.capacityM3),
              }
            : r,
        )
      }
    }
    setEditor({
      ...editor,
      partyId: nextPartyId,
      previousBalance: String(nextPrev),
      custodyDeduction: String(nextCustody),
      rows: nextRows,
    })
  }

  const updateRow = (rowId: string, patch: Partial<EditorState['rows'][number]>) => {
    if (!editor) return
    setEditor({
      ...editor,
      rows: editor.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    })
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

  const handleImportFromTrips = () => {
    if (!editor || !editor.partyId) return
    const ownedTruckIds = new Set(
      data.trucks.filter((t) => t.supplierId === editor.partyId).map((t) => t.id),
    )
    const matMap = new Map(data.materials.map((m) => [m.id, m.name]))
    const truckMap = new Map(data.trucks.map((t) => [t.id, t]))

    const matchingTrips = data.trips.filter((t) => {
      if (editor.periodFrom && t.date < editor.periodFrom) return false
      if (editor.periodTo && t.date > editor.periodTo) return false
      return (
        t.supplierId === editor.partyId ||
        t.customerId === editor.partyId ||
        (t.truckId && ownedTruckIds.has(t.truckId))
      )
    })

    if (matchingTrips.length === 0) {
      setFeedback('لا توجد نقلات مسجلة في سجل البونات لهذه الجهة أو سياراتها خلال هذه الفترة.')
      return
    }

    const grouped = new Map<
      string,
      {
        truckId: string
        tractorPlate: string
        trailerPlate: string
        tripsCount: number
        cubicSum: number
        discountSum: number
        unitPrice: number
        materialName: string
        location: string
        crusherPartyId: string
      }
    >()

    for (const t of matchingTrips) {
      const tr = truckMap.get(t.truckId)
      const tractor = tr?.plate ?? '—'
      const trailer = tr?.trailerPlate ?? ''
      const matName = matMap.get(t.materialId) ?? 'خامة'
      const price = t.purchasePrice || t.salePrice
      const key = `${t.truckId}|${tractor}|${matName}|${t.location}|${price}|${t.supplierId ?? ''}`
      const cur = grouped.get(key)
      if (cur) {
        cur.tripsCount += 1
        cur.cubicSum += t.cubic
        cur.discountSum += t.discount
      } else {
        grouped.set(key, {
          truckId: t.truckId,
          tractorPlate: tractor,
          trailerPlate: trailer,
          tripsCount: 1,
          cubicSum: t.cubic,
          discountSum: t.discount,
          unitPrice: price,
          materialName: matName,
          location: t.location,
          crusherPartyId: t.supplierId ?? '',
        })
      }
    }

    const importedRows = Array.from(grouped.values()).map((g) => ({
      id: makeId(),
      truckId: g.truckId,
      tractorPlate: g.tractorPlate,
      trailerPlate: g.trailerPlate,
      tripsCount: String(g.tripsCount),
      cubic: String(round2(g.cubicSum / g.tripsCount)),
      discount: String(round2(g.discountSum)),
      unitPrice: String(g.unitPrice),
      materialName: g.materialName,
      location: g.location,
      crusherPartyId: g.crusherPartyId,
    }))

    setEditor({ ...editor, rows: importedRows })
    setFeedback(`تم استيراد وتجميع ${matchingTrips.length} نقلة في ${importedRows.length} صفوف تلقائياً.`)
  }

  const parsedRows: TruckStatementRow[] = useMemo(() => {
    if (!editor) return []
    return editor.rows.map((r, idx) => ({
      id: r.id,
      sortOrder: idx + 1,
      truckId: r.truckId || undefined,
      tractorPlate: r.tractorPlate.trim(),
      trailerPlate: r.trailerPlate.trim() || undefined,
      tripsCount: Number(r.tripsCount) || 0,
      cubic: Number(r.cubic) || 0,
      discount: Number(r.discount) || 0,
      unitPrice: Number(r.unitPrice) || 0,
      materialName: r.materialName.trim(),
      location: r.location.trim(),
      crusherPartyId: r.crusherPartyId || undefined,
    }))
  }, [editor])

  const parsedCustodies: TruckStatementCustody[] = useMemo(() => {
    if (!editor) return []
    return editor.custodies.map((c) => ({
      id: c.id,
      custodyDate: c.custodyDate,
      amount: Number(c.amount) || 0,
      notes: c.notes.trim() || undefined,
    }))
  }, [editor])

  const summary = useMemo(
    () =>
      calcTruckStatementSummary({
        rows: parsedRows,
        custodies: parsedCustodies,
        previousBalance: Number(editor?.previousBalance) || 0,
        custodyDeduction: Number(editor?.custodyDeduction) || 0,
        paymentOnAccount: Number(editor?.paymentOnAccount) || 0,
      }),
    [
      parsedRows,
      parsedCustodies,
      editor?.previousBalance,
      editor?.custodyDeduction,
      editor?.paymentOnAccount,
    ],
  )

  const handleSave = async (afterAction: 'view' | 'print' | 'next' = 'view') => {
    if (!editor || !editor.partyId) {
      setFeedbackTone('error')
      setFeedback('برجاء اختيار صاحب العجل / الجهة أولاً.')
      return
    }
    const validRows = parsedRows.filter((r) => r.tractorPlate || r.tripsCount > 0 || r.location)
    if (validRows.length === 0) {
      setFeedbackTone('error')
      setFeedback('برجاء إضافة صف واحد على الأقل في الجدول.')
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const saved = await saveTruckStatement({
        id: editor.id,
        statementNo: editor.statementNo,
        partyId: editor.partyId,
        issueDate: editor.issueDate,
        periodFrom: editor.periodFrom,
        periodTo: editor.periodTo,
        previousBalance: Number(editor.previousBalance) || 0,
        custodyDeduction: Number(editor.custodyDeduction) || 0,
        paymentOnAccount: Number(editor.paymentOnAccount) || 0,
        status: editor.status,
        notes: editor.notes.trim() || undefined,
        rows: validRows,
        custodies: parsedCustodies.filter((c) => c.amount > 0),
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
          void ensureTruckByPlate(r.tractorPlate, r.trailerPlate, r.cubic, editor.partyId).catch(() => {})
        }
        const matKey = r.materialName.trim().replace(/\s+/g, ' ')
        if (matKey && !seenMaterials.has(matKey)) {
          seenMaterials.add(matKey)
          void ensureMaterialByName(matKey).catch(() => {})
        }
      }
      const noLabel = formatStatementNo(saved.statementNo)
      if (afterAction === 'next') {
        openNewStatement('', true)
        setFeedbackTone('success')
        setFeedback(`تم حفظ الكشف رقم Nº ${noLabel} بنجاح — جاهز لصاحب العجل التالي.`)
      } else {
        if (afterAction === 'print') {
          pendingPrintRef.current = true
        }
        openExistingStatement(saved, 'view')
        setFeedbackTone('success')
        setFeedback(`تم حفظ الكشف رقم Nº ${noLabel} بنجاح في قاعدة البيانات.`)
      }
    } catch (e) {
      setFeedbackTone('error')
      setFeedback(e instanceof Error ? e.message : 'تعذر حفظ الكشف.')
    } finally {
      setSaving(false)
    }
  }

  const handleExport = () => {
    if (!editor) return
    const pName = partyMap.get(editor.partyId)?.name ?? ''
    const headers = [
      'بابور',
      'مقطورة',
      'عدد النقلات',
      'التكعيب',
      'الخصم',
      'إجمالي الأمتار',
      'السعر',
      'الإجمالي',
      'نوع النقل',
      'الموقع',
    ]
    const rows = parsedRows.map((r) => {
      const c = calcTruckStatementRow(r)
      return [
        r.tractorPlate,
        r.trailerPlate ?? '',
        r.tripsCount,
        r.cubic,
        r.discount,
        c.totalMeters,
        r.unitPrice,
        c.total,
        r.materialName,
        r.location,
      ]
    })
    rows.push([])
    rows.push(['إجمالي المستحق', summary.dueTotal])
    rows.push(['رصيد سابق', summary.previousBalance])
    rows.push(['المجموع', summary.grandTotal])
    rows.push(['عُهدة', summary.custodyDeduction])
    rows.push(['دفعة من الحساب', summary.paymentOnAccount])
    rows.push(['المتبقي', summary.remaining])
    if (parsedCustodies.length > 0) {
      rows.push([])
      rows.push(['عُهدة جديدة وتاريخها (للحساب القادم)'])
      rows.push(['المبلغ', 'التاريخ', 'بيان / طريقة الصرف'])
      for (const c of parsedCustodies) {
        rows.push([c.amount, formatDate(c.custodyDate), c.notes ?? ''])
      }
      rows.push(['إجمالي العُهدة الجديدة', summary.custodyTotal])
    }
    exportCsv(`truck-statement-${formatStatementNo(editor.statementNo)}-${pName}.csv`, headers, rows)
  }

  const handleExportPdf = async () => {
    if (!editor) return
    setExportingPdf(true)
    setFeedback(null)
    try {
      const partyName = partyMap.get(editor.partyId)?.name ?? ''
      const crusherNameById = new Map(suppliers.map((s) => [s.id, s.name]))
      const savedPath = await exportTruckStatementPdf({
        company: data.company,
        statementNoLabel: formatStatementNo(editor.statementNo),
        partyName,
        issueDate: editor.issueDate,
        periodFrom: editor.periodFrom,
        periodTo: editor.periodTo,
        notes: editor.notes.trim() || undefined,
        rows: parsedRows,
        custodies: parsedCustodies.filter((c) => c.amount > 0),
        summary,
        showCrusher: showCrusherInPrint,
        crusherNameById,
      })
      if (savedPath) {
        setFeedbackTone('success')
        setFeedback('تم حفظ كشف الحساب كملف PDF على الجهاز بنجاح.')
      }
    } catch (e) {
      setFeedbackTone('error')
      setFeedback(e instanceof Error ? e.message : 'تعذر حفظ ملف PDF على الجهاز.')
    } finally {
      setExportingPdf(false)
    }
  }

  const handleWhatsApp = () => {
    if (!editor) return
    const party = partyMap.get(editor.partyId)
    const lines = [
      `*${data.company.name}*`,
      `كشف حساب رقم: ${formatStatementNo(editor.statementNo)}`,
      `الجهة: ${party?.name ?? '—'}`,
      `الفترة: من ${formatDate(editor.periodFrom)} إلى ${formatDate(editor.periodTo)}`,
      `إجمالي النقلات: ${summary.totalTrips} (${formatNumber(summary.totalMeters)} م3)`,
      `------------------`,
      `إجمالي المستحق: ${formatMoney(summary.dueTotal)} ج.م`,
      `رصيد سابق: ${formatMoney(summary.previousBalance)} ج.م`,
      `المجموع: ${formatMoney(summary.grandTotal)} ج.م`,
      `عُهدة: ${formatMoney(summary.custodyDeduction)} ج.م`,
      `دفعة من الحساب: ${formatMoney(summary.paymentOnAccount)} ج.م`,
      `*المتبقي: ${formatMoney(summary.remaining)} ج.م*`,
    ]
    if (summary.custodyTotal > 0) {
      lines.push(`عُهدة جديدة (للحساب القادم): ${formatMoney(summary.custodyTotal)} ج.م`)
    }
    lines.push(`------------------`)
    lines.push(`ت: ${data.company.phones}`)
    void openExternalUrl(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`)
  }

  const modeSwitcher = (
    <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5">
      <div className="flex flex-wrap items-center gap-1.5 flex-1">
        {canWrite && (
          <button
            type="button"
            onClick={() => openNewStatement()}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex-1 sm:flex-initial ${
              mode === 'edit' && !editor?.id
                ? 'bg-brand-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-blue-50 hover:text-brand-900'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>إدخال سريع (كشف جديد)</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setMode('list')
            setEditor(null)
            setFeedback(null)
            setShowQuickOwner(false)
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex-1 sm:flex-initial ${
            mode === 'list'
              ? 'bg-brand-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FolderOpen className="w-4 h-4 shrink-0" />
          <span>الكشوفات المحفوظة ({data.truckStatements.length})</span>
        </button>
      </div>
    </div>
  )

  // ============== LIST VIEW ==============
  if (mode === 'list' || !editor) {
    const totalAllDue = round2(
      filteredStatements.reduce((s, st) => s + calcTruckStatementSummary(st).remaining, 0),
    )

    return (
      <div className="space-y-4">
        {modeSwitcher}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">
              كشوفات أصحاب العجل (الجرارات)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              نموذج شركة البدر الأزرق المجمّع — جدول ديناميكي يتظبط تلقائياً على عدد الصفوف
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => openNewStatement()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>كشف حساب جديد</span>
            </button>
          )}
        </div>

        {/* Filter & summary bar */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم، رقم الكشف، رقم العربية، الموقع، الخامة..."
                aria-label="بحث في الكشوفات المحفوظة"
                className="w-full border border-slate-300 rounded-xl pr-9 pl-8 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 absolute left-1.5 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 sm:w-auto lg:w-auto">
              <div className="flex items-center gap-2 sm:w-64 lg:w-72 flex-1">
                <label className="text-xs font-bold text-slate-600 shrink-0">صاحب العجل:</label>
                <select
                  value={partyFilter}
                  onChange={(e) => {
                    setPartyFilter(e.target.value)
                    if (e.target.value) setSearchParams({ partyId: e.target.value }, { replace: true })
                    else setSearchParams({}, { replace: true })
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">الكل ({data.truckStatements.length} كشف)</option>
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
                    <optgroup label="أصحاب المخازن (المشاون)">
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
              {canWrite && partyFilter && partyMap.get(partyFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = partyMap.get(partyFilter)
                    if (target) setEditOwnerTarget(target)
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold shrink-0"
                  title="تعديل بيانات صاحب العجل"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">تعديل بياناته</span>
                </button>
              )}
            </div>
          </div>
          <div className="text-xs sm:text-sm px-2 flex items-center justify-between lg:justify-end gap-2 shrink-0">
            {(searchQuery.trim() || partyFilter) && (
              <span className="text-[11px] font-bold bg-blue-50 text-brand-900 border border-blue-200 px-2 py-0.5 rounded-full tabular-nums">
                {filteredStatements.length} كشف
              </span>
            )}
            <div>
              <span className="text-slate-500">إجمالي المتبقي: </span>
              <span className="font-extrabold text-brand-900 tabular-nums">
                {formatMoney(totalAllDue)} ج.م
              </span>
            </div>
          </div>
        </div>

        {/* Statements Grid */}
        {filteredStatements.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <TruckIcon className="w-10 h-10 text-slate-300 mx-auto" />
            {data.truckStatements.length > 0 && (searchQuery.trim() || partyFilter) ? (
              <>
                <p className="text-slate-600 text-sm font-semibold">
                  لا توجد كشوفات مطابقة للبحث.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setPartyFilter('')
                    setSearchParams({}, { replace: true })
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold"
                >
                  <X className="w-4 h-4" />
                  مسح البحث والفلتر
                </button>
              </>
            ) : (
              <>
                <p className="text-slate-500 text-sm">لا توجد كشوفات محفوظة بعد.</p>
                <button
                  type="button"
                  onClick={() => openNewStatement()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold"
                >
                  <Plus className="w-4 h-4" />
                  إنشاء أول كشف حساب
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredStatements.map((stmt) => {
              const p = partyMap.get(stmt.partyId)
              const s = calcTruckStatementSummary(stmt)
              return (
                <div
                  key={stmt.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between hover:border-brand-500 transition-colors"
                >
                  <div>
                    <div className="bg-blue-50/70 border-b border-blue-100 px-4 py-2.5 flex items-center justify-between gap-2">
                      <span className="font-extrabold text-rose-700 tabular-nums text-sm" dir="ltr">
                        Nº {formatStatementNo(stmt.statementNo)}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          stmt.status === 'settled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {stmt.status === 'settled' ? 'تمت التصفية' : 'مفتوح'}
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-extrabold text-base text-slate-900 leading-snug">
                            {p?.name ?? '—'}
                          </h3>
                          {canWrite && p && (
                            <button
                              type="button"
                              onClick={() => setEditOwnerTarget(p)}
                              className="p-1 rounded-lg text-slate-400 hover:text-amber-800 hover:bg-amber-50 shrink-0"
                              title="تعديل بيانات صاحب العجل"
                              aria-label="تعديل بيانات صاحب العجل"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          من {formatDate(stmt.periodFrom)} إلى {formatDate(stmt.periodTo)}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-xs">
                        <div>
                          <div className="text-slate-400">النقلات</div>
                          <div className="font-extrabold text-slate-800 tabular-nums mt-0.5">
                            {s.totalTrips}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">الأمتار</div>
                          <div className="font-extrabold text-slate-800 tabular-nums mt-0.5">
                            {formatNumber(s.totalMeters)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">الصفوف</div>
                          <div className="font-extrabold text-slate-800 tabular-nums mt-0.5">
                            {stmt.rows.length}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs pt-1 border-t border-slate-100">
                        <div className="flex justify-between">
                          <span className="text-slate-500">إجمالي المستحق:</span>
                          <span className="font-bold tabular-nums">{formatMoney(s.dueTotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">عُهدة + دفعات:</span>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {formatMoney(s.custodyDeduction + s.paymentOnAccount)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm pt-1 border-t border-slate-100">
                          <span className="font-extrabold text-brand-900">المتبقي:</span>
                          <span className="font-extrabold text-brand-900 tabular-nums">
                            {formatMoney(s.remaining)} ج.م
                          </span>
                        </div>
                        {s.custodyTotal > 0 && (
                          <div className="flex justify-between pt-1 border-t border-dashed border-amber-200 text-amber-800">
                            <span>عُهدة جديدة (للحساب القادم):</span>
                            <span className="font-bold tabular-nums">
                              {formatMoney(s.custodyTotal)} ج.م
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openExistingStatement(stmt, 'view')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      فتح / طباعة
                    </button>
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => openExistingStatement(stmt, 'edit')}
                          className="p-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-brand-900"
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

        <ConfirmDialog
          open={deleteTarget !== null}
          title="حذف كشف حساب"
          message={
            deleteTarget
              ? `هل أنت متأكد من حذف الكشف رقم Nº ${formatStatementNo(deleteTarget.statementNo)}؟`
              : ''
          }
          confirmLabel="حذف"
          danger
          onConfirm={() => {
            if (deleteTarget) deleteTruckStatement(deleteTarget.id)
          }}
          onCancel={() => setDeleteTarget(null)}
        />

        <OwnerEditModal
          open={editOwnerTarget !== null}
          party={editOwnerTarget}
          onClose={() => setEditOwnerTarget(null)}
          onSaved={(saved) => {
            setFeedbackTone('success')
            setFeedback(`تم تحديث بيانات "${saved.name}" بنجاح.`)
          }}
        />
      </div>
    )
  }

  // ============== EDITOR / PRINT VIEW (BLUE AL-BADR FORM) ==============
  const selectedParty = partyMap.get(editor.partyId)

  return (
    <div className="space-y-4">
      {modeSwitcher}
      {/* Toolbar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode('list')
              setEditor(null)
              setFeedback(null)
              setShowQuickOwner(false)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold hover:bg-slate-50"
          >
            <ArrowRight className="w-4 h-4" />
            العودة للقائمة
          </button>
          <span className="text-sm font-extrabold text-brand-900">
            {mode === 'view' ? 'عرض وطباعة كشف' : editor.id ? 'تعديل كشف' : 'تصفية سريعة'}{' '}
            <span className="text-rose-700 tabular-nums" dir="ltr">
              Nº {formatStatementNo(editor.statementNo)}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {mode === 'view' ? (
            <>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-sm font-bold hover:bg-amber-600 shadow-sm"
                >
                  <Pencil className="w-4 h-4" />
                  تعديل
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800 shadow-sm"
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
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-900 text-white text-sm font-extrabold hover:bg-brand-800 disabled:opacity-60 shadow-sm"
              >
                <Printer className="w-4 h-4" />
                {saving ? 'جاري الحفظ...' : 'حفظ وطباعة فوراً'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave('next')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 disabled:opacity-60 shadow-sm"
              >
                <FastForward className="w-4 h-4" />
                حفظ وكشف التالي
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave('view')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold hover:bg-slate-50 disabled:opacity-60 shadow-sm"
              >
                <Save className="w-4 h-4" />
                حفظ فقط
              </button>
            </>
          )}
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold hover:bg-rose-100 disabled:opacity-60 shadow-sm"
          >
            <FileText className="w-4 h-4" />
            {exportingPdf ? 'جاري حفظ PDF...' : 'حفظ PDF'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 shadow-sm"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold hover:bg-emerald-100"
          >
            <MessageCircle className="w-4 h-4" />
            واتساب
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`no-print rounded-xl border px-4 py-2.5 text-sm font-semibold ${
            feedbackTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedbackTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-brand-900'
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Editor Controls (hidden in print) */}
      {mode === 'edit' && (
        <div
          data-grid-nav=""
          onKeyDown={handleGridKeyDown}
          className="no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-600">
                  اسم صاحب العجل / الجهة *
                </label>
                {canWrite && (
                  <div className="flex items-center gap-1.5">
                    {selectedParty && (
                      <button
                        type="button"
                        onClick={() => setEditOwnerTarget(selectedParty)}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        تعديل البيانات
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickOwner((v) => !v)
                        setQuickOwnerError(null)
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-lg transition-colors"
                    >
                      <UserPlus className="w-3 h-3" />
                      + جديد
                    </button>
                  </div>
                )}
              </div>
              <select
                data-grid-row={0}
                data-grid-col={0}
                value={editor.partyId}
                onChange={(e) => handlePartySelect(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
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
                  <optgroup label="أصحاب المخازن (المشاون)">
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

              {showQuickOwner && (
                <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/60 p-2.5 space-y-2">
                  <div className="text-[11px] font-extrabold text-brand-900">
                    إضافة صاحب عجل جديد بسرعة:
                  </div>
                  {quickOwnerError && (
                    <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                      {quickOwnerError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={quickOwnerName}
                      onChange={(e) => setQuickOwnerName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleQuickAddOwner()
                        }
                      }}
                      placeholder="اسم صاحب العجل *"
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={quickOwnerPhone}
                      onChange={(e) => setQuickOwnerPhone(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleQuickAddOwner()
                        }
                      }}
                      placeholder="رقم التليفون (اختياري)"
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-right bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickOwner(false)
                        setQuickOwnerError(null)
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[11px] font-bold"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={quickOwnerSaving}
                      onClick={() => void handleQuickAddOwner()}
                      className="px-3 py-1 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-[11px] font-bold disabled:opacity-60"
                    >
                      {quickOwnerSaving ? 'جاري الإضافة...' : 'إضافة واختيار'}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">تحريراً في</label>
              <input
                type="date"
                data-grid-row={0}
                data-grid-col={1}
                value={editor.issueDate}
                onChange={(e) => setEditor({ ...editor, issueDate: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">الفترة من</label>
              <input
                type="date"
                data-grid-row={0}
                data-grid-col={2}
                value={editor.periodFrom}
                onChange={(e) => setEditor({ ...editor, periodFrom: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">إلى</label>
              <input
                type="date"
                data-grid-row={0}
                data-grid-col={3}
                value={editor.periodTo}
                onChange={(e) => setEditor({ ...editor, periodTo: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleImportFromTrips}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-brand-900 text-xs font-bold hover:bg-blue-100"
              >
                <FileDown className="w-4 h-4" />
                استيراد وتجميع من سجل النقلات
              </button>
              <select
                data-grid-row={1}
                data-grid-col={0}
                value={editor.status}
                onChange={(e) =>
                  setEditor({ ...editor, status: e.target.value as StatementStatus })
                }
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold bg-white"
              >
                <option value="open">الحالة: مفتوح</option>
                <option value="settled">الحالة: تمت التصفية</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-emerald-50/70 border border-emerald-200 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCrusherInPrint}
                  onChange={(e) => setShowCrusherInPrint(e.target.checked)}
                  className="accent-emerald-700 w-3.5 h-3.5"
                />
                <span>إظهار الكسّارة في الطباعة</span>
              </label>
            </div>
            <input
              type="text"
              data-grid-row={1}
              data-grid-col={1}
              value={editor.notes}
              onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
              placeholder="ملاحظات عامة على الكشف (اختياري)"
              className="flex-1 min-w-[200px] max-w-sm border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      {/* ========= PRINTABLE AL-BADR BLUE FORM ========= */}
      <div className="print-container bg-white rounded-2xl border-2 border-blue-900 shadow-sm p-4 sm:p-6">
        {/* Form Header (matches blue printed pad!) */}
        <div className="border-b-2 border-blue-900 pb-3 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="text-right">
              <div className="text-xl sm:text-2xl font-extrabold text-blue-900 leading-tight">
                {data.company.name}
              </div>
              <div className="text-sm font-bold text-blue-900 mt-0.5">{data.company.owner}</div>
              <div className="text-xs font-semibold text-blue-900/90 tabular-nums mt-0.5" dir="ltr">
                ت: {data.company.phones}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center">
              <div className="text-sm font-extrabold text-rose-700 tabular-nums mb-1" dir="ltr">
                Nº {formatStatementNo(editor.statementNo)}
              </div>
              <div className="bg-blue-800 text-white font-extrabold text-base px-8 py-1 rounded-full tracking-wide">
                كشف حساب
              </div>
            </div>

            <div className="flex items-start justify-between sm:justify-end gap-3">
              <div className="text-right sm:text-left text-xs font-bold text-blue-950 space-y-1">
                <div>
                  تحريراً في: <span className="tabular-nums">{formatDate(editor.issueDate)}</span>
                </div>
                <div>
                  الفترة من: <span className="tabular-nums">{formatDate(editor.periodFrom)}</span> إلى:{' '}
                  <span className="tabular-nums">{formatDate(editor.periodTo)}</span>
                </div>
                <div>
                  اسم العميل:{' '}
                  <span className="font-extrabold underline decoration-blue-300 underline-offset-4">
                    {selectedParty?.name ?? '—'}
                  </span>
                  {canWrite && selectedParty && (
                    <button
                      type="button"
                      onClick={() => setEditOwnerTarget(selectedParty)}
                      className="no-print inline-flex items-center justify-center mr-1.5 p-1 rounded-md text-blue-700 hover:text-amber-900 hover:bg-amber-50 align-middle transition-colors"
                      title="تعديل بيانات صاحب العجل"
                      aria-label="تعديل بيانات صاحب العجل"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <AlBadrLogo variant="brand" className="w-16 h-12 shrink-0" />
            </div>
          </div>
        </div>

        {/* Mobile Stacked Cards View (< md, hidden in print) */}
        <div
          data-grid-nav={mode === 'edit' ? '' : undefined}
          onKeyDown={mode === 'edit' ? handleGridKeyDown : undefined}
          className="md:hidden no-print space-y-3"
        >
          {editor.rows.map((r, idx) => {
            const pr = parsedRows[idx]
            const calc = calcTruckStatementRow(pr)

            if (mode === 'view') {
              return (
                <div
                  key={r.id}
                  className="rounded-xl border-2 border-blue-200 bg-blue-50/25 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold bg-blue-900 text-white px-1.5 py-0.5 rounded-md tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-extrabold text-blue-950 tabular-nums" dir="ltr">
                          {r.tractorPlate || '—'}
                          {r.trailerPlate ? ` / ${r.trailerPlate}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{r.location || '—'}</p>
                    </div>
                    <span className="text-[11px] font-bold bg-white border border-blue-200 text-blue-900 px-2 py-0.5 rounded-full shrink-0">
                      {r.materialName || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 bg-white rounded-lg p-2 border border-blue-100 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">النقلات</div>
                      <div className="font-extrabold text-slate-900 tabular-nums">{pr.tripsCount}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">التكعيب</div>
                      <div className="font-bold text-slate-800 tabular-nums">{formatNumber(pr.cubic)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">الخصم</div>
                      <div className="font-bold text-slate-800 tabular-nums">{formatNumber(pr.discount)}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-blue-100 text-xs">
                    <div className="text-slate-600 tabular-nums">
                      <span className="font-bold text-slate-900">{formatNumber(calc.totalMeters)}</span>{' '}
                      م3 × {formatMoney(pr.unitPrice)}
                    </div>
                    <div className="text-sm font-extrabold text-blue-950 tabular-nums">
                      {formatMoney(calc.total)} <span className="text-[10px] font-semibold">ج.م</span>
                    </div>
                  </div>
                </div>
              )
            }

            return (
              <div
                key={r.id}
                className="rounded-xl border-2 border-blue-200 bg-blue-50/20 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-blue-900 bg-blue-100 px-2.5 py-0.5 rounded-full tabular-nums">
                    صف #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => addRowBelow(r.id, 'duplicate')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-900 hover:bg-blue-100 px-2 py-1 rounded-lg"
                      title="تكرار الصف"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      تكرار
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditor({
                          ...editor,
                          rows:
                            editor.rows.length > 1
                              ? editor.rows.filter((x) => x.id !== r.id)
                              : editor.rows,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    اختيار سريع (اختياري) — أو اكتب رقم أي سيارة جديدة تحت
                  </label>
                  <select
                    value={r.truckId}
                    onChange={(e) => handlePickTruck(r.id, e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="">— سيارة مسجلة (أو اكتب رقم جديد تحت) —</option>
                    {data.trucks.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.plate}
                        {tr.trailerPlate ? `/${tr.trailerPlate}` : ''} ({tr.capacityM3} م3)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">بابور</label>
                    <input
                      type="text"
                      data-grid-row={idx}
                      data-grid-col={0}
                      value={r.tractorPlate}
                      onChange={(e) => updateRow(r.id, { truckId: '', tractorPlate: e.target.value })}
                      placeholder="بابور"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm text-center tabular-nums bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">مقطورة</label>
                    <input
                      type="text"
                      data-grid-row={idx}
                      data-grid-col={1}
                      value={r.trailerPlate}
                      onChange={(e) => updateRow(r.id, { truckId: '', trailerPlate: e.target.value })}
                      placeholder="مقطورة"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm text-center tabular-nums bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      عدد النقلات
                    </label>
                    <input
                      type="number"
                      data-grid-row={idx}
                      data-grid-col={2}
                      min="0"
                      value={r.tripsCount}
                      onChange={(e) => updateRow(r.id, { tripsCount: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center tabular-nums font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">التكعيب</label>
                    <input
                      type="number"
                      data-grid-row={idx}
                      data-grid-col={3}
                      step="0.01"
                      min="0"
                      value={r.cubic}
                      onChange={(e) => updateRow(r.id, { cubic: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center tabular-nums bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">الخصم</label>
                    <input
                      type="number"
                      data-grid-row={idx}
                      data-grid-col={4}
                      step="0.01"
                      min="0"
                      value={r.discount}
                      onChange={(e) => updateRow(r.id, { discount: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center tabular-nums bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">السعر</label>
                    <input
                      type="number"
                      data-grid-row={idx}
                      data-grid-col={5}
                      step="0.01"
                      min="0"
                      value={r.unitPrice}
                      onChange={(e) => updateRow(r.id, { unitPrice: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm text-center tabular-nums bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      نوع النقل
                    </label>
                    <MaterialComboInput
                      value={r.materialName}
                      onChange={(next) => updateRow(r.id, { materialName: next })}
                      options={materialOptions}
                      placeholder="اختر أو اكتب النوع..."
                      dataGridRow={idx}
                      dataGridCol={6}
                      inputClassName="border border-slate-300 rounded-lg py-1.5 text-sm text-center bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">الموقع</label>
                  <input
                    type="text"
                    data-grid-row={idx}
                    data-grid-col={7}
                    list="ts-locations"
                    value={r.location}
                    onChange={(e) => updateRow(r.id, { location: e.target.value })}
                    placeholder="الموقع"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                    الكسّارة / المحجر (اختياري للمطابقة)
                  </label>
                  <select
                    data-grid-row={idx}
                    data-grid-col={8}
                    value={r.crusherPartyId}
                    onChange={(e) => updateRow(r.id, { crusherPartyId: e.target.value })}
                    className="w-full border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
                  >
                    <option value="">— غير محدد —</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs">
                  <div>
                    <span className="text-slate-500">إجمالي الأمتار: </span>
                    <span className="font-extrabold text-slate-900 tabular-nums">
                      {formatNumber(calc.totalMeters)} م3
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">الإجمالي: </span>
                    <span className="font-extrabold text-blue-900 tabular-nums">
                      {formatMoney(calc.total)} ج.م
                    </span>
                  </div>
                </div>
              </div>
            )
          })}

          {/* Mobile Totals Card */}
          <div className="bg-blue-100/80 border-2 border-blue-900 rounded-xl p-3 grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-blue-800/80">عدد النقلات</div>
              <div className="font-extrabold text-blue-950 text-sm tabular-nums">
                {summary.totalTrips}
              </div>
            </div>
            <div>
              <div className="text-blue-800/80">إجمالي الخصم</div>
              <div className="font-extrabold text-blue-950 text-sm tabular-nums">
                {formatNumber(summary.totalDiscount)} م3
              </div>
            </div>
            <div>
              <div className="text-blue-800/80">إجمالي الأمتار</div>
              <div className="font-extrabold text-blue-950 text-sm tabular-nums">
                {formatNumber(summary.totalMeters)} م3
              </div>
            </div>
            <div>
              <div className="text-blue-800/80">إجمالي المستحق</div>
              <div className="font-extrabold text-blue-950 text-sm tabular-nums">
                {formatMoney(summary.dueTotal)} ج.م
              </div>
            </div>
          </div>
        </div>

        {/* Desktop & Print Dynamic Form Table (merged header: السيارة -> بابور | مقطورة) */}
        <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
          <table className="w-full text-xs sm:text-sm border-collapse border-2 border-blue-900 print-table">
            <thead className="bg-blue-50 text-blue-950">
              <tr>
                <th
                  colSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center"
                >
                  السيارة
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  عدد النقلات
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  التكعيب
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  الخصم
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  إجمالي الأمتار
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  السعر
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  الإجمالي
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  نوع النقل
                </th>
                <th
                  rowSpan={2}
                  className="py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                >
                  الموقع
                </th>
                <th
                  rowSpan={2}
                  className={`${showCrusherInPrint ? '' : 'no-print '}py-1.5 px-2 border border-blue-800 font-extrabold text-center whitespace-nowrap bg-emerald-50/80 text-emerald-950`}
                >
                  الكسّارة / المحجر
                </th>
                {mode === 'edit' && (
                  <th
                    rowSpan={2}
                    className="no-print py-1.5 px-1.5 border border-blue-800 font-extrabold text-center whitespace-nowrap"
                  >
                    إجراءات
                  </th>
                )}
              </tr>
              <tr>
                <th className="py-1 px-2 border border-blue-800 font-bold text-center whitespace-nowrap">
                  بابور
                </th>
                <th className="py-1 px-2 border border-blue-800 font-bold text-center whitespace-nowrap">
                  مقطورة
                </th>
              </tr>
            </thead>
            <tbody data-grid-nav={mode === 'edit' ? '' : undefined} onKeyDown={mode === 'edit' ? handleGridKeyDown : undefined}>
              {editor.rows.map((r, idx) => {
                const pr = parsedRows[idx]
                const calc = calcTruckStatementRow(pr)

                if (mode === 'view') {
                  return (
                    <tr key={r.id} className="odd:bg-white even:bg-blue-50/25">
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums font-semibold">
                        {r.tractorPlate || '—'}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                        {r.trailerPlate || '—'}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums font-bold">
                        {pr.tripsCount}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                        {formatNumber(pr.cubic)}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                        {formatNumber(pr.discount)}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums font-bold">
                        {formatNumber(calc.totalMeters)}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                        {formatMoney(pr.unitPrice)}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center tabular-nums font-extrabold text-blue-950">
                        {formatMoney(calc.total)}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center font-semibold">
                        {r.materialName || '—'}
                      </td>
                      <td className="py-2 px-2 border border-blue-800 text-center">
                        {r.location || '—'}
                      </td>
                      <td
                        className={`${showCrusherInPrint ? '' : 'no-print '}py-2 px-2 border border-blue-800 text-center text-xs font-semibold text-emerald-900`}
                      >
                        {r.crusherPartyId ? (partyMap.get(r.crusherPartyId)?.name ?? '—') : '—'}
                      </td>
                    </tr>
                  )
                }

                return (
                  <tr key={r.id} className="bg-white">
                    <td className="p-1 border border-blue-800 min-w-[100px]">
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
                      <input
                        type="text"
                        data-grid-row={idx}
                        data-grid-col={0}
                        value={r.tractorPlate}
                        onChange={(e) => updateRow(r.id, { truckId: '', tractorPlate: e.target.value })}
                        placeholder="بابور"
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[78px]">
                      <input
                        type="text"
                        data-grid-row={idx}
                        data-grid-col={1}
                        value={r.trailerPlate}
                        onChange={(e) => updateRow(r.id, { truckId: '', trailerPlate: e.target.value })}
                        placeholder="مقطورة"
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[68px]">
                      <input
                        ref={(el) => {
                          rowTripsInputRefs.current[r.id] = el
                        }}
                        type="number"
                        data-grid-row={idx}
                        data-grid-col={2}
                        min="0"
                        value={r.tripsCount}
                        onChange={(e) => updateRow(r.id, { tripsCount: e.target.value })}
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums font-bold focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[72px]">
                      <input
                        type="number"
                        data-grid-row={idx}
                        data-grid-col={3}
                        step="0.01"
                        min="0"
                        value={r.cubic}
                        onChange={(e) => updateRow(r.id, { cubic: e.target.value })}
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[68px]">
                      <input
                        type="number"
                        data-grid-row={idx}
                        data-grid-col={4}
                        step="0.01"
                        min="0"
                        value={r.discount}
                        onChange={(e) => updateRow(r.id, { discount: e.target.value })}
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="p-1.5 border border-blue-800 text-center tabular-nums font-extrabold text-slate-900 bg-blue-50/40 whitespace-nowrap">
                      {formatNumber(calc.totalMeters)}
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[78px]">
                      <input
                        type="number"
                        data-grid-row={idx}
                        data-grid-col={5}
                        step="0.01"
                        min="0"
                        value={r.unitPrice}
                        onChange={(e) => updateRow(r.id, { unitPrice: e.target.value })}
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="p-1.5 border border-blue-800 text-center tabular-nums font-extrabold text-blue-900 bg-blue-50/40 whitespace-nowrap">
                      {formatMoney(calc.total)}
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[125px]">
                      <MaterialComboInput
                        value={r.materialName}
                        onChange={(next) => updateRow(r.id, { materialName: next })}
                        options={materialOptions}
                        placeholder="اختر أو اكتب النوع"
                        dataGridRow={idx}
                        dataGridCol={6}
                        inputClassName="border border-slate-300 rounded py-1 text-xs text-center bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="p-1 border border-blue-800 min-w-[98px]">
                      <input
                        type="text"
                        data-grid-row={idx}
                        data-grid-col={7}
                        list="ts-locations"
                        value={r.location}
                        onChange={(e) => updateRow(r.id, { location: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                            e.preventDefault()
                            addRowBelow(r.id, 'inherit')
                          }
                        }}
                        placeholder="الموقع (Enter لصف)"
                        className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs text-center focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                    </td>
                    <td
                      className={`${showCrusherInPrint ? '' : 'no-print '}p-1 border border-blue-800 min-w-[115px] bg-emerald-50/30`}
                    >
                      <select
                        data-grid-row={idx}
                        data-grid-col={8}
                        value={r.crusherPartyId}
                        onChange={(e) => updateRow(r.id, { crusherPartyId: e.target.value })}
                        className="w-full border border-emerald-300 rounded px-1 py-1 text-[11px] bg-white font-semibold"
                      >
                        <option value="">— اختياري —</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="no-print p-1 border border-blue-800 text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => addRowBelow(r.id, 'duplicate')}
                          className="p-1 rounded text-slate-500 hover:text-brand-900 hover:bg-blue-50"
                          title="تكرار الصف"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor({
                              ...editor,
                              rows:
                                editor.rows.length > 1
                                  ? editor.rows.filter((x) => x.id !== r.id)
                                  : editor.rows,
                            })
                          }
                          className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                          title="حذف الصف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="bg-blue-100/80 font-extrabold text-blue-950">
                <td colSpan={2} className="py-2 px-2 border border-blue-800 text-center">
                  المجموع
                </td>
                <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                  {summary.totalTrips}
                </td>
                <td className="py-2 px-2 border border-blue-800 text-center">—</td>
                <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                  {formatNumber(summary.totalDiscount)}
                </td>
                <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                  {formatNumber(summary.totalMeters)}
                </td>
                <td className="py-2 px-2 border border-blue-800 text-center">—</td>
                <td className="py-2 px-2 border border-blue-800 text-center tabular-nums text-blue-900">
                  {formatMoney(summary.dueTotal)}
                </td>
                <td colSpan={2} className="py-2 px-2 border border-blue-800" />
                <td className={`${showCrusherInPrint ? '' : 'no-print '}py-2 px-2 border border-blue-800`} />
                {mode === 'edit' && <td className="no-print py-2 px-2 border border-blue-800" />}
              </tr>
            </tfoot>
          </table>
        </div>

        <datalist id="ts-locations">
          {locations.map((loc) => (
            <option key={loc} value={loc} />
          ))}
        </datalist>

        {mode === 'edit' && (
          <div className="no-print mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => addRowBelow(undefined, 'inherit')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-brand-900 text-xs font-extrabold hover:bg-blue-100"
            >
              <Plus className="w-4 h-4" />
              إضافة صف جديد
            </button>
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              يمكنك التنقل بين الخانات بالأسهم (← → ↑ ↓) مثل الإكسيل، واضغط{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-mono text-[10px]">
                Enter
              </kbd>{' '}
              في خانة الموقع لإضافة صف جديد تلقائياً بنفس السيارة والتكعيب
            </span>
          </div>
        )}

        {/* Bottom Settlement Area: Settlement Summary FIRST, New Custody AFTER Remaining */}
        <div className="mt-5 space-y-4">
          {/* First: Settlement Summary Box (immediately after trips table) */}
          <div className="print-summary-box border-2 border-blue-900 rounded-xl overflow-hidden">
            <div className="bg-blue-900 text-white px-4 py-2 text-sm font-extrabold">
              تصفية الحساب
            </div>
            <table className="w-full text-sm border-collapse">
              <tbody data-grid-nav={mode === 'edit' ? '' : undefined} onKeyDown={mode === 'edit' ? handleGridKeyDown : undefined}>
                <tr className="border-b border-blue-200">
                  <td className="py-2 px-4 font-bold text-slate-800">إجمالي المستحق</td>
                  <td className="py-2 px-4 text-left font-extrabold tabular-nums">
                    {formatMoney(summary.dueTotal)}
                  </td>
                </tr>
                <tr className="border-b border-blue-200">
                  <td className="py-2 px-4 font-bold text-slate-800">رصيد سابق</td>
                  <td className="py-2 px-4 text-left">
                    {mode === 'edit' ? (
                      <input
                        type="number"
                        data-grid-row={0}
                        data-grid-col={0}
                        step="0.01"
                        value={editor.previousBalance}
                        onChange={(e) => setEditor({ ...editor, previousBalance: e.target.value })}
                        className="w-28 sm:w-36 border border-slate-300 rounded-lg px-2 py-1 text-left text-sm font-bold tabular-nums"
                      />
                    ) : (
                      <span className="font-bold tabular-nums">
                        {formatMoney(summary.previousBalance)}
                      </span>
                    )}
                  </td>
                </tr>
                <tr className="border-b border-blue-300 bg-blue-50/70">
                  <td className="py-2 px-4 font-extrabold text-blue-950">المجموع</td>
                  <td className="py-2 px-4 text-left font-extrabold tabular-nums text-blue-950">
                    {formatMoney(summary.grandTotal)}
                  </td>
                </tr>
                <tr className="border-b border-blue-200">
                  <td className="py-2 px-4 font-bold text-slate-800">عُهدة</td>
                  <td className="py-2 px-4 text-left">
                    {mode === 'edit' ? (
                      <input
                        type="number"
                        data-grid-row={1}
                        data-grid-col={0}
                        step="0.01"
                        min="0"
                        value={editor.custodyDeduction}
                        onChange={(e) => setEditor({ ...editor, custodyDeduction: e.target.value })}
                        className="w-28 sm:w-36 border border-slate-300 rounded-lg px-2 py-1 text-left text-sm font-bold tabular-nums text-amber-800"
                      />
                    ) : (
                      <span className="font-bold tabular-nums text-amber-800">
                        {formatMoney(summary.custodyDeduction)}
                      </span>
                    )}
                  </td>
                </tr>
                <tr className="border-b border-blue-200">
                  <td className="py-2 px-4 font-bold text-slate-800">دفعة من الحساب</td>
                  <td className="py-2 px-4 text-left">
                    {mode === 'edit' ? (
                      <input
                        type="number"
                        data-grid-row={2}
                        data-grid-col={0}
                        step="0.01"
                        min="0"
                        value={editor.paymentOnAccount}
                        onChange={(e) => setEditor({ ...editor, paymentOnAccount: e.target.value })}
                        className="w-28 sm:w-36 border border-slate-300 rounded-lg px-2 py-1 text-left text-sm font-bold tabular-nums"
                      />
                    ) : (
                      <span className="font-bold tabular-nums text-emerald-700">
                        {formatMoney(summary.paymentOnAccount)}
                      </span>
                    )}
                  </td>
                </tr>
                <tr className="bg-blue-100 border-t-2 border-blue-900">
                  <td className="py-2.5 px-4 text-base font-extrabold text-blue-950">المتبقي</td>
                  <td className="py-2.5 px-4 text-left text-lg font-extrabold tabular-nums text-blue-950">
                    {formatMoney(summary.remaining)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Second: New Custody Mini-Table (AFTER Remaining — carried over to next statement) */}
          <div className="print-summary-box border-2 border-blue-900 rounded-xl overflow-hidden">
            <div className="bg-blue-50 border-b border-blue-800 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="text-sm font-extrabold text-blue-950">عُهدة جديدة وتاريخها</span>
                <span className="text-[11px] font-bold text-slate-600">(تُرحَّل للحساب القادم)</span>
              </div>
              {mode === 'edit' && (
                <button
                  type="button"
                  onClick={() =>
                    setEditor({
                      ...editor,
                      custodies: [
                        ...editor.custodies,
                        {
                          id: makeId(),
                          custodyDate: editor.issueDate,
                          amount: '',
                          notes: '',
                        },
                      ],
                    })
                  }
                  className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-900 text-white text-xs font-bold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة عُهدة
                </button>
              )}
            </div>
            {/* Mobile Custody Cards */}
            <div className="md:hidden no-print p-2.5 space-y-2.5">
              {editor.custodies.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400">لا توجد عُهد مضافة</div>
              ) : (
                editor.custodies.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-blue-200 bg-slate-50/70 p-2.5 space-y-2"
                  >
                    {mode === 'edit' ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-blue-900">عُهدة جديدة</span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditor({
                                ...editor,
                                custodies: editor.custodies.filter((x) => x.id !== c.id),
                              })
                            }
                            className="text-rose-600 p-1 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              المبلغ (ج.م)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={c.amount}
                              onChange={(e) =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.map((x) =>
                                    x.id === c.id ? { ...x, amount: e.target.value } : x,
                                  ),
                                })
                              }
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-center tabular-nums font-bold bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              التاريخ
                            </label>
                            <input
                              type="date"
                              value={c.custodyDate}
                              onChange={(e) =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.map((x) =>
                                    x.id === c.id ? { ...x, custodyDate: e.target.value } : x,
                                  ),
                                })
                              }
                              className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs bg-white"
                            />
                          </div>
                        </div>
                        <input
                          type="text"
                          value={c.notes}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              custodies: editor.custodies.map((x) =>
                                x.id === c.id ? { ...x, notes: e.target.value } : x,
                              ),
                            })
                          }
                          placeholder="تحويل، شيك، إنستا باي، سولار..."
                          className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                        />
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-800">{c.notes || 'عُهدة'}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDate(c.custodyDate)}
                          </div>
                        </div>
                        <div className="font-extrabold text-amber-800 tabular-nums text-sm">
                          {formatMoney(Number(c.amount) || 0)} ج.م
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
              <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs font-extrabold text-blue-950">
                <span>إجمالي العُهدة الجديدة (للحساب القادم)</span>
                <span className="tabular-nums">{formatMoney(summary.custodyTotal)} ج.م</span>
              </div>
            </div>

            <div className="hidden md:block print-show-table">
              <table className="w-full text-xs sm:text-sm border-collapse print-table">
                <thead className="bg-slate-50 text-blue-950">
                  <tr>
                    <th className="py-1.5 px-2 border border-blue-800 font-bold text-center">
                      عُهدة جديدة (ج.م)
                    </th>
                    <th className="py-1.5 px-2 border border-blue-800 font-bold text-center">
                      التاريخ
                    </th>
                    <th className="py-1.5 px-2 border border-blue-800 font-bold text-right">
                      بيان / طريقة الصرف
                    </th>
                    {mode === 'edit' && (
                      <th className="no-print py-1.5 px-1 border border-blue-800 w-8" />
                    )}
                  </tr>
                </thead>
                <tbody data-grid-nav={mode === 'edit' ? '' : undefined} onKeyDown={mode === 'edit' ? handleGridKeyDown : undefined}>
                  {editor.custodies.length === 0 ? (
                    <tr>
                      <td
                        colSpan={mode === 'edit' ? 4 : 3}
                        className="py-4 text-center text-slate-400 border border-blue-800"
                      >
                        لا توجد عُهد مضافة
                      </td>
                    </tr>
                  ) : (
                    editor.custodies.map((c, idx) => (
                      <tr key={c.id}>
                        <td className="p-1.5 border border-blue-800 text-center">
                          {mode === 'edit' ? (
                            <input
                              type="number"
                              data-grid-row={idx}
                              data-grid-col={0}
                              step="0.01"
                              min="0"
                              value={c.amount}
                              onChange={(e) =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.map((x) =>
                                    x.id === c.id ? { ...x, amount: e.target.value } : x,
                                  ),
                                })
                              }
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-center tabular-nums font-bold"
                            />
                          ) : (
                            <span className="tabular-nums font-bold">
                              {formatMoney(Number(c.amount) || 0)}
                            </span>
                          )}
                        </td>
                        <td className="p-1.5 border border-blue-800 text-center">
                          {mode === 'edit' ? (
                            <input
                              type="date"
                              data-grid-row={idx}
                              data-grid-col={1}
                              value={c.custodyDate}
                              onChange={(e) =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.map((x) =>
                                    x.id === c.id ? { ...x, custodyDate: e.target.value } : x,
                                  ),
                                })
                              }
                              className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs"
                            />
                          ) : (
                            <span className="tabular-nums">{formatDate(c.custodyDate)}</span>
                          )}
                        </td>
                        <td className="p-1.5 border border-blue-800">
                          {mode === 'edit' ? (
                            <input
                              type="text"
                              data-grid-row={idx}
                              data-grid-col={2}
                              value={c.notes}
                              onChange={(e) =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.map((x) =>
                                    x.id === c.id ? { ...x, notes: e.target.value } : x,
                                  ),
                                })
                              }
                              placeholder="تحويل، شيك، إنستا باي، سولار..."
                              className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs"
                            />
                          ) : (
                            <span>{c.notes || '—'}</span>
                          )}
                        </td>
                        {mode === 'edit' && (
                          <td className="no-print p-1 border border-blue-800 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setEditor({
                                  ...editor,
                                  custodies: editor.custodies.filter((x) => x.id !== c.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-blue-50 font-extrabold text-blue-950">
                    <td className="py-2 px-2 border border-blue-800 text-center tabular-nums">
                      {formatMoney(summary.custodyTotal)}
                    </td>
                    <td colSpan={mode === 'edit' ? 3 : 2} className="py-2 px-3 border border-blue-800">
                      إجمالي العُهدة الجديدة (للحساب القادم)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Print Signatures */}
        <div className="print-only print-signatures mt-10 pt-4 grid grid-cols-3 gap-6 text-center text-xs">
          <div>
            <div className="font-bold mb-8">الحسابات</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">صاحب العجل / المستلم</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">يعتمد / {data.company.name}</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
        </div>
      </div>

      <OwnerEditModal
        open={editOwnerTarget !== null}
        party={editOwnerTarget}
        onClose={() => setEditOwnerTarget(null)}
        onSaved={(saved) => {
          setFeedbackTone('success')
          setFeedback(`تم تحديث بيانات "${saved.name}" بنجاح.`)
        }}
      />
    </div>
  )
}
