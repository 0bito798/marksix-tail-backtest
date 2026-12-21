'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import { Copy01Icon, FilterIcon, SparklesIcon } from '@hugeicons/core-free-icons'

import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass/glass-button-group'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import {
  WAVE_LABELS,
  ZODIACS,
  getHalfWave,
  getHalfWaveLabel,
  getHead,
  getParity,
  getTail,
  getWave,
} from '@/lib/marksix/constants'
import { ComboResultCard } from './ComboResultCard'
import { StrategyTable } from './StrategyTable'
import { HalfWaveChip, HeadChip, LotteryBall, TailChip, ZodiacChip } from './tokens'

export function OverviewPanel({
  data,
  latest,
  history,
  ranking,
  tRanking,
  hRanking,
  hwRanking,
  con,
  tCon,
  hCon,
  hwCon,
  frozenRecords,
  includeHalfWave,
  onIncludeHalfWaveChange,
  filterZodiacRank,
  filterTailRank,
  filterHeadRank,
  filterHalfWaveRank,
  onFilterZodiacRankChange,
  onFilterTailRankChange,
  onFilterHeadRankChange,
  onFilterHalfWaveRankChange,
  onRunFilter,
  onApplyBest,
  bestComboInfo,
  filterResult,
  comboFrozenRows,
  comboStats20,
  comboStats30,
  comboStats50,
  comboStats100,
  onCopyZodiac,
  onCopyTail,
  onCopyHead,
  onCopyHalfWave,
  onCopyFilterNumbers,
  onSwitchTab,
}) {
  const zodiacOptions = ranking.map((item, idx) => ({
    value: String(idx + 1),
    label: `第${idx + 1}名｜${item.name}`,
  }))
  const tailOptions = tRanking.map((item, idx) => ({
    value: String(idx + 1),
    label: `第${idx + 1}名｜${item.label}`,
  }))
  const headOptions = hRanking.map((item, idx) => ({
    value: String(idx + 1),
    label: `第${idx + 1}名｜${item.label}`,
  }))
  const halfWaveOptions = hwRanking.map((item, idx) => ({
    value: String(idx + 1),
    label: `第${idx + 1}名｜${item.label}`,
  }))

  const excludedZodiacs = con.picks.length
    ? ZODIACS.filter((z) => !con.picks.includes(z))
    : []

  const scrollToSection = (sectionId, fallbackTab) => {
    const el = document.getElementById(sectionId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      onSwitchTab(fallbackTab)
    }
  }

  const latestSpecialWave = latest ? (latest.specialWave || getWave(latest.specialNumber)) : ''
  const latestSpecialParity = latest ? (latest.specialParity || getParity(latest.specialNumber)) : ''
  const latestSpecialHalfWave = latest
    ? (latest.specialHalfWave || getHalfWave(latest.specialNumber, latestSpecialWave))
    : ''

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Hero 展示区：两枚小型 GlassCard 悬浮于纯 DOM 彩色光晕之上，深浅色模式下均真实折射波色 */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <GlassCard className="p-4 sm:p-6">
          <div className="flex h-full flex-col justify-between gap-4 sm:gap-5">
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                    第 {data?.nextExpect || '-'} 期 · 四维共识推荐
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-600 sm:text-xs dark:text-slate-300">
                    {data?.nextExpectMeta?.rollover
                      ? '已自动识别跨年期号'
                      : '严格基于开奖前历史滚动验证与共识投票'}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full border border-slate-900/10 bg-white/55 px-2 py-0.5 text-[11px] text-slate-600 sm:border-0 sm:bg-transparent sm:px-0 sm:text-xs dark:border-white/12 dark:bg-black/25 dark:text-slate-300 sm:dark:bg-transparent tabular-nums">
                  冻结 {frozenRecords.length}/100
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                <div className="rounded-2xl border border-slate-900/10 bg-white/55 p-3 dark:border-white/12 dark:bg-black/25">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => scrollToSection('section-zodiac', 'zodiac')}
                      className="cursor-pointer font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-300 dark:hover:text-emerald-200"
                    >
                      综合 9 生肖 →
                    </button>
                    <span className="whitespace-nowrap text-rose-600 dark:text-rose-300">
                      排 {excludedZodiacs.join('、') || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-9 gap-1 sm:flex sm:flex-wrap sm:gap-1.5">
                    {con.picks.map((z) => (
                      <ZodiacChip key={z} z={z} className="!min-w-0 w-full px-0 sm:w-auto sm:!min-w-[30px] sm:px-2" />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-900/10 bg-white/55 p-3 dark:border-white/12 dark:bg-black/25">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => scrollToSection('section-halfwave', 'halfWave')}
                      className="cursor-pointer font-semibold text-rose-700 hover:text-rose-600 dark:text-rose-300 dark:hover:text-rose-200"
                    >
                      综合 5 半波 →
                    </button>
                    <span className="whitespace-nowrap text-rose-600 dark:text-rose-300">
                      排 {getHalfWaveLabel(hwCon.exclude)}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap">
                    {hwCon.picks.map((hw) => (
                      <HalfWaveChip key={hw} hw={hw} className="!min-w-0 w-full px-1 sm:w-auto sm:!min-w-[48px] sm:px-2" />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-900/10 bg-white/55 p-3 dark:border-white/12 dark:bg-black/25">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => scrollToSection('section-tail', 'tail')}
                      className="cursor-pointer font-semibold text-violet-700 hover:text-violet-600 dark:text-violet-300 dark:hover:text-violet-200"
                    >
                      综合 8 尾数 →
                    </button>
                    <span className="whitespace-nowrap text-rose-600 dark:text-rose-300">
                      排 {tCon.exclude.map((t) => `${t}尾`).join('、')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
                    {tCon.picks.map((t) => (
                      <TailChip key={t} t={t} className="!min-w-0 w-full sm:w-auto sm:!min-w-[42px]" />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-900/10 bg-white/55 p-3 dark:border-white/12 dark:bg-black/25">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => scrollToSection('section-head', 'head')}
                      className="cursor-pointer font-semibold text-sky-700 hover:text-sky-600 dark:text-sky-300 dark:hover:text-sky-200"
                    >
                      综合 4 头数 →
                    </button>
                    <span className="whitespace-nowrap text-rose-600 dark:text-rose-300">排 {hCon.exclude}头</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
                    {hCon.picks.map((h) => (
                      <HeadChip key={h} h={h} className="!min-w-0 w-full sm:w-auto sm:!min-w-[42px]" />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
                快捷复制下期共识
              </span>
              <GlassButtonGroup
                aria-label="复制下期共识"
                size="md"
                material="clear"
                className="w-full justify-between sm:w-auto [&_button]:flex-1 sm:[&_button]:flex-none"
              >
                <GlassButtonGroupItem onClick={onCopyZodiac}>9肖</GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem onClick={onCopyTail}>8尾</GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem onClick={onCopyHead}>4头</GlassButtonGroupItem>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem onClick={onCopyHalfWave}>半波</GlassButtonGroupItem>
              </GlassButtonGroup>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <div className="flex h-full flex-col justify-between gap-4">
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">最新开奖</h2>
                  <p className="mt-0.5 text-[11px] text-slate-600 sm:text-xs dark:text-slate-300 tabular-nums">
                    {latest ? `第 ${latest.expect} 期 · ${latest.openTime}` : '等待开奖数据...'}
                  </p>
                </div>
                {latest && <HalfWaveChip hw={latestSpecialHalfWave} className="shrink-0" />}
              </div>

              {latest ? (
                <div className="flex items-start justify-between gap-1 pt-1 sm:justify-start sm:gap-2">
                  {latest.numbers.slice(0, 6).map((n, i) => (
                    <LotteryBall
                      key={`${latest.expect}-${i}`}
                      n={n}
                      z={latest.zodiac?.[i]}
                      wave={latest.wave?.[i]}
                      responsive
                    />
                  ))}
                  <span className="pt-1.5 text-sm font-light text-slate-500 sm:pt-2 sm:text-lg dark:text-slate-400">+</span>
                  <LotteryBall
                    n={latest.specialNumber}
                    z={latest.specialZodiac}
                    wave={latestSpecialWave}
                    special
                    responsive
                  />
                </div>
              ) : (
                <p className="py-6 text-sm text-slate-600 dark:text-slate-300">正在拉取最新一期开奖结果...</p>
              )}
            </div>

            {latest && (
              <div className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-900/10 bg-white/55 px-2 py-2.5 text-center text-[11px] sm:gap-2 sm:p-3 sm:text-xs dark:border-white/12 dark:bg-black/25">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">特码</div>
                  <div className="mt-0.5 font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    {String(latest.specialNumber).padStart(2, '0')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">生肖</div>
                  <div className="mt-0.5 font-bold text-slate-900 dark:text-white">{latest.specialZodiac || '-'}</div>
                </div>
                <div className="whitespace-nowrap">
                  <div className="text-slate-500 dark:text-slate-400">头 / 尾</div>
                  <div className="mt-0.5 font-bold text-slate-900 dark:text-white tabular-nums">
                    {getHead(latest.specialNumber)}头 / {getTail(latest.specialNumber)}尾
                  </div>
                </div>
                <div className="whitespace-nowrap">
                  <div className="text-slate-500 dark:text-slate-400">波色单双</div>
                  <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {WAVE_LABELS[latestSpecialWave]?.[0] || '-'}{latestSpecialParity === 'odd' ? '单' : '双'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </GlassCard>
      </div>

      {/* 组合筛选面板 */}
      <section className="glass-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">组合号码筛选与自动寻优</h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {includeHalfWave
                ? '4 维交集筛选：九肖 × 尾数 × 头数 × 半波（自动最优比较 10,000 种组合）'
                : '3 维交集筛选：九肖 × 尾数 × 头数（自动最优比较 1,000 种组合）'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              checked={includeHalfWave}
              onChange={onIncludeHalfWaveChange}
              label="纳入半波筛选"
              size="md"
              color="#f43f5e"
            />
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${includeHalfWave ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
          <GlassSelect
            label="九肖方案排名"
            options={zodiacOptions}
            value={String(filterZodiacRank)}
            onValueChange={(v) => v && onFilterZodiacRankChange(Number(v))}
            placeholder="选择九肖排名"
            className="!w-full"
          />
          <GlassSelect
            label="尾数方案排名"
            options={tailOptions}
            value={String(filterTailRank)}
            onValueChange={(v) => v && onFilterTailRankChange(Number(v))}
            placeholder="选择尾数排名"
            className="!w-full"
          />
          <GlassSelect
            label="头数方案排名"
            options={headOptions}
            value={String(filterHeadRank)}
            onValueChange={(v) => v && onFilterHeadRankChange(Number(v))}
            placeholder="选择头数排名"
            className="!w-full"
          />
          {includeHalfWave && (
            <GlassSelect
              label="半波方案排名"
              options={halfWaveOptions}
              value={String(filterHalfWaveRank)}
              onValueChange={(v) => v && onFilterHalfWaveRankChange(Number(v))}
              placeholder="选择半波排名"
              className="!w-full"
            />
          )}
        </div>

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {bestComboInfo ? (
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                已自动选择：九肖第 {bestComboInfo.zodiacRank} 名 + 尾数第 {bestComboInfo.tailRank} 名 + 头数第 {bestComboInfo.headRank} 名
                {bestComboInfo.includeHalfWave && bestComboInfo.halfWaveRank
                  ? ` + 半波第 ${bestComboInfo.halfWaveRank} 名`
                  : ''}
                {' · '}评分 {bestComboInfo.score.toFixed(2)}
              </span>
            ) : (
              <span>选择各维度排名后筛选交集号码，或一键遍历全部组合寻优。</span>
            )}
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <GlassButton
              size="lg"
              material="tinted"
              className="w-full justify-center bg-emerald-600 text-white sm:w-auto"
              icon={<HugeiconsIcon icon={SparklesIcon} />}
              iconPosition="start"
              disabled={!frozenRecords.length}
              onClick={onApplyBest}
            >
              自动选择最优组合
            </GlassButton>
            <GlassButton
              size="lg"
              material="tinted"
              className="w-full justify-center bg-violet-600 text-white sm:w-auto"
              icon={<HugeiconsIcon icon={FilterIcon} />}
              iconPosition="start"
              disabled={!ranking.length || !tRanking.length || !hRanking.length || (includeHalfWave && !hwRanking.length)}
              onClick={onRunFilter}
            >
              筛选号码
            </GlassButton>
          </div>
        </div>
      </section>

      <ComboResultCard
        filterResult={filterResult}
        comboFrozenRows={comboFrozenRows}
        stats20={comboStats20}
        stats30={comboStats30}
        stats50={comboStats50}
        stats100={comboStats100}
        onCopyNumbers={onCopyFilterNumbers}
      />

      {/* 冻结档案摘要 */}
      <section className="glass-panel space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">全部方案冻结档案 · 最近 20 期</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            原有 v5 生肖/头/尾完整保留，半波独立键存档，刷新不改旧结果
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {frozenRecords.slice(0, 20).map((record) => {
            const zHit = record.zodiac?.[0]?.hit
            const tHit = record.tail?.[0]?.hit
            const hHit = record.head?.[0]?.hit
            const hwHit = record.halfWave?.[0]?.hit
            return (
              <div key={record.expect} className="glass-subpanel space-y-1.5 px-2.5 py-2.5 text-[11px] sm:p-3 sm:text-xs">
                <div className="flex items-center justify-between gap-1">
                  <strong className="whitespace-nowrap text-slate-900 dark:text-white tabular-nums">第{record.expect}期</strong>
                  <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-500 sm:text-[11px] dark:text-slate-400">
                    {record.source === 'live' ? '开奖前' : '补建'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-0.5 text-center text-slate-700 sm:flex sm:flex-wrap sm:items-center sm:gap-x-2.5 sm:gap-y-1 sm:text-left dark:text-slate-300">
                  <span className="whitespace-nowrap">肖1<b className={zHit ? 'ml-0.5 text-emerald-600 dark:text-emerald-400' : 'ml-0.5 text-rose-600 dark:text-rose-400'}>{zHit ? '中' : '错'}</b></span>
                  <span className="whitespace-nowrap">尾1<b className={tHit ? 'ml-0.5 text-emerald-600 dark:text-emerald-400' : 'ml-0.5 text-rose-600 dark:text-rose-400'}>{tHit ? '中' : '错'}</b></span>
                  <span className="whitespace-nowrap">头1<b className={hHit ? 'ml-0.5 text-emerald-600 dark:text-emerald-400' : 'ml-0.5 text-rose-600 dark:text-rose-400'}>{hHit ? '中' : '错'}</b></span>
                  <span className="whitespace-nowrap">
                    波1
                    <b className={hwHit ? 'ml-0.5 text-emerald-600 dark:text-emerald-400' : 'ml-0.5 text-rose-600 dark:text-rose-400'}>
                      {typeof hwHit === 'boolean' ? (hwHit ? '中' : '错') : '-'}
                    </b>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 四维度独立完整展示（保持与原站一致的一页浏览体验：生肖 / 尾数 / 头数 / 半波） */}
      <StrategyTable
        id="section-zodiac"
        type="zodiac"
        nextExpect={data?.nextExpect}
        ranking={ranking}
        consensusData={con}
        frozenRecords={frozenRecords}
        onCopy={onCopyZodiac}
      />

      <StrategyTable
        id="section-tail"
        type="tail"
        nextExpect={data?.nextExpect}
        ranking={tRanking}
        consensusData={tCon}
        frozenRecords={frozenRecords}
        onCopy={onCopyTail}
      />

      <StrategyTable
        id="section-head"
        type="head"
        nextExpect={data?.nextExpect}
        ranking={hRanking}
        consensusData={hCon}
        frozenRecords={frozenRecords}
        onCopy={onCopyHead}
      />

      <StrategyTable
        id="section-halfwave"
        type="halfWave"
        nextExpect={data?.nextExpect}
        ranking={hwRanking}
        consensusData={hwCon}
        frozenRecords={frozenRecords}
        onCopy={onCopyHalfWave}
      />

      {/* 最近 100 期特码开奖 */}
      <section className="glass-panel space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">最近 100 期特码开奖</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">红/蓝/绿球色标注特码波色（49 归绿单）</span>
        </div>

        <div className="scroll-thin grid max-h-[520px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
          {history.map((d) => {
            const wave = d.specialWave || getWave(d.specialNumber)
            return (
              <div key={d.expect} className="glass-subpanel flex items-center justify-between gap-2 p-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <LotteryBall n={d.specialNumber} wave={wave} compact />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white tabular-nums">第 {d.expect} 期</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">{d.openTime}</div>
                  </div>
                </div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{d.specialZodiac || '-'}</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
