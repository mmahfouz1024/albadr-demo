import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { inferCrusherSourceKind, round2 } from '../lib/calc'
import type {
  AppData,
  Company,
  CreateUserInput,
  CrusherSourceKind,
  CrusherStatement,
  CrusherStatementRow,
  Material,
  Party,
  Payment,
  Trip,
  Truck,
  TruckStatement,
  TruckStatementCustody,
  TruckStatementRow,
  UpdateUserInput,
  UserProfile,
} from '../types'

const EMPTY_DATA: AppData = {
  company: {
    name: 'شركة البدر للتوريدات',
    owner: 'جمعة فرحات السرحاني',
    phones: '01001263271 - 01207460891',
  },
  parties: [],
  materials: [],
  trucks: [],
  trips: [],
  payments: [],
  truckStatements: [],
  crusherStatements: [],
  profiles: [],
}

function isDbId(id: string | undefined): boolean {
  return Boolean(id && /^\d+$/.test(id))
}

const CUSTODY_META_RE = /\n?\[\[custody:(\d+(?:\.\d+)?)\]\]$/

function parseStatementNotesAndCustody(
  rawNotes: string | null | undefined,
  dbCustodyDeduction: unknown,
): { notes?: string; custodyDeduction: number } {
  const source = rawNotes ?? ''
  const match = source.match(CUSTODY_META_RE)
  const cleanNotes = source.replace(CUSTODY_META_RE, '').trim()
  const hasDbValue = dbCustodyDeduction !== undefined && dbCustodyDeduction !== null
  const custodyDeduction = hasDbValue
    ? round2(Number(dbCustodyDeduction) || 0)
    : match
      ? round2(Number(match[1]) || 0)
      : 0
  return {
    notes: cleanNotes || undefined,
    custodyDeduction,
  }
}

function encodeNotesWithCustodyFallback(
  notes: string | undefined,
  custodyDeduction: number,
): string | null {
  const clean = (notes ?? '').replace(CUSTODY_META_RE, '').trim()
  const rounded = round2(Number(custodyDeduction) || 0)
  if (rounded <= 0) return clean || null
  const marker = `[[custody:${rounded}]]`
  return clean ? `${clean}\n${marker}` : marker
}

function isMissingCustodyColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  return (
    err.code === 'PGRST204' ||
    err.code === '42703' ||
    Boolean(err.message && err.message.includes('custody_deduction'))
  )
}

const SOURCE_KIND_META_RE = /\n?\[\[kind:(crusher|quarry)\]\]$/

function parseCrusherNotesAndKind(
  rawNotes: string | null | undefined,
  dbKind: unknown,
  partyName: string | undefined,
  rows: CrusherStatementRow[],
): { notes?: string; sourceKind: CrusherSourceKind } {
  const source = rawNotes ?? ''
  const match = source.match(SOURCE_KIND_META_RE)
  const cleanNotes = source.replace(SOURCE_KIND_META_RE, '').trim()
  const hasDbKind = dbKind === 'crusher' || dbKind === 'quarry'
  const sourceKind: CrusherSourceKind = hasDbKind
    ? dbKind
    : match
      ? (match[1] as CrusherSourceKind)
      : inferCrusherSourceKind(partyName, rows)
  return {
    notes: cleanNotes || undefined,
    sourceKind,
  }
}

function encodeCrusherNotesWithKindFallback(
  notes: string | undefined,
  sourceKind: CrusherSourceKind,
): string | null {
  const clean = (notes ?? '').replace(SOURCE_KIND_META_RE, '').trim()
  const marker = `[[kind:${sourceKind}]]`
  return clean ? `${clean}\n${marker}` : marker
}

function isMissingSourceKindColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  return (
    err.code === 'PGRST204' ||
    err.code === '42703' ||
    Boolean(err.message && err.message.includes('source_kind'))
  )
}

function translateDbError(err: { code?: string; message: string }): string {
  if (err.code === '23503') {
    return 'لا يمكن حذف هذا السجل لأنه مرتبط بحركات أو كشوفات أخرى.'
  }
  if (err.code === '23505') {
    return 'هذا السجل موجود بالفعل (قيمة مكررة).'
  }
  if (err.code === '42501') {
    return 'ليس لديك صلاحية لتنفيذ هذه العملية.'
  }
  return err.message || 'حدث خطأ أثناء الاتصال بقاعدة البيانات.'
}

interface StoreContextValue {
  data: AppData
  loading: boolean
  syncing: boolean
  error: string | null
  clearError: () => void
  refreshAll: () => Promise<void>
  updateCompany: (company: Company) => Promise<void>
  upsertParty: (party: Party) => Promise<Party>
  deleteParty: (id: string) => Promise<void>
  upsertMaterial: (material: Material) => Promise<Material>
  ensureMaterialByName: (rawName: string) => Promise<Material>
  deleteMaterial: (id: string) => Promise<void>
  upsertTruck: (truck: Truck) => Promise<Truck>
  ensureTruckByPlate: (
    rawTractor: string,
    rawTrailer?: string,
    capacityM3?: number,
    ownerPartyId?: string,
  ) => Promise<Truck | null>
  deleteTruck: (id: string) => Promise<void>
  upsertTrip: (trip: Trip) => Promise<Trip>
  deleteTrip: (id: string) => Promise<void>
  upsertPayment: (payment: Payment) => Promise<Payment>
  deletePayment: (id: string) => Promise<void>
  saveTruckStatement: (stmt: Omit<TruckStatement, 'id' | 'statementNo'> & { id?: string; statementNo?: number }) => Promise<TruckStatement>
  deleteTruckStatement: (id: string) => Promise<void>
  saveCrusherStatement: (stmt: Omit<CrusherStatement, 'id'> & { id?: string }) => Promise<CrusherStatement>
  deleteCrusherStatement: (id: string) => Promise<void>
  createUser: (input: CreateUserInput) => Promise<UserProfile>
  updateUser: (input: UpdateUserInput) => Promise<UserProfile>
  deleteUser: (userId: string) => Promise<void>
}

const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY_DATA)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchAll = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true)
    else setSyncing(true)
    setError(null)

    try {
      const [
        companyRes,
        partiesRes,
        materialsRes,
        trucksRes,
        tripsRes,
        paymentsRes,
        stmtsRes,
        crusherStmtsRes,
        profilesRes,
      ] = await Promise.all([
        supabase.from('company_settings').select('*').order('id', { ascending: true }).limit(1),
        supabase.from('parties').select('*').order('name', { ascending: true }),
        supabase.from('materials').select('*').order('id', { ascending: true }),
        supabase.from('trucks').select('*').order('id', { ascending: true }),
        supabase.from('trips').select('*').order('trip_date', { ascending: false }).order('id', { ascending: false }),
        supabase.from('payments').select('*').order('payment_date', { ascending: false }).order('id', { ascending: false }),
        supabase
          .from('truck_statements')
          .select('*, truck_statement_rows(*), truck_statement_custodies(*)')
          .order('statement_no', { ascending: false }),
        supabase
          .from('crusher_statements')
          .select('*, crusher_statement_rows(*)')
          .order('period_to', { ascending: false })
          .order('id', { ascending: false }),
        supabase
          .from('profiles')
          .select('user_id, username, full_name, email, role, is_active')
          .order('created_at', { ascending: true }),
      ])

      const firstErr =
        companyRes.error ||
        partiesRes.error ||
        materialsRes.error ||
        trucksRes.error ||
        tripsRes.error ||
        paymentsRes.error ||
        stmtsRes.error ||
        crusherStmtsRes.error

      if (firstErr) {
        throw new Error(translateDbError(firstErr))
      }

      const companyRow = companyRes.data?.[0]
      const company: Company = companyRow
        ? {
            id: String(companyRow.id),
            name: companyRow.name,
            owner: companyRow.owner,
            phones: companyRow.phones,
            address: companyRow.address ?? undefined,
          }
        : EMPTY_DATA.company

      const parties: Party[] = (partiesRes.data ?? []).map((r) => ({
        id: String(r.id),
        name: r.name,
        type: r.type as Party['type'],
        phone: r.phone ?? undefined,
        notes: r.notes ?? undefined,
        openingBalance: Number(r.opening_balance) || 0,
      }))

      const materials: Material[] = (materialsRes.data ?? []).map((r) => ({
        id: String(r.id),
        name: r.name,
        unit: r.unit || 'م3',
      }))

      const trucks: Truck[] = (trucksRes.data ?? []).map((r) => ({
        id: String(r.id),
        plate: r.tractor_plate,
        trailerPlate: r.trailer_plate ?? undefined,
        driverName: r.driver_name ?? undefined,
        capacityM3: Number(r.capacity_m3) || 0,
        supplierId: r.owner_party_id !== null ? String(r.owner_party_id) : undefined,
      }))

      const trips: Trip[] = (tripsRes.data ?? []).map((r) => ({
        id: String(r.id),
        date: r.trip_date,
        customerId: String(r.customer_id),
        supplierId: r.supplier_id !== null ? String(r.supplier_id) : undefined,
        truckId: r.truck_id !== null ? String(r.truck_id) : '',
        materialId: String(r.material_id),
        location: r.location,
        voucherNo: r.voucher_no,
        cubic: Number(r.cubic) || 0,
        discount: Number(r.discount_cubic) || 0,
        salePrice: Number(r.sale_price) || 0,
        purchasePrice: Number(r.purchase_price) || 0,
        notes: r.notes ?? undefined,
      }))

      const payments: Payment[] = (paymentsRes.data ?? []).map((r) => ({
        id: String(r.id),
        date: r.payment_date,
        partyId: String(r.party_id),
        amount: Number(r.amount) || 0,
        kind: r.kind as Payment['kind'],
        method: r.method as Payment['method'],
        notes: r.notes ?? undefined,
      }))

      const truckStatements: TruckStatement[] = (stmtsRes.data ?? []).map((r) => {
        const rowsRaw = (r.truck_statement_rows ?? []) as Array<{
          id: number
          sort_order: number
          truck_id: number | null
          tractor_plate: string
          trailer_plate: string | null
          trips_count: number
          cubic: number
          discount: number
          unit_price: number
          material_name: string
          location: string
          crusher_party_id: number | null
        }>
        const custodiesRaw = (r.truck_statement_custodies ?? []) as Array<{
          id: number
          custody_date: string
          amount: number
          notes: string | null
        }>

        const rows: TruckStatementRow[] = rowsRaw
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
          .map((row) => ({
            id: String(row.id),
            sortOrder: row.sort_order,
            truckId: row.truck_id !== null ? String(row.truck_id) : undefined,
            tractorPlate: row.tractor_plate,
            trailerPlate: row.trailer_plate ?? undefined,
            tripsCount: Number(row.trips_count) || 0,
            cubic: Number(row.cubic) || 0,
            discount: Number(row.discount) || 0,
            unitPrice: Number(row.unit_price) || 0,
            materialName: row.material_name,
            location: row.location,
            crusherPartyId: row.crusher_party_id !== null && row.crusher_party_id !== undefined ? String(row.crusher_party_id) : undefined,
          }))

        const custodies: TruckStatementCustody[] = custodiesRaw
          .sort((a, b) => a.custody_date.localeCompare(b.custody_date) || a.id - b.id)
          .map((c) => ({
            id: String(c.id),
            custodyDate: c.custody_date,
            amount: Number(c.amount) || 0,
            notes: c.notes ?? undefined,
          }))

        const parsedMeta = parseStatementNotesAndCustody(
          r.notes,
          (r as Record<string, unknown>).custody_deduction,
        )

        return {
          id: String(r.id),
          statementNo: Number(r.statement_no) || 0,
          partyId: String(r.party_id),
          issueDate: r.issue_date,
          periodFrom: r.period_from,
          periodTo: r.period_to,
          previousBalance: Number(r.previous_balance) || 0,
          custodyDeduction: parsedMeta.custodyDeduction,
          paymentOnAccount: Number(r.payment_on_account) || 0,
          status: r.status as TruckStatement['status'],
          notes: parsedMeta.notes,
          rows,
          custodies,
        }
      })

      const partyNameById = new Map(parties.map((p) => [p.id, p.name]))
      const crusherStatements: CrusherStatement[] = (crusherStmtsRes.data ?? []).map((r) => {
        const rowsRaw = (r.crusher_statement_rows ?? []) as Array<{
          id: number
          sort_order: number
          serial_no: string | null
          receipt_date: string
          receipt_no: string | null
          account_name: string | null
          truck_id: number | null
          tractor_plate: string
          trailer_plate: string | null
          cubic: number
          material_name: string
        }>
        const rows: CrusherStatementRow[] = rowsRaw
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
          .map((row) => ({
            id: String(row.id),
            sortOrder: row.sort_order,
            serialNo: row.serial_no ?? undefined,
            receiptDate: row.receipt_date,
            receiptNo: row.receipt_no ?? undefined,
            accountName: row.account_name ?? undefined,
            truckId: row.truck_id !== null ? String(row.truck_id) : undefined,
            tractorPlate: row.tractor_plate,
            trailerPlate: row.trailer_plate ?? undefined,
            cubic: Number(row.cubic) || 0,
            materialName: row.material_name,
          }))

        const rawPrices = (r.material_prices ?? {}) as Record<string, unknown>
        const materialPrices: Record<string, number> = {}
        for (const [k, v] of Object.entries(rawPrices)) {
          materialPrices[k] = Number(v) || 0
        }

        const parsedMeta = parseCrusherNotesAndKind(
          r.notes,
          (r as Record<string, unknown>).source_kind,
          partyNameById.get(String(r.party_id)),
          rows,
        )

        return {
          id: String(r.id),
          partyId: String(r.party_id),
          sourceKind: parsedMeta.sourceKind,
          periodFrom: r.period_from,
          periodTo: r.period_to,
          previousBalance: Number(r.previous_balance) || 0,
          paymentAmount: Number(r.payment_amount) || 0,
          materialPrices,
          status: r.status as CrusherStatement['status'],
          notes: parsedMeta.notes,
          rows,
        }
      })

      const profiles: UserProfile[] = (profilesRes.data ?? []).map((p) => ({
        userId: p.user_id,
        username: p.username ?? undefined,
        fullName: p.full_name,
        email: p.email,
        role: (p.role === 'admin' || p.role === 'viewer' ? p.role : 'accountant') as UserProfile['role'],
        isActive: p.is_active,
      }))

      setData({
        company,
        parties,
        materials,
        trucks,
        trips,
        payments,
        truckStatements,
        crusherStatements,
        profiles,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحميل البيانات من الخادم.')
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }, [])

  useEffect(() => {
    fetchAll(true)
  }, [fetchAll])

  const updateCompany = async (company: Company) => {
    setError(null)
    if (isDbId(company.id)) {
      const { error: err } = await supabase
        .from('company_settings')
        .update({
          name: company.name,
          owner: company.owner,
          phones: company.phones,
          address: company.address ?? null,
        })
        .eq('id', Number(company.id))
      if (err) {
        const msg = translateDbError(err)
        setError(msg)
        throw new Error(msg)
      }
      setData((prev) => ({ ...prev, company }))
    } else {
      const { data: inserted, error: err } = await supabase
        .from('company_settings')
        .insert({
          name: company.name,
          owner: company.owner,
          phones: company.phones,
          address: company.address ?? null,
        })
        .select()
        .single()
      if (err) {
        const msg = translateDbError(err)
        setError(msg)
        throw new Error(msg)
      }
      setData((prev) => ({
        ...prev,
        company: { ...company, id: String(inserted.id) },
      }))
    }
  }

  const upsertParty = async (party: Party): Promise<Party> => {
    setError(null)
    const payload = {
      name: party.name,
      type: party.type,
      phone: party.phone ?? null,
      notes: party.notes ?? null,
      opening_balance: party.openingBalance,
    }
    const query = isDbId(party.id)
      ? supabase.from('parties').update(payload).eq('id', Number(party.id)).select().single()
      : supabase.from('parties').insert(payload).select().single()
    const { data: row, error: err } = await query
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    const saved: Party = {
      id: String(row.id),
      name: row.name,
      type: row.type,
      phone: row.phone ?? undefined,
      notes: row.notes ?? undefined,
      openingBalance: Number(row.opening_balance) || 0,
    }
    setData((prev) => {
      const idx = prev.parties.findIndex((p) => p.id === saved.id)
      const next = idx === -1 ? [...prev.parties, saved] : prev.parties.map((p) => (p.id === saved.id ? saved : p))
      return { ...prev, parties: next.sort((a, b) => a.name.localeCompare(b.name, 'ar')) }
    })
    return saved
  }

  const deleteParty = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('parties').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({ ...prev, parties: prev.parties.filter((p) => p.id !== id) }))
  }

  const upsertMaterial = async (material: Material): Promise<Material> => {
    setError(null)
    const payload = { name: material.name, unit: material.unit || 'م3' }
    const query = isDbId(material.id)
      ? supabase.from('materials').update(payload).eq('id', Number(material.id)).select().single()
      : supabase.from('materials').insert(payload).select().single()
    const { data: row, error: err } = await query
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    const saved: Material = { id: String(row.id), name: row.name, unit: row.unit }
    setData((prev) => {
      const idx = prev.materials.findIndex((m) => m.id === saved.id)
      const next = idx === -1 ? [...prev.materials, saved] : prev.materials.map((m) => (m.id === saved.id ? saved : m))
      return { ...prev, materials: next }
    })
    return saved
  }

  const ensureMaterialByName = async (rawName: string): Promise<Material> => {
    const name = rawName.trim().replace(/\s+/g, ' ')
    if (!name) {
      throw new Error('برجاء كتابة نوع الخامة أولاً.')
    }
    const existingLocal = data.materials.find(
      (m) => m.name.trim().replace(/\s+/g, ' ') === name,
    )
    if (existingLocal) return existingLocal

    const { data: foundRow, error: findErr } = await supabase
      .from('materials')
      .select('*')
      .eq('name', name)
      .maybeSingle()
    if (!findErr && foundRow) {
      const found: Material = {
        id: String(foundRow.id),
        name: foundRow.name,
        unit: foundRow.unit || 'م3',
      }
      setData((prev) => {
        if (prev.materials.some((m) => m.id === found.id)) return prev
        return { ...prev, materials: [...prev.materials, found] }
      })
      return found
    }

    return upsertMaterial({ id: 'new', name, unit: 'م3' })
  }

  const deleteMaterial = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('materials').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({ ...prev, materials: prev.materials.filter((m) => m.id !== id) }))
  }

  const upsertTruck = async (truck: Truck): Promise<Truck> => {
    setError(null)
    const payload = {
      tractor_plate: truck.plate,
      trailer_plate: truck.trailerPlate ?? null,
      driver_name: truck.driverName ?? null,
      capacity_m3: truck.capacityM3,
      owner_party_id: truck.supplierId && isDbId(truck.supplierId) ? Number(truck.supplierId) : null,
    }
    const query = isDbId(truck.id)
      ? supabase.from('trucks').update(payload).eq('id', Number(truck.id)).select().single()
      : supabase.from('trucks').insert(payload).select().single()
    const { data: row, error: err } = await query
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    const saved: Truck = {
      id: String(row.id),
      plate: row.tractor_plate,
      trailerPlate: row.trailer_plate ?? undefined,
      driverName: row.driver_name ?? undefined,
      capacityM3: Number(row.capacity_m3) || 0,
      supplierId: row.owner_party_id !== null ? String(row.owner_party_id) : undefined,
    }
    setData((prev) => {
      const idx = prev.trucks.findIndex((t) => t.id === saved.id)
      const next = idx === -1 ? [...prev.trucks, saved] : prev.trucks.map((t) => (t.id === saved.id ? saved : t))
      return { ...prev, trucks: next }
    })
    return saved
  }

  const ensureTruckByPlate = async (
    rawTractor: string,
    rawTrailer?: string,
    capacityM3?: number,
    ownerPartyId?: string,
  ): Promise<Truck | null> => {
    const plate = rawTractor.trim()
    const trailerPlate = (rawTrailer ?? '').trim()
    if (!plate) return null

    const existing = data.trucks.find(
      (t) =>
        t.plate.trim() === plate &&
        (t.trailerPlate ?? '').trim() === trailerPlate,
    )
    if (existing) return existing

    return upsertTruck({
      id: 'new',
      plate,
      trailerPlate: trailerPlate || undefined,
      capacityM3: Math.max(0, Number(capacityM3) || 0),
      supplierId: ownerPartyId && isDbId(ownerPartyId) ? ownerPartyId : undefined,
    })
  }

  const deleteTruck = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('trucks').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({ ...prev, trucks: prev.trucks.filter((t) => t.id !== id) }))
  }

  const upsertTrip = async (trip: Trip): Promise<Trip> => {
    setError(null)
    const payload = {
      trip_date: trip.date,
      customer_id: Number(trip.customerId),
      supplier_id: trip.supplierId && isDbId(trip.supplierId) ? Number(trip.supplierId) : null,
      truck_id: trip.truckId && isDbId(trip.truckId) ? Number(trip.truckId) : null,
      material_id: Number(trip.materialId),
      location: trip.location,
      voucher_no: trip.voucherNo,
      cubic: trip.cubic,
      discount_cubic: trip.discount,
      sale_price: trip.salePrice,
      purchase_price: trip.purchasePrice,
      notes: trip.notes ?? null,
    }
    const query = isDbId(trip.id)
      ? supabase.from('trips').update(payload).eq('id', Number(trip.id)).select().single()
      : supabase.from('trips').insert(payload).select().single()
    const { data: row, error: err } = await query
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    const saved: Trip = {
      id: String(row.id),
      date: row.trip_date,
      customerId: String(row.customer_id),
      supplierId: row.supplier_id !== null ? String(row.supplier_id) : undefined,
      truckId: row.truck_id !== null ? String(row.truck_id) : '',
      materialId: String(row.material_id),
      location: row.location,
      voucherNo: row.voucher_no,
      cubic: Number(row.cubic) || 0,
      discount: Number(row.discount_cubic) || 0,
      salePrice: Number(row.sale_price) || 0,
      purchasePrice: Number(row.purchase_price) || 0,
      notes: row.notes ?? undefined,
    }
    setData((prev) => {
      const idx = prev.trips.findIndex((t) => t.id === saved.id)
      const next = idx === -1 ? [saved, ...prev.trips] : prev.trips.map((t) => (t.id === saved.id ? saved : t))
      return { ...prev, trips: next }
    })
    return saved
  }

  const deleteTrip = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('trips').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({ ...prev, trips: prev.trips.filter((t) => t.id !== id) }))
  }

  const upsertPayment = async (payment: Payment): Promise<Payment> => {
    setError(null)
    const payload = {
      payment_date: payment.date,
      party_id: Number(payment.partyId),
      amount: payment.amount,
      kind: payment.kind,
      method: payment.method,
      notes: payment.notes ?? null,
    }
    const query = isDbId(payment.id)
      ? supabase.from('payments').update(payload).eq('id', Number(payment.id)).select().single()
      : supabase.from('payments').insert(payload).select().single()
    const { data: row, error: err } = await query
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    const saved: Payment = {
      id: String(row.id),
      date: row.payment_date,
      partyId: String(row.party_id),
      amount: Number(row.amount) || 0,
      kind: row.kind,
      method: row.method,
      notes: row.notes ?? undefined,
    }
    setData((prev) => {
      const idx = prev.payments.findIndex((p) => p.id === saved.id)
      const next = idx === -1 ? [saved, ...prev.payments] : prev.payments.map((p) => (p.id === saved.id ? saved : p))
      return { ...prev, payments: next }
    })
    return saved
  }

  const deletePayment = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('payments').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({ ...prev, payments: prev.payments.filter((p) => p.id !== id) }))
  }

  const saveTruckStatement = async (
    stmt: Omit<TruckStatement, 'id' | 'statementNo'> & { id?: string; statementNo?: number },
  ): Promise<TruckStatement> => {
    setError(null)
    const cleanNotes = (stmt.notes ?? '').replace(CUSTODY_META_RE, '').trim() || null
    const custodyDeduction = round2(Number(stmt.custodyDeduction) || 0)
    const headerPayload = {
      party_id: Number(stmt.partyId),
      issue_date: stmt.issueDate,
      period_from: stmt.periodFrom,
      period_to: stmt.periodTo,
      previous_balance: stmt.previousBalance,
      custody_deduction: custodyDeduction,
      payment_on_account: stmt.paymentOnAccount,
      status: stmt.status,
      notes: cleanNotes,
    }
    const fallbackHeaderPayload = {
      party_id: Number(stmt.partyId),
      issue_date: stmt.issueDate,
      period_from: stmt.periodFrom,
      period_to: stmt.periodTo,
      previous_balance: stmt.previousBalance,
      payment_on_account: stmt.paymentOnAccount,
      status: stmt.status,
      notes: encodeNotesWithCustodyFallback(stmt.notes, custodyDeduction),
    }

    let statementRow: { id: number; statement_no: number }
    if (isDbId(stmt.id)) {
      let { data: updated, error: err } = await supabase
        .from('truck_statements')
        .update(headerPayload)
        .eq('id', Number(stmt.id))
        .select('id, statement_no')
        .single()
      if (isMissingCustodyColumnError(err)) {
        const retry = await supabase
          .from('truck_statements')
          .update(fallbackHeaderPayload)
          .eq('id', Number(stmt.id))
          .select('id, statement_no')
          .single()
        updated = retry.data
        err = retry.error
      }
      if (err || !updated) {
        const msg = translateDbError(err ?? { message: 'تعذر تحديث الكشف.' })
        setError(msg)
        throw new Error(msg)
      }
      statementRow = updated

      const [delRows, delCust] = await Promise.all([
        supabase.from('truck_statement_rows').delete().eq('statement_id', statementRow.id),
        supabase.from('truck_statement_custodies').delete().eq('statement_id', statementRow.id),
      ])
      if (delRows.error || delCust.error) {
        const msg = translateDbError((delRows.error || delCust.error)!)
        setError(msg)
        throw new Error(msg)
      }
    } else {
      let { data: inserted, error: err } = await supabase
        .from('truck_statements')
        .insert(headerPayload)
        .select('id, statement_no')
        .single()
      if (isMissingCustodyColumnError(err)) {
        const retry = await supabase
          .from('truck_statements')
          .insert(fallbackHeaderPayload)
          .select('id, statement_no')
          .single()
        inserted = retry.data
        err = retry.error
      }
      if (err || !inserted) {
        const msg = translateDbError(err ?? { message: 'تعذر حفظ الكشف.' })
        setError(msg)
        throw new Error(msg)
      }
      statementRow = inserted
    }

    let savedRows: TruckStatementRow[] = []
    if (stmt.rows.length > 0) {
      const rowsPayload = stmt.rows.map((r, idx) => ({
        statement_id: statementRow.id,
        sort_order: idx + 1,
        truck_id: r.truckId && isDbId(r.truckId) ? Number(r.truckId) : null,
        tractor_plate: r.tractorPlate,
        trailer_plate: r.trailerPlate ?? null,
        trips_count: r.tripsCount,
        cubic: r.cubic,
        discount: r.discount,
        unit_price: r.unitPrice,
        material_name: r.materialName,
        location: r.location,
        crusher_party_id: r.crusherPartyId && isDbId(r.crusherPartyId) ? Number(r.crusherPartyId) : null,
      }))
      const { data: insRows, error: rowsErr } = await supabase
        .from('truck_statement_rows')
        .insert(rowsPayload)
        .select()
      if (rowsErr) {
        const msg = translateDbError(rowsErr)
        setError(msg)
        throw new Error(msg)
      }
      savedRows = (insRows ?? []).map((row) => ({
        id: String(row.id),
        sortOrder: row.sort_order,
        truckId: row.truck_id !== null ? String(row.truck_id) : undefined,
        tractorPlate: row.tractor_plate,
        trailerPlate: row.trailer_plate ?? undefined,
        tripsCount: Number(row.trips_count) || 0,
        cubic: Number(row.cubic) || 0,
        discount: Number(row.discount) || 0,
        unitPrice: Number(row.unit_price) || 0,
        materialName: row.material_name,
        location: row.location,
        crusherPartyId: row.crusher_party_id !== null && row.crusher_party_id !== undefined ? String(row.crusher_party_id) : undefined,
      }))
    }

    let savedCustodies: TruckStatementCustody[] = []
    if (stmt.custodies.length > 0) {
      const custPayload = stmt.custodies.map((c) => ({
        statement_id: statementRow.id,
        custody_date: c.custodyDate,
        amount: c.amount,
        notes: c.notes ?? null,
      }))
      const { data: insCust, error: custErr } = await supabase
        .from('truck_statement_custodies')
        .insert(custPayload)
        .select()
      if (custErr) {
        const msg = translateDbError(custErr)
        setError(msg)
        throw new Error(msg)
      }
      savedCustodies = (insCust ?? []).map((c) => ({
        id: String(c.id),
        custodyDate: c.custody_date,
        amount: Number(c.amount) || 0,
        notes: c.notes ?? undefined,
      }))
    }

    const full: TruckStatement = {
      id: String(statementRow.id),
      statementNo: Number(statementRow.statement_no) || 0,
      partyId: stmt.partyId,
      issueDate: stmt.issueDate,
      periodFrom: stmt.periodFrom,
      periodTo: stmt.periodTo,
      previousBalance: stmt.previousBalance,
      custodyDeduction,
      paymentOnAccount: stmt.paymentOnAccount,
      status: stmt.status,
      notes: cleanNotes ?? undefined,
      rows: savedRows.sort((a, b) => a.sortOrder - b.sortOrder),
      custodies: savedCustodies.sort((a, b) => a.custodyDate.localeCompare(b.custodyDate)),
    }

    setData((prev) => {
      const idx = prev.truckStatements.findIndex((s) => s.id === full.id)
      const next =
        idx === -1
          ? [full, ...prev.truckStatements]
          : prev.truckStatements.map((s) => (s.id === full.id ? full : s))
      return {
        ...prev,
        truckStatements: next.sort((a, b) => b.statementNo - a.statementNo),
      }
    })

    return full
  }

  const deleteTruckStatement = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('truck_statements').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({
      ...prev,
      truckStatements: prev.truckStatements.filter((s) => s.id !== id),
    }))
  }

  const saveCrusherStatement = async (
    stmt: Omit<CrusherStatement, 'id'> & { id?: string },
  ): Promise<CrusherStatement> => {
    setError(null)
    const cleanNotes = (stmt.notes ?? '').replace(SOURCE_KIND_META_RE, '').trim() || null
    const sourceKind: CrusherSourceKind = stmt.sourceKind === 'quarry' ? 'quarry' : 'crusher'
    const headerPayload = {
      party_id: Number(stmt.partyId),
      source_kind: sourceKind,
      period_from: stmt.periodFrom,
      period_to: stmt.periodTo,
      previous_balance: stmt.previousBalance,
      payment_amount: stmt.paymentAmount,
      material_prices: stmt.materialPrices,
      status: stmt.status,
      notes: cleanNotes,
    }
    const fallbackHeaderPayload = {
      party_id: Number(stmt.partyId),
      period_from: stmt.periodFrom,
      period_to: stmt.periodTo,
      previous_balance: stmt.previousBalance,
      payment_amount: stmt.paymentAmount,
      material_prices: stmt.materialPrices,
      status: stmt.status,
      notes: encodeCrusherNotesWithKindFallback(stmt.notes, sourceKind),
    }

    let statementId: number
    if (isDbId(stmt.id)) {
      let { data: updated, error: err } = await supabase
        .from('crusher_statements')
        .update(headerPayload)
        .eq('id', Number(stmt.id))
        .select('id')
        .single()
      if (isMissingSourceKindColumnError(err)) {
        const retry = await supabase
          .from('crusher_statements')
          .update(fallbackHeaderPayload)
          .eq('id', Number(stmt.id))
          .select('id')
          .single()
        updated = retry.data
        err = retry.error
      }
      if (err || !updated) {
        const msg = translateDbError(err ?? { message: 'تعذر تحديث كشف الكسّارة.' })
        setError(msg)
        throw new Error(msg)
      }
      statementId = updated.id
      const { error: delErr } = await supabase
        .from('crusher_statement_rows')
        .delete()
        .eq('statement_id', statementId)
      if (delErr) {
        const msg = translateDbError(delErr)
        setError(msg)
        throw new Error(msg)
      }
    } else {
      let { data: inserted, error: err } = await supabase
        .from('crusher_statements')
        .insert(headerPayload)
        .select('id')
        .single()
      if (isMissingSourceKindColumnError(err)) {
        const retry = await supabase
          .from('crusher_statements')
          .insert(fallbackHeaderPayload)
          .select('id')
          .single()
        inserted = retry.data
        err = retry.error
      }
      if (err || !inserted) {
        const msg = translateDbError(err ?? { message: 'تعذر حفظ كشف الكسّارة.' })
        setError(msg)
        throw new Error(msg)
      }
      statementId = inserted.id
    }

    let savedRows: CrusherStatementRow[] = []
    if (stmt.rows.length > 0) {
      const rowsPayload = stmt.rows.map((r, idx) => ({
        statement_id: statementId,
        sort_order: idx + 1,
        serial_no: r.serialNo?.trim() || null,
        receipt_date: r.receiptDate,
        receipt_no: r.receiptNo?.trim() || null,
        account_name: r.accountName?.trim() || null,
        truck_id: r.truckId && isDbId(r.truckId) ? Number(r.truckId) : null,
        tractor_plate: r.tractorPlate,
        trailer_plate: r.trailerPlate?.trim() || null,
        cubic: r.cubic,
        material_name: r.materialName,
      }))
      const { data: insRows, error: rowsErr } = await supabase
        .from('crusher_statement_rows')
        .insert(rowsPayload)
        .select()
      if (rowsErr) {
        const msg = translateDbError(rowsErr)
        setError(msg)
        throw new Error(msg)
      }
      savedRows = (insRows ?? []).map((row) => ({
        id: String(row.id),
        sortOrder: row.sort_order,
        serialNo: row.serial_no ?? undefined,
        receiptDate: row.receipt_date,
        receiptNo: row.receipt_no ?? undefined,
        accountName: row.account_name ?? undefined,
        truckId: row.truck_id !== null ? String(row.truck_id) : undefined,
        tractorPlate: row.tractor_plate,
        trailerPlate: row.trailer_plate ?? undefined,
        cubic: Number(row.cubic) || 0,
        materialName: row.material_name,
      }))
    }

    const full: CrusherStatement = {
      id: String(statementId),
      partyId: stmt.partyId,
      sourceKind,
      periodFrom: stmt.periodFrom,
      periodTo: stmt.periodTo,
      previousBalance: stmt.previousBalance,
      paymentAmount: stmt.paymentAmount,
      materialPrices: stmt.materialPrices,
      status: stmt.status,
      notes: cleanNotes ?? undefined,
      rows: savedRows.sort((a, b) => a.sortOrder - b.sortOrder),
    }

    setData((prev) => {
      const idx = prev.crusherStatements.findIndex((s) => s.id === full.id)
      const next =
        idx === -1
          ? [full, ...prev.crusherStatements]
          : prev.crusherStatements.map((s) => (s.id === full.id ? full : s))
      return {
        ...prev,
        crusherStatements: next.sort((a, b) => b.periodTo.localeCompare(a.periodTo)),
      }
    })
    return full
  }

  const deleteCrusherStatement = async (id: string) => {
    setError(null)
    const { error: err } = await supabase.from('crusher_statements').delete().eq('id', Number(id))
    if (err) {
      const msg = translateDbError(err)
      setError(msg)
      throw new Error(msg)
    }
    setData((prev) => ({
      ...prev,
      crusherStatements: prev.crusherStatements.filter((s) => s.id !== id),
    }))
  }

  const invokeManageUsers = async <T,>(body: Record<string, unknown>): Promise<T> => {
    const { data: resData, error: fnErr } = await supabase.functions.invoke('manage-users', {
      body,
    })
    if (fnErr) {
      let message = 'تعذر تنفيذ العملية على المستخدم.'
      const ctx = (fnErr as { context?: { json?: () => Promise<unknown> } }).context
      if (ctx && typeof ctx.json === 'function') {
        try {
          const errBody = (await ctx.json()) as { error?: unknown }
          if (typeof errBody?.error === 'string' && errBody.error.trim()) {
            message = errBody.error
          }
        } catch {
          // keep fallback message
        }
      } else if (fnErr.message) {
        message = fnErr.message
      }
      throw new Error(message)
    }
    if (resData && typeof resData === 'object' && 'error' in resData && typeof (resData as { error?: unknown }).error === 'string') {
      throw new Error((resData as { error: string }).error)
    }
    return resData as T
  }

  const createUser = async (input: CreateUserInput): Promise<UserProfile> => {
    setError(null)
    const result = await invokeManageUsers<{ user: UserProfile }>({
      action: 'create',
      ...input,
    })
    const created = result.user
    setData((prev) => ({
      ...prev,
      profiles: [...prev.profiles, created],
    }))
    return created
  }

  const updateUser = async (input: UpdateUserInput): Promise<UserProfile> => {
    setError(null)
    const result = await invokeManageUsers<{ user: UserProfile }>({
      action: 'update',
      ...input,
    })
    const updated = result.user
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.userId === updated.userId ? updated : p)),
    }))
    return updated
  }

  const deleteUser = async (userId: string): Promise<void> => {
    setError(null)
    await invokeManageUsers<{ deletedUserId: string }>({
      action: 'delete',
      userId,
    })
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.userId !== userId),
    }))
  }

  return (
    <StoreContext.Provider
      value={{
        data,
        loading,
        syncing,
        error,
        clearError: () => setError(null),
        refreshAll: () => fetchAll(false),
        updateCompany,
        upsertParty,
        deleteParty,
        upsertMaterial,
        ensureMaterialByName,
        deleteMaterial,
        upsertTruck,
        ensureTruckByPlate,
        deleteTruck,
        upsertTrip,
        deleteTrip,
        upsertPayment,
        deletePayment,
        saveTruckStatement,
        deleteTruckStatement,
        saveCrusherStatement,
        deleteCrusherStatement,
        createUser,
        updateUser,
        deleteUser,
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
