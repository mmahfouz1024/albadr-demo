export type PartyType = 'customer' | 'supplier'

export interface Party {
  id: string
  name: string
  type: PartyType
  phone?: string
  notes?: string
  openingBalance: number
}

export interface Material {
  id: string
  name: string
  unit: 'م3'
}

export interface Truck {
  id: string
  plate: string
  trailerPlate?: string
  driverName?: string
  capacityM3: number
  supplierId?: string
}

export interface Trip {
  id: string
  date: string // ISO YYYY-MM-DD
  customerId: string
  supplierId?: string
  truckId: string
  materialId: string
  location: string
  voucherNo: string
  cubic: number
  discount: number
  salePrice: number
  purchasePrice: number
  notes?: string
}

export type PaymentKind = 'payment' | 'discount'
export type PaymentMethod = 'نقدي' | 'تحويل' | 'شيك'

export interface Payment {
  id: string
  date: string // ISO YYYY-MM-DD
  partyId: string
  amount: number
  kind: PaymentKind
  method: PaymentMethod
  notes?: string
}

export interface Company {
  name: string
  owner: string
  phones: string
}

export interface DemoData {
  company: Company
  parties: Party[]
  materials: Material[]
  trucks: Truck[]
  trips: Trip[]
  payments: Payment[]
}
