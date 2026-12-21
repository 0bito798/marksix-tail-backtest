'use client'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { ZODIACS, getHalfWaveLabel, getWave } from '@/lib/marksix/constants'
import { pct } from '@/lib/marksix/stats'
import { LotteryBall } from './tokens'

export function ComboResultCard({
  filterResult,
  comboFrozenRows,
  stats20,
  stats30,
  stats50,
  stats100,
  onCopyNumbers,
}) {
  if (!filterResult) return null

  const useHW = Boolean(filterResult.includeHalfWave && filterResult.halfWaveId)

  const zodiacPicks = filterResult.zodiacStrategy?.picks || []
  const excludedZodiacs = zodiacPicks.length
    ? ZODIACS.filter((z) => !zodiacPicks.includes(z))
    : []

  const tailPicks = filterResult.tailStrategy?.picks || []
  const excludedTails = Array.isArray(filterResult.tailStrategy?.exclude)
    ? filterResult.tailStrategy.exclude
    : []

  const headPicks = filterResult.headStrategy?.picks || []
  const excludedHead = filterResult.headStrategy?.exclude

  return (
    <section
      id="combo-filter-result"
      className="glass-panel scroll-mt-5 space-y-5 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">组合筛选结果</h2>
            {filterResult.autoBest && (
              <span className="rounded-full border border-emerald-600/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-300/40 dark:bg-emerald-500/18 dark:text-emerald-200">
                自动最优组合
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            九肖第 {filterResult.zodiacRank} 名 + 尾数第 {filterResult.tailRank} 名 + 头数第 {filterResult.headRank} 名
            {useHW ? ` + 半波第 ${filterResult.halfWaveRank} 名` : '（未启用半波）'}
            {' · '}最终保留 <strong className="text-amber-600 dark:text-amber-300">{filterResult.rows.length}</strong> 个号码
          </p>
        </div>

        <GlassButton
          size="md"
          material="tinted"
          className="w-full justify-center bg-amber-500 text-slate-950 sm:w-auto"
          disabled={!filterResult.rows.length}
          onClick={onCopyNumbers}
        >
          复制筛选号码
        </GlassButton>
      </div>

      <div className="glass-subpanel space-y-1.5 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        <div>
          <strong className="text-emerald-700 dark:text-emerald-300">九肖：</strong>
          {zodiacPicks.join(' ')}
          {excludedZodiacs.length > 0 && (
            <span className="ml-2 font-medium text-rose-600 dark:text-rose-400">
              （排除 {excludedZodiacs.join(' ')}）
            </span>
          )}
        </div>
        <div>
          <strong className="text-violet-700 dark:text-violet-300">尾数：</strong>
          {tailPicks.map((t) => `${t}尾`).join(' ')}
          {excludedTails.length > 0 && (
            <span className="ml-2 font-medium text-rose-600 dark:text-rose-400">
              （排除 {excludedTails.map((t) => `${t}尾`).join('、')}）
            </span>
          )}
        </div>
        <div>
          <strong className="text-sky-700 dark:text-sky-300">头数：</strong>
          {headPicks.map((h) => `${h}头`).join(' ')}
          {excludedHead !== undefined && excludedHead !== null && (
            <span className="ml-2 font-medium text-rose-600 dark:text-rose-400">
              （排除 {excludedHead}头）
            </span>
          )}
        </div>
        {useHW && (
          <div>
            <strong className="text-rose-700 dark:text-rose-300">半波：</strong>
            {(filterResult.halfWaveStrategy?.picks || []).map((k) => getHalfWaveLabel(k)).join(' ')}
            <span className="ml-2 font-medium text-rose-600 dark:text-rose-400">
              （排除 {getHalfWaveLabel(filterResult.halfWaveStrategy?.exclude)}）
            </span>
          </div>
        )}
      </div>

      {filterResult.rows.length ? (
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 sm:gap-2 md:grid-cols-7 lg:grid-cols-8">
          {filterResult.rows.map((row) => (
            <div
              key={row.number}
              className="glass-subpanel flex flex-col items-center gap-1 px-1.5 py-2 text-center sm:gap-1.5 sm:px-2 sm:py-2.5"
            >
              <LotteryBall n={row.number} wave={row.wave || getWave(row.number)} compact />
              <span className="text-[10px] leading-tight font-medium text-slate-700 sm:text-[11px] dark:text-slate-300">
                {row.zodiac}·{row.head}头·{row.tail}尾
              </span>
              <span className="text-[10px] text-slate-500 sm:text-[11px] dark:text-slate-400">
                {row.halfWaveLabel}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 p-4 text-sm text-rose-700 dark:text-rose-200">
          当前组合条件没有交集号码，请调整方案排名或关闭半波过滤后重试。
        </div>
      )}

      <div className="space-y-3 border-t border-slate-900/10 pt-4 dark:border-white/10">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">当前组合 · 冻结命中统计</h3>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          统计严格按你选择的方案 ID 在冻结档案上匹配（{useHW ? '生肖、尾数、头数、半波 4 项全中' : '生肖、尾数、头数 3 项全中'}才计为「中」），刷新不会改变旧期结果。
        </p>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            ['近20期', stats20],
            ['近30期', stats30],
            ['近50期', stats50],
            ['近100期', stats100],
          ].map(([label, stat]) => {
            const rateColor =
              stat.hitRate >= 65
                ? 'text-emerald-600 dark:text-emerald-400'
                : stat.hitRate >= 48
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-rose-600 dark:text-rose-400'
            return (
              <div key={label} className="glass-subpanel p-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400">{label}组合命中率</div>
                <div className={`mt-1 text-2xl font-black tabular-nums ${rateColor}`}>
                  {pct(stat.hitRate)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {stat.hitCount}/{stat.testedCount} · 最大连错 {stat.maxMiss} · 当前连错 {stat.currentMiss}
                </div>
              </div>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {comboFrozenRows.slice(0, 20).map((row) => (
            <div key={row.expect} className="glass-subpanel p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-slate-900 dark:text-white tabular-nums">第 {row.expect} 期</strong>
                <span className={row.hit ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'font-bold text-rose-600 dark:text-rose-400'}>
                  {row.hit ? '中' : '未中'}
                </span>
              </div>
              <div className="mt-1.5 leading-relaxed text-slate-500 dark:text-slate-400">
                <span>
                  肖<b className={row.zodiacHit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{row.zodiacHit ? '中' : '错'}</b>
                </span>
                {' · '}
                <span>
                  尾<b className={row.tailHit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{row.tailHit ? '中' : '错'}</b>
                </span>
                {' · '}
                <span>
                  头<b className={row.headHit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{row.headHit ? '中' : '错'}</b>
                </span>
                {useHW && (
                  <>
                    {' · '}
                    <span>
                      半波<b className={row.halfWaveHit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{row.halfWaveHit ? '中' : '错'}</b>
                    </span>
                  </>
                )}
                <div className="mt-1 text-slate-700 dark:text-slate-300 tabular-nums">
                  特码 {String(row.actual?.specialNumber || 0).padStart(2, '0')} · {row.actual?.zodiac || '-'} · {row.actual?.head}头 · {row.actual?.tail}尾
                  {row.actual?.halfWave ? ` · ${getHalfWaveLabel(row.actual.halfWave)}` : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
