export interface AxisTick {
  left: string
  label: string
}

export interface TraceAxis {
  stepMs: number
  maxMs: number
}

const DEFAULT_TARGET_INTERVALS = 5
const MAX_TICKS = 12

export function niceAxisStep(roughStep: number): number {
  if (!Number.isFinite(roughStep) || roughStep <= 0) return 1
  const base = Math.pow(10, Math.floor(Math.log10(roughStep)))
  const n = roughStep / base
  const mult = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return mult * base
}

export function computeTraceAxis(
  totalMs: number,
  targetIntervals = DEFAULT_TARGET_INTERVALS,
): TraceAxis {
  if (!Number.isFinite(totalMs) || totalMs <= 0) return { stepMs: 0, maxMs: 0 }
  const stepMs = niceAxisStep(totalMs / targetIntervals)
  return { stepMs, maxMs: Math.max(stepMs, Math.ceil(totalMs / stepMs) * stepMs) }
}

/** 整条时间轴按最大值统一单位，零刻度也使用相同单位。 */
export function formatAxisLabel(ms: number, maxMs: number): string {
  if (maxMs >= 60000) {
    let mins = Math.floor(ms / 60000)
    let secs = Math.round((ms % 60000) / 1000)
    if (secs >= 60) {
      mins += 1
      secs -= 60
    }
    return `${mins}m${String(secs).padStart(2, '0')}s`
  }
  if (maxMs >= 1000) {
    const secs = ms / 1000
    return `${Number.isInteger(secs) ? secs : secs.toFixed(1)}s`
  }
  return `${Math.round(ms)}ms`
}

export function buildAxisTicks(axis: TraceAxis): AxisTick[] {
  const { stepMs, maxMs } = axis
  if (!stepMs || !maxMs) return []
  const ticks: AxisTick[] = []
  // 留出浮点累计误差，防止漏掉终点刻度。
  for (let v = 0; v <= maxMs + stepMs / 1000 && ticks.length < MAX_TICKS; v += stepMs) {
    ticks.push({ left: `${(v / maxMs) * 100}%`, label: formatAxisLabel(v, maxMs) })
  }
  return ticks
}

export function axisGridStepPct(axis: TraceAxis): string {
  if (!axis.maxMs || !axis.stepMs) return '25%'
  return `${(axis.stepMs / axis.maxMs) * 100}%`
}
