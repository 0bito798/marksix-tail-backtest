'use client'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { ZODIACS, getHalfWaveLabel } from '@/lib/marksix/constants'
import { getFrozenStats } from '@/lib/marksix/freeze'
import { pct } from '@/lib/marksix/stats'
import { HalfWaveChip, HeadChip, TailChip, ZodiacChip } from './tokens'

const TYPE_META = {
  zodiac: {
    title: '10 套优化 9 生肖公式',
    subtitle: '每套固定选 9 肖，覆盖 12 生肖中的 9 个；基于多窗口频率、近期加权、遗漏/回补、动量与低波动模型动态排名。',
    conTitle: '下期综合 9 生肖',
    copyLabel: '复制综合9生肖',
    pickCol: '下期9生肖',
    excludeCol: '排除3肖',
    thresholds: [75, 65],
    accentClass: 'bg-emerald-600 text-white',
  },
  tail: {
    title: '10 套优化 8 尾数公式',
    subtitle: '从 0–9 尾中排除 2 个最低概率尾（尾 0 仅 4 个号 4/49，尾 1–9 各 5 个号 5/49），保持原有 10 套概率模型与回测逻辑不变。',
    conTitle: '下期综合 8 尾数',
    copyLabel: '复制综合8尾',
    pickCol: '下期8尾',
    excludeCol: '排除2尾',
    thresholds: [82, 76],
    accentClass: 'bg-violet-600 text-white',
  },
  head: {
    title: '10 套优选 4 头数公式',
    subtitle: '从 0–4 头中排除 1 个最低概率头（0 头仅 9 个号 9/49，1–4 头各 10 个号 10/49），保持原有 10 套概率模型与回测逻辑不变。',
    conTitle: '下期综合 4 头数',
    copyLabel: '复制综合4头',
    pickCol: '下期4头',
    excludeCol: '排除1头',
    thresholds: [82, 78],
    accentClass: 'bg-sky-600 text-white',
  },
  halfWave: {
    title: '10 套优化 5 半波公式',
    subtitle: '红/蓝/绿 × 单/双 = 6 个半波（官网 macaujc.com 规则 49 归绿单，先验红单 8/红双 9/蓝单 8/蓝双 8/绿单 9/绿双 7），每套排除概率最低的 1 个半波保留 5 个。',
    conTitle: '下期综合 5 半波',
    copyLabel: '复制综合5半波',
    pickCol: '下期5半波',
    excludeCol: '排除1半波',
    thresholds: [86, 80],
    accentClass: 'bg-rose-600 text-white',
  },
}

function renderPickChips(type, picks) {
  if (type === 'zodiac') return picks.map((z) => <ZodiacChip key={z} z={z} />)
  if (type === 'tail') return picks.map((t) => <TailChip key={t} t={t} />)
  if (type === 'head') return picks.map((h) => <HeadChip key={h} h={h} />)
  return picks.map((hw) => <HalfWaveChip key={hw} hw={hw} />)
}

function formatExclude(type, exclude, picks = []) {
  if (type === 'zodiac') {
    return ZODIACS.filter((z) => !picks.includes(z)).join('、')
  }
  if (type === 'tail') return (exclude || []).map((t) => `${t}尾`).join('、')
  if (type === 'head') return `${exclude}头`
  if (type === 'halfWave') return getHalfWaveLabel(exclude)
  return ''
}

function formatActual(type, actual) {
  if (type === 'tail') return `${actual}尾`
  if (type === 'head') return `${actual}头`
  if (type === 'halfWave') return getHalfWaveLabel(actual)
  return actual
}

export function StrategyTable({
  id,
  type,
  nextExpect,
  ranking,
  consensusData,
  frozenRecords,
  onCopy,
}) {
  const meta = TYPE_META[type]
  const hasExcludeCol = type !== 'zodiac'
  const [goodThreshold, midThreshold] = meta.thresholds

  return (
    <section id={id} className="glass-panel scroll-mt-5 space-y-4 p-4 sm:p-5">
      <div className="glass-subpanel flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="space-y-2.5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{meta.title}</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {meta.conTitle} · 第 {nextExpect || '-'} 期 · 综合排除{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                {formatExclude(type, consensusData?.exclude, consensusData?.picks || [])}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {renderPickChips(type, consensusData?.picks || [])}
          </div>
        </div>

        <GlassButton
          size="md"
          material="tinted"
          className={`w-full justify-center sm:w-auto ${meta.accentClass}`}
          onClick={onCopy}
        >
          {meta.copyLabel}
        </GlassButton>
      </div>

      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{meta.subtitle}</p>
      <p className="text-[11px] text-slate-500 sm:hidden dark:text-slate-400">← 左右滑动表格查看完整滚动与冻结指标 →</p>

      <div className="scroll-thin overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
        <table className="data-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>方案</th>
              <th>模型逻辑</th>
              <th>{meta.pickCol}</th>
              {hasExcludeCol && <th>{meta.excludeCol}</th>}
              <th>近20滚动</th>
              <th>近30滚动</th>
              <th>近50滚动</th>
              <th>近100滚动</th>
              <th>冻结20</th>
              <th>冻结50</th>
              <th>冻结100</th>
              <th>冻结最大连错</th>
              <th>近20滚动走势</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((s, idx) => {
              const f20 = getFrozenStats(frozenRecords, type, s.id, 20)
              const f50 = getFrozenStats(frozenRecords, type, s.id, 50)
              const f100 = getFrozenStats(frozenRecords, type, s.id, 100)
              const r20Color =
                s.r20.hitRate >= goodThreshold
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : s.r20.hitRate >= midThreshold
                    ? 'text-amber-600 dark:text-amber-300'
                    : 'text-rose-600 dark:text-rose-400'

              return (
                <tr key={s.id}>
                  <td className="text-base font-black text-slate-900 dark:text-white tabular-nums">{idx + 1}</td>
                  <td className="font-bold whitespace-nowrap text-slate-900 dark:text-white">{s.name}</td>
                  <td className="max-w-[240px]">
                    {s.label && <div className="font-semibold text-sky-700 dark:text-sky-300">{s.label}</div>}
                    <div className="text-xs text-slate-500 dark:text-slate-400">{s.desc}</div>
                  </td>
                  <td className="min-w-[230px]">
                    <div className="flex flex-wrap gap-1.5">
                      {renderPickChips(type, s.picks || [])}
                    </div>
                  </td>
                  {hasExcludeCol && (
                    <td className="whitespace-nowrap">
                      <strong className="text-rose-600 dark:text-rose-400">
                        {formatExclude(type, s.exclude, s.picks || [])}
                      </strong>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        置信差 {((s.confidence || 0) * 100).toFixed(1)}%
                      </div>
                    </td>
                  )}
                  <td className="whitespace-nowrap tabular-nums">
                    <span className={`text-base font-black ${r20Color}`}>{pct(s.r20.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.r20.hitCount}/{s.r20.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{pct(s.r30.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.r30.hitCount}/{s.r30.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{pct(s.r50.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.r50.hitCount}/{s.r50.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{pct(s.r100.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.r100.hitCount}/{s.r100.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{pct(f20.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {f20.hitCount}/{f20.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{pct(f50.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {f50.hitCount}/{f50.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{pct(f100.hitRate)}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {f100.hitCount}/{f100.testedCount}
                    </div>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="font-bold text-slate-900 dark:text-white">{f50.maxMiss}</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">当前连错 {f20.currentMiss}</div>
                  </td>
                  <td>
                    <div className="grid min-w-[180px] grid-cols-10 gap-1">
                      {s.r20.rows
                        .slice()
                        .reverse()
                        .map((r) => (
                          <span
                            key={r.expect}
                            title={`第${r.expect}期 · ${formatActual(type, r.actual)} · ${r.hit ? '中' : '未中'}`}
                            className={`block size-4 rounded-[5px] ${r.hit ? 'bg-emerald-500' : 'bg-rose-500'}`}
                          />
                        ))}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
