export interface VehicleRecord {
  brand: string | null
  model: string | null
  subModel: string
  reportYear: number
  reportYearBuddhist: number
  vehicleYearStart: number
  vehicleYearEnd: number
  priceLow: number
  priceHigh: number
  source: string
  page: number
}

export interface ReportMeta {
  source: string
  year: number
  buddhistYear: number
  pages: number
  records: number
}

export interface VehicleData {
  version: number
  currency: string
  reports: ReportMeta[]
  records: VehicleRecord[]
}

export interface PriceBand {
  low: number
  high: number
  count: number
}

export interface VehicleSeries {
  model: string
  points: Array<PriceBand | null>
}
