<script setup lang="ts">
import {
  ArrowUpRight,
  CalendarDays,
  CarFront,
  Check,
  ChevronDown,
  CircleAlert,
  Database,
  Gauge,
  RotateCcw,
  Search,
  X,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type {
  PriceBand,
  VehicleData,
  VehicleRecord,
  VehicleSeries,
} from '~/types/vehicle'

const runtimeConfig = useRuntimeConfig()
const records = ref<VehicleRecord[]>([])
const reportYears = ref<number[]>([])
const totalRecords = ref(0)
const isLoading = ref(true)
const loadError = ref('')
const searchQuery = ref('')
const dropdownOpen = ref(false)
const pickerRef = ref<HTMLElement | null>(null)

const fallbackModelNames = ['CIVIC', 'ALPHARD', 'COROLLA']
const selectedModels = ref<string[]>([])

const colors = ['#e46f5a', '#2b8d82', '#416b99']

const formatVehicleLabel = (record: VehicleRecord) =>
  [
    record.brand,
    record.model,
    record.subModel,
    `${record.vehicleYearStart}-${record.vehicleYearEnd}`,
  ]
    .filter(Boolean)
    .join(' ')

const modelOptions = computed(() => {
  const names = new Set(records.value.map(formatVehicleLabel))
  return [...names].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: 'base' }),
  )
})

const preferredModels = computed(() => {
  const labels = new Set<string>()

  for (const modelName of fallbackModelNames) {
    const record = records.value.find(
      (candidate) =>
        candidate.model?.toLocaleLowerCase() === modelName.toLocaleLowerCase(),
    )
    if (record) labels.add(formatVehicleLabel(record))
  }

  return [...labels]
})

const featuredModels = computed(() => {
  const options = modelOptions.value
  const featured = preferredModels.value
  return [
    ...featured,
    ...options.filter((model) => !featured.includes(model)),
  ].slice(0, 18)
})

const searchResults = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const candidates = query
    ? modelOptions.value.filter((model) =>
        model.toLocaleLowerCase().includes(query),
      )
    : featuredModels.value

  return candidates.slice(0, 18)
})

const recordsByModelYear = computed(() => {
  const grouped = new Map<string, PriceBand>()

  for (const record of records.value) {
    const vehicleLabel = formatVehicleLabel(record)
    if (!vehicleLabel) continue

    const key = `${vehicleLabel}|${record.reportYear}`
    const existing = grouped.get(key)

    if (!existing) {
      grouped.set(key, {
        low: record.priceLow,
        high: record.priceHigh,
        count: 1,
      })
      continue
    }

    existing.low = Math.min(existing.low, record.priceLow)
    existing.high = Math.max(existing.high, record.priceHigh)
    existing.count += 1
  }

  return grouped
})

const series = computed<VehicleSeries[]>(() =>
  selectedModels.value.map((model) => ({
    model,
    points: reportYears.value.map(
      (year) => recordsByModelYear.value.get(`${model}|${year}`) ?? null,
    ),
  })),
)

const selectedStats = computed(() =>
  series.value.map((item, index) => {
    const points = item.points.filter(
      (point): point is PriceBand => point !== null,
    )
    const latest = points.at(-1)
    const previous = points.at(-2)
    const latestMidpoint = latest ? (latest.low + latest.high) / 2 : 0
    const previousMidpoint = previous ? (previous.low + previous.high) / 2 : 0
    const change = previousMidpoint
      ? ((latestMidpoint - previousMidpoint) / previousMidpoint) * 100
      : 0

    return {
      model: item.model,
      color: colors[index] ?? colors[0],
      latest,
      change,
      coverage: points.length,
    }
  }),
)

const latestYear = computed(() => reportYears.value.at(-1) ?? 0)
const earliestYear = computed(() => reportYears.value[0] ?? 0)
const activeModelCount = computed(() => selectedModels.value.length)
const remainingSlots = computed(() => 3 - activeModelCount.value)

const formatNumber = (value: number) =>
  new Intl.NumberFormat('en-US').format(Math.round(value))

const formatCompact = (value: number) => {
  if (value >= 1_000_000) return `THB ${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `THB ${Math.round(value / 1_000)}k`
  return `THB ${formatNumber(value)}`
}

const formatRange = (band: PriceBand | undefined) => {
  if (!band) return 'No quote'
  return `${formatCompact(band.low)} - ${formatCompact(band.high)}`
}

const resetView = () => {
  selectedModels.value = preferredModels.value.slice(0, 3)
  searchQuery.value = ''
  dropdownOpen.value = false
}

const addModel = (model: string) => {
  if (selectedModels.value.includes(model) || selectedModels.value.length >= 3)
    return

  selectedModels.value = [...selectedModels.value, model]
  searchQuery.value = ''
  dropdownOpen.value = false
}

const removeModel = (model: string) => {
  selectedModels.value = selectedModels.value.filter(
    (selected) => selected !== model,
  )
}

const handleDocumentPointerDown = (event: PointerEvent) => {
  if (!pickerRef.value?.contains(event.target as Node))
    dropdownOpen.value = false
}

const loadData = async () => {
  isLoading.value = true
  loadError.value = ''
  const baseURL = runtimeConfig.app.baseURL.endsWith('/')
    ? runtimeConfig.app.baseURL
    : `${runtimeConfig.app.baseURL}/`

  try {
    const response = await fetch(`${baseURL}data/vehicle-prices.json`)
    if (!response.ok)
      throw new Error(`Data request failed with ${response.status}`)

    const data = (await response.json()) as VehicleData
    records.value = data.records
    reportYears.value = data.reports.map((report) => report.year)
    totalRecords.value = data.records.length

    const availableDefaults = preferredModels.value
    selectedModels.value = availableDefaults.length
      ? availableDefaults.slice(0, 3)
      : modelOptions.value.slice(0, 3)
  } catch (error) {
    loadError.value =
      error instanceof Error
        ? error.message
        : 'Unable to load the price dataset.'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  loadData()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})
</script>

<template>
  <div class="paper-grid min-h-screen overflow-hidden">
    <header class="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
      <div class="flex items-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-[#173b32] text-[#f4f3ed] shadow-[4px_4px_0_#bdd2c3]">
          <CarFront :size="21" :stroke-width="1.8" />
        </div>
        <div>
          <p class="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#6e7870]">Data / 01</p>
          <p class="text-sm font-extrabold tracking-[-0.03em] text-[#173b32]">2nd-hand Vehicle Trend</p>
        </div>
      </div>

      <div class="flex items-center gap-3">
        <div class="hidden items-center gap-2 rounded-full border border-[#cbd6cc] bg-[#eaf0e9] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#356052] sm:flex">
          <span class="h-1.5 w-1.5 rounded-full bg-[#2b8d82] shadow-[0_0_0_3px_#c9e3d9]" />
          Static archive
        </div>
        <button
          aria-label="Reset comparison"
          class="flex h-9 w-9 items-center justify-center rounded-full border border-[#d8ddd3] bg-[#f9f8f3] text-[#52635a] transition hover:border-[#173b32] hover:bg-[#173b32] hover:text-[#f4f3ed]"
          title="Reset comparison"
          type="button"
          @click="resetView"
        >
          <RotateCcw :size="16" :stroke-width="2" />
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-[1440px] px-5 pb-12 sm:px-8 lg:px-12">
      <section class="page-enter relative grid gap-8 pb-9 pt-7 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end lg:gap-16 lg:pt-12">
        <div>
          <div class="mb-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#e46f5a]">
            <span class="h-px w-8 bg-[#e46f5a]" />
            Thailand appraisal archive
          </div>
          <h1 class="max-w-3xl font-display text-5xl font-extrabold leading-[0.98] tracking-[-0.075em] text-[#173b32] sm:text-7xl lg:text-[86px]">
            Value,<br />year by year.
          </h1>
          <p class="mt-6 max-w-xl text-sm leading-7 text-[#66736b] sm:text-base">
            Trace the movement of second-hand vehicle appraisal ranges from a decade of published price books.
            Pick a model and let the corridor tell the story.
          </p>
        </div>

        <div class="fine-grid relative border-l border-[#d8ddd3] pl-5 lg:mb-1">
          <p class="font-mono text-[10px] uppercase tracking-[0.17em] text-[#6e7870]">Archive signal</p>
          <p class="mt-2 text-3xl font-extrabold tracking-[-0.06em] text-[#173b32]">
            {{ earliestYear }} - {{ latestYear }}
          </p>
          <p class="mt-2 text-xs leading-5 text-[#6e7870]">Fourteen annual reports, converted into one browsable price index.</p>
          <div class="mt-5 flex items-center gap-2 text-xs font-bold text-[#2b8d82]">
            <ArrowUpRight :size="15" :stroke-width="2.2" />
            <span>{{ formatNumber(totalRecords) }} extracted rows</span>
          </div>
        </div>
      </section>

      <div class="grid gap-4 border-y border-[#d8ddd3] py-4 sm:grid-cols-3">
        <div class="flex items-center gap-3 border-b border-[#d8ddd3] pb-4 sm:border-b-0 sm:border-r sm:pb-0">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-[#dce9df] text-[#173b32]"><CalendarDays :size="17" /></div>
          <div>
            <p class="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6e7870]">Price years</p>
            <p class="mt-0.5 text-sm font-extrabold text-[#173b32]">{{ reportYears.length || '--' }} reports</p>
          </div>
        </div>
        <div class="flex items-center gap-3 border-b border-[#d8ddd3] pb-4 sm:border-b-0 sm:border-r sm:pb-0 sm:pl-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f7ddd4] text-[#b94e3d]"><Database :size="17" /></div>
          <div>
            <p class="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6e7870]">Extracted rows</p>
            <p class="mt-0.5 text-sm font-extrabold text-[#173b32]">{{ totalRecords ? `${formatNumber(totalRecords)} points` : '--' }}</p>
          </div>
        </div>
        <div class="flex items-center gap-3 sm:pl-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-[#dde6ef] text-[#416b99]"><Gauge :size="17" /></div>
          <div>
            <p class="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6e7870]">Compare slots</p>
            <p class="mt-0.5 text-sm font-extrabold text-[#173b32]">{{ activeModelCount }} / 3 active</p>
          </div>
        </div>
      </div>

      <section class="page-enter delay-1 mt-7 grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-6">
        <aside class="relative self-start rounded-2xl border border-[#d8ddd3] bg-[#fbfaf5] p-5 shadow-[0_12px_35px_rgba(23,59,50,0.06)] sm:p-6">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#6e7870]">01 / Compare</p>
              <h2 class="mt-2 text-xl font-extrabold tracking-[-0.05em] text-[#173b32]">Choose a model</h2>
            </div>
            <span class="rounded-full bg-[#173b32] px-2.5 py-1 font-mono text-[10px] font-medium text-[#f4f3ed]">{{ activeModelCount }}/3</span>
          </div>

          <div ref="pickerRef" class="relative mt-6">
            <label class="mb-2 block text-[11px] font-bold text-[#52635a]" for="model-search">Search vehicle models</label>
            <div class="relative">
              <Search class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6e7870]" :size="16" />
              <input
                id="model-search"
                v-model="searchQuery"
                aria-controls="model-results"
                :aria-expanded="dropdownOpen"
                autocomplete="off"
                class="h-12 w-full rounded-xl border border-[#cdd7cd] bg-[#f4f3ed] pl-10 pr-10 text-sm font-semibold text-[#173b32] placeholder:text-[#8b958d] focus:border-[#2b8d82] focus:bg-white"
                placeholder="e.g. Civic, Alphard..."
                role="combobox"
                type="search"
                @focus="dropdownOpen = true"
                @keydown.esc="dropdownOpen = false"
              />
              <button
                v-if="searchQuery"
                aria-label="Clear model search"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#6e7870] hover:text-[#173b32]"
                title="Clear search"
                type="button"
                @click="searchQuery = ''"
              >
                <X :size="15" />
              </button>
              <ChevronDown v-else class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6e7870]" :size="16" />
            </div>

            <div v-if="dropdownOpen" id="model-results" class="search-menu absolute left-0 right-0 top-[78px] z-20 overflow-hidden rounded-xl border border-[#cdd7cd] bg-[#fbfaf5] shadow-[0_18px_40px_rgba(23,59,50,0.14)]">
              <div class="flex items-center justify-between border-b border-[#e1e5de] px-4 py-3">
                <span class="font-mono text-[10px] uppercase tracking-[0.13em] text-[#6e7870]">{{ searchQuery ? 'Matches' : 'Suggested' }}</span>
                <span class="text-[10px] font-bold text-[#8b958d]">{{ searchResults.length }} shown</span>
              </div>
              <div v-if="searchResults.length" class="max-h-64 overflow-y-auto p-1.5">
                <button
                  v-for="model in searchResults"
                  :key="model"
                  :class="selectedModels.includes(model) ? 'bg-[#e4eee6] text-[#527264]' : 'text-[#26382f] hover:bg-[#edf2eb] hover:text-[#173b32]'"
                  class="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-xs font-bold transition"
                  :disabled="selectedModels.includes(model) || activeModelCount >= 3"
                  type="button"
                  @click="addModel(model)"
                >
                  <span class="truncate">{{ model }}</span>
                  <Check v-if="selectedModels.includes(model)" :size="14" />
                  <span v-else class="font-mono text-[9px] uppercase tracking-[0.08em] text-[#8b958d]">Add</span>
                </button>
              </div>
              <div v-else class="px-4 py-6 text-center text-xs text-[#6e7870]">No extracted model matches that search.</div>
            </div>
          </div>

          <div class="mt-5 min-h-[112px]">
            <div class="mb-2 flex items-center justify-between">
              <p class="text-[11px] font-bold text-[#52635a]">On the chart</p>
              <p class="font-mono text-[10px] text-[#8b958d]">{{ remainingSlots }} open</p>
            </div>
            <div v-if="selectedModels.length" class="space-y-2">
              <div v-for="(model, index) in selectedModels" :key="model" class="flex items-center justify-between gap-3 rounded-lg border border-[#e0e5dd] bg-[#f4f3ed] px-3 py-2.5">
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: colors[index] }" />
                  <span class="truncate text-xs font-extrabold text-[#26382f]">{{ model }}</span>
                </div>
                <button
                  :aria-label="`Remove ${model}`"
                  class="shrink-0 text-[#8b958d] transition hover:text-[#e46f5a]"
                  :title="`Remove ${model}`"
                  type="button"
                  @click="removeModel(model)"
                >
                  <X :size="15" />
                </button>
              </div>
            </div>
            <div v-else class="rounded-lg border border-dashed border-[#cdd7cd] px-3 py-4 text-center text-xs text-[#6e7870]">Add a model to begin comparing.</div>
          </div>

          <div class="mt-6 border-t border-[#e1e5de] pt-5">
            <div class="flex items-start gap-2.5 text-[#6e7870]">
              <CircleAlert class="mt-0.5 shrink-0 text-[#e46f5a]" :size="15" />
              <p class="text-[11px] leading-5">A band combines every extracted trim for the exact model label in each report year.</p>
            </div>
          </div>
        </aside>

        <section class="min-w-0 rounded-2xl border border-[#d8ddd3] bg-[#fbfaf5] shadow-[0_12px_35px_rgba(23,59,50,0.06)]">
          <div class="border-b border-[#e1e5de] px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
            <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <p class="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#6e7870]">02 / Price corridor</p>
                <h2 class="mt-2 text-2xl font-extrabold tracking-[-0.06em] text-[#173b32]">Appraisal range by report year</h2>
              </div>
              <div class="flex items-center gap-2 rounded-lg bg-[#e9eee7] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#527264]">
                <span class="h-2 w-2 rounded-full bg-[#2b8d82]" />
                Lower / upper bound
              </div>
            </div>

            <div v-if="selectedStats.length" class="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <div v-for="stat in selectedStats" :key="stat.model" class="flex min-w-0 items-center justify-between gap-3 border-l-2 pl-3" :style="{ borderColor: stat.color }">
                <div class="min-w-0">
                  <p class="truncate text-[11px] font-extrabold text-[#26382f]">{{ stat.model }}</p>
                  <p class="mt-1 truncate font-mono text-[10px] text-[#6e7870]">{{ stat.latest ? formatRange(stat.latest) : 'No report match' }}</p>
                </div>
                <span v-if="stat.latest && stat.coverage > 1" :class="stat.change >= 0 ? 'text-[#2b8d82]' : 'text-[#e46f5a]'" class="shrink-0 font-mono text-[10px] font-medium">
                  {{ stat.change >= 0 ? '+' : '' }}{{ stat.change.toFixed(1) }}%
                </span>
              </div>
            </div>
          </div>

          <div class="fine-grid px-4 py-4 sm:px-7 sm:py-6">
            <div v-if="isLoading" class="flex h-[350px] items-center justify-center sm:h-[430px]">
              <div class="w-52 overflow-hidden rounded-full bg-[#dce5dc]">
                <div class="loading-line h-1 w-full" />
              </div>
            </div>
            <div v-else-if="loadError" class="flex h-[350px] flex-col items-center justify-center text-center sm:h-[430px]">
              <CircleAlert class="text-[#e46f5a]" :size="24" />
              <p class="mt-3 text-sm font-extrabold text-[#173b32]">Could not load the archive</p>
              <p class="mt-1 max-w-xs text-xs leading-5 text-[#6e7870]">{{ loadError }}</p>
              <button class="mt-4 rounded-lg bg-[#173b32] px-4 py-2 text-xs font-bold text-[#f4f3ed] hover:bg-[#2b8d82]" type="button" @click="loadData">Retry</button>
            </div>
            <div v-else-if="!selectedModels.length" class="flex h-[350px] flex-col items-center justify-center text-center sm:h-[430px]">
              <Search class="text-[#2b8d82]" :size="24" />
              <p class="mt-3 text-sm font-extrabold text-[#173b32]">Your chart is ready</p>
              <p class="mt-1 max-w-xs text-xs leading-5 text-[#6e7870]">Search the archive and add up to three exact model labels.</p>
            </div>
            <ClientOnly v-else>
              <PriceRangeChart :series="series" :years="reportYears" />
            </ClientOnly>
          </div>

          <div class="flex flex-col gap-2 border-t border-[#e1e5de] px-5 py-4 text-[10px] text-[#6e7870] sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <p><span class="font-bold text-[#52635a]">Source:</span> annual vehicle price books in <span class="font-mono">price-source/</span></p>
            <p class="font-mono uppercase tracking-[0.1em]">Report years use Gregorian calendar</p>
          </div>
        </section>
      </section>

      <section class="page-enter delay-2 mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
        <div class="rounded-2xl border border-[#d8ddd3] bg-[#173b32] p-5 text-[#f4f3ed] sm:p-7">
          <div class="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p class="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9fc3b1]">Reading the band</p>
              <p class="mt-2 max-w-xl text-lg font-extrabold leading-snug tracking-[-0.04em]">Every corridor holds the market's reported low and high appraisal in the same frame.</p>
            </div>
            <div class="flex shrink-0 items-center gap-2 text-xs font-bold text-[#9fc3b1]">
              <span class="h-2.5 w-2.5 rounded-full bg-[#e46f5a]" />
              <span class="h-2.5 w-2.5 rounded-full bg-[#2b8d82]" />
              <span class="h-2.5 w-2.5 rounded-full bg-[#416b99]" />
              Three voices, one view
            </div>
          </div>
        </div>
        <div class="rounded-2xl border border-[#d8ddd3] bg-[#dce9df] p-5 sm:p-6">
          <p class="font-mono text-[10px] uppercase tracking-[0.18em] text-[#527264]">Dataset note</p>
          <p class="mt-2 text-sm font-extrabold leading-6 tracking-[-0.02em] text-[#173b32]">Raw PDFs stay in the repo. The browser reads the extracted JSON only.</p>
        </div>
      </section>
    </main>

    <footer class="mx-auto flex max-w-[1440px] flex-col gap-2 px-5 pb-7 text-[10px] uppercase tracking-[0.14em] text-[#8b958d] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
      <span>2nd-hand Vehicle Trend / static edition</span>
      <span>Nuxt + Tailwind + PWA</span>
    </footer>
  </div>
</template>