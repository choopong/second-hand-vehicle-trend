import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const projectDirectory = dirname(fileURLToPath(import.meta.url))
const sourceDirectory = join(projectDirectory, '..', 'price-source')
const outputPath = join(
  projectDirectory,
  '..',
  'public',
  'data',
  'vehicle-prices.json',
)

const normalizeText = (value) => value.replace(/\s+/g, ' ').trim()

const getNumberTokens = (
  items,
  minimumX,
  maximumX = Number.POSITIVE_INFINITY,
) =>
  items
    .filter((item) => item.x >= minimumX && item.x < maximumX)
    .flatMap((item) => item.str.match(/\d[\d,]*/g) ?? [])
    .map((value) => Number(value.replaceAll(',', '')))
    .filter((value) => Number.isFinite(value))

const groupTextItemsByLine = (items) => {
  const lines = []

  for (const item of items
    .filter((candidate) => candidate.str.trim())
    .map((candidate) => ({
      str: normalizeText(candidate.str),
      x: candidate.transform[4],
      y: candidate.transform[5],
    }))
    .sort((left, right) => right.y - left.y || left.x - right.x)) {
    const line = lines.at(-1)

    if (!line || Math.abs(line.y - item.y) > 1.5) {
      lines.push({ y: item.y, items: [item] })
      continue
    }

    line.items.push(item)
  }

  return lines
}

const getLineText = (line) =>
  normalizeText(line.items.map((item) => item.str).join(' '))

const findBrandHeading = (lines, pageWidth, pageHeight) => {
  const heading = lines.find((line) => {
    if (line.y < pageHeight - 130 || line.items.length !== 1) return false

    const item = line.items[0]
    return (
      item.x > pageWidth * 0.4 &&
      item.x < pageWidth * 0.6 &&
      !/\d/.test(item.str)
    )
  })

  return heading ? getLineText(heading) : null
}

const findModelHeading = (line, pageHeight) => {
  if (line.y >= pageHeight - 130 || line.items[0]?.x <= 100) return null
  if (line.items.some((item) => item.x >= 300)) return null

  const text = getLineText(line)
  if (!text || /[ก-๙]/.test(text)) return null

  return text
}

const parseRows = (
  lines,
  reportYear,
  reportYearBuddhist,
  source,
  page,
  pageWidth,
  pageHeight,
  state,
) => {
  const rows = []

  const brandHeading = findBrandHeading(lines, pageWidth, pageHeight)
  if (brandHeading) state.brand = brandHeading

  for (const line of lines) {
    const modelHeading = findModelHeading(line, pageHeight)
    if (modelHeading) {
      state.model = modelHeading
      continue
    }

    const subModel = normalizeText(
      line.items
        .filter((item) => item.x < 300)
        .map((item) => item.str)
        .join(' '),
    )
    const vehicleYears = getNumberTokens(line.items, 300, 400)
    const prices = getNumberTokens(line.items, 400)

    if (!subModel || vehicleYears.length === 0 || prices.length < 2) continue

    const vehicleYearStart = vehicleYears[0]
    const vehicleYearEnd = vehicleYears[1] ?? vehicleYearStart
    const priceLow = prices[0]
    const priceHigh = prices[1]

    if (
      vehicleYearStart < 1900 ||
      vehicleYearEnd < vehicleYearStart ||
      vehicleYearStart > reportYear + 2 ||
      priceLow < 0 ||
      priceHigh < priceLow
    ) {
      continue
    }

    rows.push({
      brand: state.brand,
      model: state.model,
      subModel,
      reportYear,
      reportYearBuddhist,
      vehicleYearStart,
      vehicleYearEnd,
      priceLow,
      priceHigh,
      source,
      page,
    })
  }

  return rows
}

const extractReport = async (filename) => {
  const reportYearBuddhist = Number(filename.match(/price(\d{4})\.pdf$/i)?.[1])
  const reportYear = reportYearBuddhist - 543
  const data = new Uint8Array(await readFile(join(sourceDirectory, filename)))
  const document = await pdfjsLib.getDocument({ data, useSystemFonts: true })
    .promise
  const records = []
  const state = { brand: null, model: null }

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const lines = groupTextItemsByLine(content.items)
    const viewport = page.getViewport({ scale: 1 })
    records.push(
      ...parseRows(
        lines,
        reportYear,
        reportYearBuddhist,
        filename,
        pageNumber,
        viewport.width,
        viewport.height,
        state,
      ),
    )
  }

  const uniqueRecords = [
    ...new Map(
      records.map((record) => [
        [
          record.brand,
          record.model,
          record.subModel,
          record.reportYear,
          record.vehicleYearStart,
          record.vehicleYearEnd,
          record.priceLow,
          record.priceHigh,
        ].join('|'),
        record,
      ]),
    ).values(),
  ]

  return {
    source: filename,
    year: reportYear,
    buddhistYear: reportYearBuddhist,
    pages: document.numPages,
    records: uniqueRecords.length,
    extractedRecords: uniqueRecords,
  }
}

const filenames = (await readdir(sourceDirectory))
  .filter((filename) => /^price\d{4}\.pdf$/i.test(filename))
  .sort(
    (left, right) =>
      Number(left.match(/\d{4}/)?.[0]) - Number(right.match(/\d{4}/)?.[0]),
  )

if (filenames.length === 0) {
  throw new Error(`No price PDFs found in ${sourceDirectory}`)
}

const reports = []
const records = []

for (const filename of filenames) {
  const report = await extractReport(filename)
  reports.push({
    source: report.source,
    year: report.year,
    buddhistYear: report.buddhistYear,
    pages: report.pages,
    records: report.records,
  })
  records.push(...report.extractedRecords)
  console.log(
    `${filename}: ${report.records} records from ${report.pages} pages`,
  )
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(
  outputPath,
  `${JSON.stringify(
    {
      version: 1,
      currency: 'THB',
      reports,
      records,
    },
    null,
    2,
  )}\n`,
)

console.log(`Wrote ${records.length} records to ${outputPath}`)
