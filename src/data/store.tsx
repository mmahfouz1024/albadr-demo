import React, { createContext, useContext, useEffect, useReducer } from 'react'
import type { Company, DemoData, Material, Party, Payment, Trip, Truck } from '../types'
import { createSeedData } from './seed'

const STORAGE_KEY = 'albadr-demo-v1'

type Action =
  | { type: 'RESET' }
  | { type: 'UPDATE_COMPANY'; payload: Company }
  | { type: 'UPSERT_PARTY'; payload: Party }
  | { type: 'DELETE_PARTY'; id: string }
  | { type: 'UPSERT_MATERIAL'; payload: Material }
  | { type: 'DELETE_MATERIAL'; id: string }
  | { type: 'UPSERT_TRUCK'; payload: Truck }
  | { type: 'DELETE_TRUCK'; id: string }
  | { type: 'UPSERT_TRIP'; payload: Trip }
  | { type: 'DELETE_TRIP'; id: string }
  | { type: 'UPSERT_PAYMENT'; payload: Payment }
  | { type: 'DELETE_PAYMENT'; id: string }

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  const idx = items.findIndex((i) => i.id === item.id)
  if (idx === -1) return [item, ...items]
  const next = items.slice()
  next[idx] = item
  return next
}

function reducer(state: DemoData, action: Action): DemoData {
  switch (action.type) {
    case 'RESET':
      return createSeedData()
    case 'UPDATE_COMPANY':
      return { ...state, company: action.payload }
    case 'UPSERT_PARTY':
      return { ...state, parties: upsertById(state.parties, action.payload) }
    case 'DELETE_PARTY':
      return { ...state, parties: state.parties.filter((p) => p.id !== action.id) }
    case 'UPSERT_MATERIAL':
      return { ...state, materials: upsertById(state.materials, action.payload) }
    case 'DELETE_MATERIAL':
      return { ...state, materials: state.materials.filter((m) => m.id !== action.id) }
    case 'UPSERT_TRUCK':
      return { ...state, trucks: upsertById(state.trucks, action.payload) }
    case 'DELETE_TRUCK':
      return { ...state, trucks: state.trucks.filter((t) => t.id !== action.id) }
    case 'UPSERT_TRIP':
      return { ...state, trips: upsertById(state.trips, action.payload) }
    case 'DELETE_TRIP':
      return { ...state, trips: state.trips.filter((t) => t.id !== action.id) }
    case 'UPSERT_PAYMENT':
      return { ...state, payments: upsertById(state.payments, action.payload) }
    case 'DELETE_PAYMENT':
      return { ...state, payments: state.payments.filter((p) => p.id !== action.id) }
    default:
      return state
  }
}

function loadInitialData(): DemoData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedData()
    const parsed = JSON.parse(raw) as Partial<DemoData>
    if (
      parsed &&
      parsed.company &&
      Array.isArray(parsed.parties) &&
      Array.isArray(parsed.materials) &&
      Array.isArray(parsed.trucks) &&
      Array.isArray(parsed.trips) &&
      Array.isArray(parsed.payments)
    ) {
      return parsed as DemoData
    }
  } catch {
    // ignore corrupted localStorage or blocked file:// storage
  }
  return createSeedData()
}

interface StoreContextValue {
  data: DemoData
  updateCompany: (company: Company) => void
  upsertParty: (party: Party) => void
  deleteParty: (id: string) => void
  upsertMaterial: (material: Material) => void
  deleteMaterial: (id: string) => void
  upsertTruck: (truck: Truck) => void
  deleteTruck: (id: string) => void
  upsertTrip: (trip: Trip) => void
  deleteTrip: (id: string) => void
  upsertPayment: (payment: Payment) => void
  deletePayment: (id: string) => void
  resetDemo: () => void
}

const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, loadInitialData)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // ignore storage quota errors
    }
  }, [data])

  const value: StoreContextValue = {
    data,
    updateCompany: (payload) => dispatch({ type: 'UPDATE_COMPANY', payload }),
    upsertParty: (payload) => dispatch({ type: 'UPSERT_PARTY', payload }),
    deleteParty: (id) => dispatch({ type: 'DELETE_PARTY', id }),
    upsertMaterial: (payload) => dispatch({ type: 'UPSERT_MATERIAL', payload }),
    deleteMaterial: (id) => dispatch({ type: 'DELETE_MATERIAL', id }),
    upsertTruck: (payload) => dispatch({ type: 'UPSERT_TRUCK', payload }),
    deleteTruck: (id) => dispatch({ type: 'DELETE_TRUCK', id }),
    upsertTrip: (payload) => dispatch({ type: 'UPSERT_TRIP', payload }),
    deleteTrip: (id) => dispatch({ type: 'DELETE_TRIP', id }),
    upsertPayment: (payload) => dispatch({ type: 'UPSERT_PAYMENT', payload }),
    deletePayment: (id) => dispatch({ type: 'DELETE_PAYMENT', id }),
    resetDemo: () => dispatch({ type: 'RESET' }),
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
