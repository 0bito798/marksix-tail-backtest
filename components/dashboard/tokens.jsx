'use client'

import {
  WAVE_LABELS,
  getHalfWave,
  getHalfWaveLabel,
  getWave,
} from '@/lib/marksix/constants'

export function ZodiacChip({ z, className = '' }) {
  return (
    <span className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg border border-emerald-600/30 bg-emerald-500/14 px-1.5 text-xs font-bold whitespace-nowrap text-emerald-800 sm:min-w-[30px] sm:px-2 dark:border-emerald-300/40 dark:bg-emerald-500/20 dark:text-emerald-200 ${className}`}>
      {z}
    </span>
  )
}

export function HeadChip({ h, className = '' }) {
  return (
    <span className={`inline-flex h-7 min-w-[38px] items-center justify-center rounded-lg border border-sky-600/30 bg-sky-500/14 px-1.5 text-xs font-bold whitespace-nowrap text-sky-800 sm:min-w-[42px] sm:px-2 dark:border-sky-300/40 dark:bg-sky-500/20 dark:text-sky-200 ${className}`}>
      {h}头
    </span>
  )
}

export function TailChip({ t, className = '' }) {
  return (
    <span className={`inline-flex h-7 min-w-[38px] items-center justify-center rounded-lg border border-violet-600/30 bg-violet-500/14 px-1.5 text-xs font-bold whitespace-nowrap text-violet-800 sm:min-w-[42px] sm:px-2 dark:border-violet-300/40 dark:bg-violet-500/20 dark:text-violet-200 ${className}`}>
      {t}尾
    </span>
  )
}

const HALF_WAVE_STYLES = {
  redOdd: 'border-rose-600/35 bg-rose-500/16 text-rose-800 dark:border-rose-300/50 dark:bg-rose-500/22 dark:text-rose-100',
  redEven: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-300/40 dark:bg-rose-500/14 dark:text-rose-200',
  blueOdd: 'border-sky-600/35 bg-sky-500/16 text-sky-800 dark:border-sky-300/50 dark:bg-sky-500/22 dark:text-sky-100',
  blueEven: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-300/40 dark:bg-sky-500/14 dark:text-sky-200',
  greenOdd: 'border-emerald-600/35 bg-emerald-500/16 text-emerald-800 dark:border-emerald-300/50 dark:bg-emerald-500/22 dark:text-emerald-100',
  greenEven: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-300/40 dark:bg-emerald-500/14 dark:text-emerald-200',
}

export function HalfWaveChip({ hw, className = '' }) {
  const style = HALF_WAVE_STYLES[hw] || 'border-slate-400/40 bg-slate-500/15 text-slate-800 dark:border-white/20 dark:bg-white/10 dark:text-white'
  return (
    <span className={`inline-flex h-7 min-w-[44px] items-center justify-center rounded-lg border px-1.5 text-xs font-bold whitespace-nowrap sm:min-w-[48px] sm:px-2 ${style} ${className}`}>
      {getHalfWaveLabel(hw)}
    </span>
  )
}

const BALL_WAVE_STYLE = {
  red: 'bg-gradient-to-br from-rose-400 to-rose-600 text-white ring-rose-300/60',
  blue: 'bg-gradient-to-br from-sky-400 to-blue-600 text-white ring-sky-300/60',
  green: 'bg-gradient-to-br from-emerald-400 to-green-600 text-white ring-emerald-300/60',
}

export function LotteryBall({ n, z, wave, special = false, compact = false, responsive = false }) {
  const resolvedWave = wave || getWave(n)
  const palette = BALL_WAVE_STYLE[resolvedWave] || 'bg-slate-200 text-slate-900 ring-white/40'
  const sizeClass = compact
    ? 'size-8 text-xs'
    : responsive
      ? 'size-8 text-xs sm:size-10 sm:text-sm'
      : 'size-10 text-sm'
  const ringClass = special ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)]' : 'ring-1'

  return (
    <div className="flex shrink-0 flex-col items-center">
      <span className={`flex items-center justify-center rounded-full font-black tabular-nums ${sizeClass} ${palette} ${ringClass}`}>
        {String(n).padStart(2, '0')}
      </span>
      {z !== undefined && (
        <small className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">{z || '-'}</small>
      )}
    </div>
  )
}

export function getWaveBadgeText(number, waveOverride = '') {
  const wave = waveOverride || getWave(number)
  const hw = getHalfWave(number, wave)
  return `${WAVE_LABELS[wave] || '-'} · ${getHalfWaveLabel(hw)}`
}

export function makeDataSignature(data) {
  if (!data?.ok) return ''
  const history = data.analysisHistory?.length ? data.analysisHistory : (data.history || [])
  const first = history[0]
  const last = history[history.length - 1]
  return [
    history.length,
    first?.expect || '',
    first?.openCode || '',
    last?.expect || '',
    data.nextExpect || '',
    data.warnings?.length || 0,
  ].join('|')
}
