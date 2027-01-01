export type PartyType = 'customer' | 'supplier' | 'truck_owner' | 'warehouse'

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
  unit: string
}

export interface Truck {
  id: string
  plate: string // tractor / بابور
  trailerPlate?: string // trailer / مقطورة
  driverName?: string
  capacityM3: number
  supplierId?: string // owner_party_id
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

export type PaymentKind = 'payment' | 'custody' | 'discount'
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

export interface TruckStatementRow {
  id: string
  sortOrder: number
  truckId?: string
  tractorPlate: string
  trailerPlate?: string
  tripsCount: number
  cubic: number
  discount: number
  unitPrice: number
  materialName: string
  location: string
  crusherPartyId?: string
}

export interface CrusherStatementRow {
  id: string
  sortOrder: number
  serialNo?: string
  receiptDate: string // ISO YYYY-MM-DD
  receiptNo?: string
  accountName?: string
  truckId?: string
  tractorPlate: string
  trailerPlate?: string
  cubic: number
  materialName: string
}

export type CrusherSourceKind = 'crusher' | 'quarry'

export interface CrusherStatement {
  id: string
  partyId: string
  sourceKind: CrusherSourceKind
  periodFrom: string
  periodTo: string
  previousBalance: number
  paymentAmount: number
  materialPrices: Record<string, number>
  status: StatementStatus
  notes?: string
  rows: CrusherStatementRow[]
}

export interface TruckStatementCustody {
  id: string
  custodyDate: string // ISO YYYY-MM-DD
  amount: number
  notes?: string
}

export type StatementStatus = 'open' | 'settled'

export interface TruckStatement {
  id: string
  statementNo: number
  partyId: string
  issueDate: string
  periodFrom: string
  periodTo: string
  previousBalance: number
  custodyDeduction: number
  paymentOnAccount: number
  status: StatementStatus
  notes?: string
  rows: TruckStatementRow[]
  custodies: TruckStatementCustody[]
}

export interface Company {
  id?: string
  name: string
  owner: string
  phones: string
  address?: string
}

export type UserRole = 'admin' | 'accountant' | 'viewer'

export interface UserProfile {
  userId: string
  username?: string
  fullName: string
  email: string
  role: UserRole
  isActive: boolean
}

export interface CreateUserInput {
  username: string
  fullName: string
  password: string
  role: UserRole
  isActive: boolean
}

export interface UpdateUserInput {
  userId: string
  username?: string
  fullName?: string
  password?: string
  role?: UserRole
  isActive?: boolean
}

export interface AppData {
  company: Company
  parties: Party[]
  materials: Material[]
  trucks: Truck[]
  trips: Trip[]
  payments: Payment[]
  truckStatements: TruckStatement[]
  crusherStatements: CrusherStatement[]
  profiles: UserProfile[]
}

export interface DbTableStat {
  name: string
  rowCount: number
  sizeBytes: number
}

export interface DbStats {
  serverVersion: string
  databaseSizeBytes: number
  checkedAt: string
  tables: DbTableStat[]
}

export interface DbBackupPayload {
  schemaVersion: number
  app: string
  exportedAt: string
  counts: Record<string, number>
  tables: Record<string, unknown[]>
}

export type DbCleanupScope = 'trips' | 'payments' | 'truck_statements' | 'transactions'
