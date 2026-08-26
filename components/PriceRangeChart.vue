<script setup lang="ts">
import type { TooltipItem } from 'chart.js'
import Chart from 'chart.js/auto'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { VehicleSeries } from '~/types/vehicle'

const props = withDefaults(
  defineProps<{
    years: number[]
    series: VehicleSeries[]
    currency?: string
  }>(),
  { currency: 'THB' },
)

const canvas = ref<HTMLCanvasElement | null>(null)
let chart: Chart<'line'> | null = null

const colors = ['#e46f5a', '#2b8d82', '#416b99']

const rgba = (hex: string, opacity: number) => {
  const value = hex.replace('#', '')
  const red = Number.parseInt(value.slice(0, 2), 16)
  const green = Number.parseInt(value.slice(2, 4), 16)
  const blue = Number.parseInt(value.slice(4, 6), 16)

  return `rgba(${red}, ${green}, ${blue}, ${opacity})`
}

const formatCompact = (value: number) => {
  if (value >= 1_000_000)
    return `${props.currency} ${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${props.currency} ${Math.round(value / 1_000)}k`
  return `${props.currency} ${Math.round(value)}`
}

const formatRange = (band: { low: number; high: number }) =>
  `${formatCompact(band.low)} - ${formatCompact(band.high)}`

const renderChart = () => {
  if (!canvas.value) return

  chart?.destroy()
  chart = null

  if (!props.years.length || !props.series.length) return

  const datasets = props.series.flatMap((series, seriesIndex) => {
    const color = colors[seriesIndex] ?? colors[0]
    const lowerDatasetIndex = seriesIndex * 2
    const values = series.points.map((point) => point?.low ?? null)
    const highs = series.points.map((point) => point?.high ?? null)

    return [
      {
        label: `${series.model} lower bound`,
        data: values,
        borderColor: 'transparent',
        backgroundColor: 'transparent',
        pointRadius: 0,
        pointHoverRadius: 0,
        borderWidth: 0,
        tension: 0.28,
        spanGaps: true,
      },
      {
        label: series.model,
        data: highs,
        borderColor: color,
        backgroundColor: rgba(color, 0.16),
        borderWidth: 2.5,
        pointBackgroundColor: color,
        pointBorderColor: '#f4f3ed',
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        tension: 0.28,
        spanGaps: true,
        fill: {
          target: lowerDatasetIndex,
        },
      },
    ]
  })

  chart = new Chart(canvas.value, {
    type: 'line',
    data: {
      labels: props.years,
      datasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        intersect: false,
        mode: 'index',
      },
      animation: {
        duration: 650,
        easing: 'easeOutQuart',
      },
      layout: {
        padding: {
          top: 12,
          right: 12,
          bottom: 4,
        },
      },
      scales: {
        x: {
          grid: {
            color: 'rgba(23, 59, 50, 0.07)',
            drawTicks: false,
          },
          border: {
            display: false,
          },
          ticks: {
            color: '#6e7870',
            font: {
              family: 'DM Mono, SFMono-Regular, monospace',
              size: 11,
            },
            padding: 10,
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 8,
          },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(23, 59, 50, 0.09)',
            drawTicks: false,
          },
          border: {
            display: false,
          },
          ticks: {
            color: '#6e7870',
            font: {
              family: 'DM Mono, SFMono-Regular, monospace',
              size: 11,
            },
            padding: 10,
            callback: (value: string | number) => formatCompact(Number(value)),
          },
        },
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: '#173b32',
          titleColor: '#f4f3ed',
          bodyColor: '#dce9df',
          borderColor: '#416b99',
          borderWidth: 1,
          padding: 12,
          displayColors: false,
          titleFont: {
            family: 'DM Mono, SFMono-Regular, monospace',
            size: 11,
            weight: '500',
          },
          bodyFont: {
            family: 'Manrope, Avenir Next, sans-serif',
            size: 12,
            weight: '600',
          },
          callbacks: {
            title: (items: TooltipItem<'line'>[]) =>
              `Report year ${items[0]?.label ?? ''}`,
            label: (context: TooltipItem<'line'>) => {
              const seriesIndex = Math.floor(context.datasetIndex / 2)
              const point = props.series[seriesIndex]?.points[context.dataIndex]

              if (!point) return ''
              return `${props.series[seriesIndex]?.model}: ${formatRange(point)}`
            },
            filter: (context: TooltipItem<'line'>) =>
              context.datasetIndex % 2 === 1,
          },
        },
      },
    },
  })
}

watch(() => [props.years, props.series], renderChart, { deep: true })

onMounted(renderChart)

onBeforeUnmount(() => {
  chart?.destroy()
})
</script>

<template>
  <div class="chart-wrap relative h-[350px] w-full sm:h-[430px]">
    <canvas ref="canvas" aria-label="Vehicle price range chart" role="img" />
  </div>
</template>