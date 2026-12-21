'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ComputerIcon, Moon02Icon, Refresh01Icon, Sun01Icon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'

import {
  buildComboFilterResult,
  buildComboFrozenRows,
  buildNumberZodiacMap,
  comboFrozenStats,
  findBestCombo,
} from '@/lib/marksix/combo'
import { ZODIACS, getHalfWaveLabel } from '@/lib/marksix/constants'
import { syncFreezeRecords } from '@/lib/marksix/freeze'
import { buildHalfWaveRankingWithCache, halfWaveConsensus } from '@/lib/marksix/half-wave'
import { buildHeadRankingWithCache, headConsensus } from '@/lib/marksix/head'
import { buildTailRankingWithCache, tailConsensus } from '@/lib/marksix/tail'
import { buildRankingWithCache, consensus } from '@/lib/marksix/zodiac'

import { OverviewPanel } from './OverviewPanel'
import { StrategyTable } from './StrategyTable'
import { makeDataSignature } from './tokens'

const THEME_STORAGE_KEY = 'macaujc-theme-mode'
const THEME_CYCLE = ['auto', 'light', 'dark']

const TAB_OPTIONS = [
  { value: 'overview', label: '总览' },
  { value: 'zodiac', label: '生肖' },
  { value: 'tail', label: '尾数' },
  { value: 'head', label: '头数' },
  { value: 'halfWave', label: '半波' },
]

function applyDocumentTheme(mode) {
  if (typeof window === 'undefined') return 'dark'
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark = mode === 'dark' || (mode === 'auto' && prefersDark)
  const root = document.documentElement
  root.classList.toggle('dark', isDark)
  root.setAttribute('data-theme', isDark ? 'dark' : 'light')
  root.style.colorScheme = isDark ? 'dark' : 'light'
  return isDark ? 'dark' : 'light'
}

export default function DashboardClient() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState('overview')
  const [frozenRecords, setFrozenRecords] = useState([])
  const [themeMode, setThemeMode] = useState('auto')
  const [resolvedTheme, setResolvedTheme] = useState('dark')

  const [includeHalfWave, setIncludeHalfWave] = useState(true)
  const [filterZodiacRank, setFilterZodiacRank] = useState(1)
  const [filterTailRank, setFilterTailRank] = useState(1)
  const [filterHeadRank, setFilterHeadRank] = useState(1)
  const [filterHalfWaveRank, setFilterHalfWaveRank] = useState(1)
  const [filterResult, setFilterResult] = useState(null)
  const [bestComboInfo, setBestComboInfo] = useState(null)

  const signatureRef = useRef('')
  const activeAbortRef = useRef(null)

  // 初始化并监听系统深/浅色变化（支持 auto / light / dark）
  useEffect(() => {
    let initial = 'auto'
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === 'auto' || saved === 'light' || saved === 'dark') {
        initial = saved
      }
    } catch {}
    setThemeMode(initial)
    setResolvedTheme(applyDocumentTheme(initial))
  }, [])

  useEffect(() => {
    setResolvedTheme(applyDocumentTheme(themeMode))
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode)
    } catch {}

    if (themeMode !== 'auto' || !window.matchMedia) return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setResolvedTheme(applyDocumentTheme('auto'))
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [themeMode])

  const fetchHistory = useCallback(async ({ throwOnError = false } = {}) => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort()
    }
    const controller = new AbortController()
    activeAbortRef.current = controller

    try {
      const res = await fetch('/api/history', {
        cache: 'no-store',
        signal: controller.signal,
      })
      const text = await res.text()
      if (text.trim().startsWith('<')) {
        throw new Error(`/api/history 返回网页而不是 JSON（HTTP ${res.status}）`)
      }
      const json = JSON.parse(text)
      if (!res.ok || !json.ok) {
        throw new Error(json.message || `HTTP ${res.status}`)
      }

      const nextSig = makeDataSignature(json)
      setError('')
      // 内容签名未变化时跳过更新，避免无新开奖期号时每 30s 触发重算。
      if (nextSig !== signatureRef.current) {
        signatureRef.current = nextSig
        setData(json)
      }
      return json
    } catch (err) {
      if (err?.name === 'AbortError') return null
      const msg = err?.message || '获取开奖数据失败'
      setError(msg)
      if (throwOnError) throw err
      return null
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    fetchHistory()
    const timer = window.setInterval(() => {
      fetchHistory()
    }, 30000)
    return () => {
      window.clearInterval(timer)
      if (activeAbortRef.current) activeAbortRef.current.abort()
    }
  }, [fetchHistory])

  const history = data?.history || []
  const analysisHistory = data?.analysisHistory?.length ? data.analysisHistory : history
  const latest = data?.latest

  // 四维度全部复用单次切片缓存 + validation 记忆化缓存，原数学逻辑零改动。
  const zodiacBundle = useMemo(() => buildRankingWithCache(analysisHistory), [analysisHistory])
  const tailBundle = useMemo(() => buildTailRankingWithCache(analysisHistory), [analysisHistory])
  const headBundle = useMemo(() => buildHeadRankingWithCache(analysisHistory), [analysisHistory])
  const halfWaveBundle = useMemo(() => buildHalfWaveRankingWithCache(analysisHistory), [analysisHistory])

  const ranking = zodiacBundle.ranking
  const tRanking = tailBundle.ranking
  const hRanking = headBundle.ranking
  const hwRanking = halfWaveBundle.ranking

  const con = useMemo(() => consensus(ranking), [ranking])
  const tCon = useMemo(() => tailConsensus(tRanking), [tRanking])
  const hCon = useMemo(() => headConsensus(hRanking), [hRanking])
  const hwCon = useMemo(() => halfWaveConsensus(hwRanking), [hwRanking])

  const numberZodiacMap = useMemo(() => buildNumberZodiacMap(analysisHistory), [analysisHistory])

  // 同步冻结档案时直接复用上方缓存的每期推荐结果，避免 backfill 阶段二次重算。
  useEffect(() => {
    if (!analysisHistory.length) return
    const records = syncFreezeRecords(analysisHistory, data?.nextExpect, {
      currentZodiac: zodiacBundle.picksList,
      currentHead: headBundle.current,
      currentTail: tailBundle.current,
      currentHalfWave: halfWaveBundle.current,
      zodiacByExpect: zodiacBundle.byExpect,
      headByExpect: headBundle.byExpect,
      tailByExpect: tailBundle.byExpect,
      halfWaveByExpect: halfWaveBundle.byExpect,
    })
    setFrozenRecords(records)
  }, [analysisHistory, data?.nextExpect, zodiacBundle, headBundle, tailBundle, halfWaveBundle])

  const comboFrozenRows = useMemo(() => {
    if (!filterResult) return []
    return buildComboFrozenRows(
      frozenRecords,
      filterResult.zodiacId,
      filterResult.tailId,
      filterResult.headId,
      filterResult.includeHalfWave ? filterResult.halfWaveId : null
    )
  }, [
    frozenRecords,
    filterResult?.zodiacId,
    filterResult?.tailId,
    filterResult?.headId,
    filterResult?.halfWaveId,
    filterResult?.includeHalfWave,
  ])

  const comboStats20 = useMemo(() => comboFrozenStats(comboFrozenRows, 20), [comboFrozenRows])
  const comboStats30 = useMemo(() => comboFrozenStats(comboFrozenRows, 30), [comboFrozenRows])
  const comboStats50 = useMemo(() => comboFrozenStats(comboFrozenRows, 50), [comboFrozenRows])
  const comboStats100 = useMemo(() => comboFrozenStats(comboFrozenRows, 100), [comboFrozenRows])

  const copyText = useCallback(async (text, successTitle) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(successTitle, { description: text.slice(0, 72) })
    } catch {
      toast.warning('未能写入剪贴板', { description: text })
    }
  }, [])

  const copyZodiac = useCallback(() => {
    const excluded = ZODIACS.filter((z) => !con.picks.includes(z)).join(' ')
    copyText(
      `第${data?.nextExpect || '-'}期综合9生肖：${con.picks.join(' ')}｜排除：${excluded}`,
      '已复制综合 9 生肖'
    )
  }, [copyText, data?.nextExpect, con.picks])

  const copyTails = useCallback(() => {
    copyText(
      `第${data?.nextExpect || '-'}期综合8尾：${tCon.picks.map((t) => `${t}尾`).join(' ')}｜排除：${tCon.exclude.map((t) => `${t}尾`).join(' ')}`,
      '已复制综合 8 尾数'
    )
  }, [copyText, data?.nextExpect, tCon.picks, tCon.exclude])

  const copyHeads = useCallback(() => {
    copyText(
      `第${data?.nextExpect || '-'}期综合4头：${hCon.picks.map((h) => `${h}头`).join(' ')}｜排除：${hCon.exclude}头`,
      '已复制综合 4 头数'
    )
  }, [copyText, data?.nextExpect, hCon.picks, hCon.exclude])

  const copyHalfWaves = useCallback(() => {
    copyText(
      `第${data?.nextExpect || '-'}期综合5半波：${hwCon.picks.map(getHalfWaveLabel).join(' ')}｜排除：${getHalfWaveLabel(hwCon.exclude)}`,
      '已复制综合 5 半波'
    )
  }, [copyText, data?.nextExpect, hwCon.picks, hwCon.exclude])

  const copyFilterNumbers = useCallback(() => {
    if (!filterResult?.rows?.length) return
    const parts = [
      `第${data?.nextExpect || '-'}期组合筛选`,
      `九肖第${filterResult.zodiacRank}名`,
      `尾数第${filterResult.tailRank}名`,
      `头数第${filterResult.headRank}名`,
    ]
    if (filterResult.includeHalfWave && filterResult.halfWaveRank) {
      parts.push(`半波第${filterResult.halfWaveRank}名`)
    }
    parts.push(`号码：${filterResult.rows.map((x) => String(x.number).padStart(2, '0')).join(' ')}`)
    copyText(parts.join('｜'), '已复制筛选号码')
  }, [copyText, data?.nextExpect, filterResult])

  const scrollToComboResult = () => {
    window.setTimeout(() => {
      document.getElementById('combo-filter-result')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 60)
  }

  const runComboFilter = () => {
    setBestComboInfo(null)
    const zodiacStrategy = ranking[filterZodiacRank - 1]
    const tailStrategy = tRanking[filterTailRank - 1]
    const headStrategy = hRanking[filterHeadRank - 1]
    const halfWaveStrategy = includeHalfWave ? hwRanking[filterHalfWaveRank - 1] : null

    const rows = buildComboFilterResult(
      zodiacStrategy,
      tailStrategy,
      headStrategy,
      numberZodiacMap,
      halfWaveStrategy
    )

    setFilterResult({
      zodiacRank: filterZodiacRank,
      tailRank: filterTailRank,
      headRank: filterHeadRank,
      halfWaveRank: includeHalfWave ? filterHalfWaveRank : null,
      zodiacId: zodiacStrategy?.id,
      tailId: tailStrategy?.id,
      headId: headStrategy?.id,
      halfWaveId: halfWaveStrategy?.id || null,
      includeHalfWave,
      zodiacStrategy,
      tailStrategy,
      headStrategy,
      halfWaveStrategy,
      rows,
      createdAt: Date.now(),
    })

    if (!rows.length) {
      toast.warning('当前组合无交集号码', { description: '可以调整方案排名或关闭半波过滤再试。' })
    }
    scrollToComboResult()
  }

  const applyBestCombo = () => {
    const best = findBestCombo(
      frozenRecords,
      ranking,
      tRanking,
      hRanking,
      hwRanking,
      includeHalfWave
    )

    if (!best) {
      toast.warning('冻结历史不足', { description: '至少需要 20 期冻结数据才能计算最优组合。' })
      return
    }

    setFilterZodiacRank(best.zodiacRank)
    setFilterTailRank(best.tailRank)
    setFilterHeadRank(best.headRank)
    if (best.includeHalfWave && best.halfWaveRank) {
      setFilterHalfWaveRank(best.halfWaveRank)
    }
    setBestComboInfo(best)

    const rows = buildComboFilterResult(
      best.zodiacStrategy,
      best.tailStrategy,
      best.headStrategy,
      numberZodiacMap,
      best.includeHalfWave ? best.halfWaveStrategy : null
    )

    setFilterResult({
      zodiacRank: best.zodiacRank,
      tailRank: best.tailRank,
      headRank: best.headRank,
      halfWaveRank: best.includeHalfWave ? best.halfWaveRank : null,
      zodiacId: best.zodiacStrategy?.id,
      tailId: best.tailStrategy?.id,
      headId: best.headStrategy?.id,
      halfWaveId: best.includeHalfWave ? best.halfWaveStrategy?.id : null,
      includeHalfWave: best.includeHalfWave,
      zodiacStrategy: best.zodiacStrategy,
      tailStrategy: best.tailStrategy,
      headStrategy: best.headStrategy,
      halfWaveStrategy: best.includeHalfWave ? best.halfWaveStrategy : null,
      rows,
      createdAt: Date.now(),
      autoBest: true,
      autoBestScore: best.score,
    })

    toast.success('已选出当前最优组合', {
      description: best.includeHalfWave
        ? `九肖#${best.zodiacRank} + 尾#${best.tailRank} + 头#${best.headRank} + 半波#${best.halfWaveRank}（保留 ${rows.length} 号）`
        : `九肖#${best.zodiacRank} + 尾#${best.tailRank} + 头#${best.headRank}（保留 ${rows.length} 号）`,
    })
    scrollToComboResult()
  }

  const handleManualRefresh = async () => {
    setRefreshing(true)
    try {
      const json = await fetchHistory({ throwOnError: true })
      if (json?.ok) {
        toast.success('数据已更新', {
          description: `最新第 ${json.latest?.expect || '-'} 期 · 下一期 ${json.nextExpect || '-'}`,
        })
      }
    } catch (err) {
      toast.error('刷新失败', { description: err?.message || '请稍后重试' })
    } finally {
      setRefreshing(false)
    }
  }

  const cycleThemeMode = () => {
    setThemeMode((prev) => {
      const idx = THEME_CYCLE.indexOf(prev)
      return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]
    })
  }

  const isDark = resolvedTheme === 'dark'

  const themeMeta =
    themeMode === 'auto'
      ? {
          icon: ComputerIcon,
          label: `外观：跟随系统（当前${isDark ? '深色' : '浅色'}），点击切换为浅色模式`,
          colorClass: 'text-sky-600 dark:text-sky-300',
        }
      : themeMode === 'light'
        ? {
            icon: Sun01Icon,
            label: '外观：浅色模式，点击切换为深色模式',
            colorClass: 'text-amber-600 dark:text-amber-300',
          }
        : {
            icon: Moon02Icon,
            label: '外观：深色模式，点击切换为跟随系统',
            colorClass: 'text-violet-600 dark:text-violet-300',
          }

  return (
    <div className="aurora-stage">
      {/* 纯 DOM 渐变色球 + 细网格：浅色与深色各自匹配清晰柔和的波色背景，让 WebGL2 玻璃真实折射 */}
      <div
        aria-hidden
        className="aurora-orb -top-44 -left-32 size-[520px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(244,63,94,0.38) 0%, rgba(244,63,94,0.08) 48%, transparent 72%)'
            : 'radial-gradient(circle, rgba(244,63,94,0.22) 0%, rgba(244,63,94,0.05) 48%, transparent 72%)',
        }}
      />
      <div
        aria-hidden
        className="aurora-orb top-16 -right-36 size-[560px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(56,189,248,0.36) 0%, rgba(37,99,235,0.10) 48%, transparent 72%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.24) 0%, rgba(37,99,235,0.06) 48%, transparent 72%)',
        }}
      />
      <div
        aria-hidden
        className="aurora-orb bottom-8 left-1/4 size-[540px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(34,197,94,0.28) 0%, rgba(16,185,129,0.07) 48%, transparent 72%)'
            : 'radial-gradient(circle, rgba(34,197,94,0.20) 0%, rgba(16,185,129,0.05) 48%, transparent 72%)',
        }}
      />
      <div
        aria-hidden
        className="aurora-orb -bottom-44 right-1/6 size-[480px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(139,92,246,0.30) 0%, rgba(109,40,217,0.08) 50%, transparent 74%)'
            : 'radial-gradient(circle, rgba(139,92,246,0.20) 0%, rgba(109,40,217,0.05) 50%, transparent 74%)',
        }}
      />
      <div aria-hidden className="aurora-grid" />

      <div className="relative z-10 mx-auto max-w-[1440px] space-y-3 px-3 py-3 sm:space-y-4 sm:px-5 sm:py-5">
        {/* 顶栏：手机端规整两行（标题+图标操作 / 等宽标签），桌面端单行三栏 */}
        <header className="glass-panel flex flex-col gap-3 px-3.5 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-2 lg:justify-start lg:gap-3">
            <div className="flex min-w-0 flex-col gap-0.5 lg:flex-row lg:items-center lg:gap-2.5">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                新澳门六合彩
              </h1>
              <span className="text-[11px] whitespace-nowrap text-slate-500 sm:text-xs dark:text-slate-400 tabular-nums">
                开奖 {data?.historyCount || 0}/100 · 回测 {data?.analysisHistoryCount || 0}/160 · 冻结 {frozenRecords.length}/100
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2 lg:hidden">
              <GlassButton
                size="md"
                material="clear"
                aria-label={themeMeta.label}
                title={themeMeta.label}
                className={`w-10 !px-0 ${themeMeta.colorClass}`}
                onClick={cycleThemeMode}
              >
                <HugeiconsIcon icon={themeMeta.icon} />
              </GlassButton>

              <GlassButton
                size="md"
                material="tinted"
                aria-label={refreshing ? '刷新中' : '刷新数据'}
                title={refreshing ? '刷新中' : '刷新数据'}
                className="w-10 bg-sky-500 !px-0 text-white sm:w-auto sm:!px-4"
                disabled={refreshing}
                onClick={handleManualRefresh}
              >
                <HugeiconsIcon icon={Refresh01Icon} />
                <span className="hidden sm:inline">{refreshing ? '刷新中' : '刷新数据'}</span>
              </GlassButton>
            </div>
          </div>

          <GlassTabs
            aria-label="预测维度切换"
            size="md"
            value={tab}
            onValueChange={setTab}
            options={TAB_OPTIONS}
            className="w-full lg:w-auto [&_[role=radio]]:flex-1 [&_[role=radio]]:px-2 sm:[&_[role=radio]]:px-3.5 lg:[&_[role=radio]]:flex-none"
          />

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <GlassButton
              size="md"
              material="clear"
              aria-label={themeMeta.label}
              title={themeMeta.label}
              className={`w-10 !px-0 ${themeMeta.colorClass}`}
              onClick={cycleThemeMode}
            >
              <HugeiconsIcon icon={themeMeta.icon} />
            </GlassButton>

            <GlassButton
              size="md"
              material="tinted"
              className="bg-sky-500 text-white"
              icon={<HugeiconsIcon icon={Refresh01Icon} />}
              iconPosition="start"
              disabled={refreshing}
              onClick={handleManualRefresh}
            >
              {refreshing ? '刷新中' : '刷新数据'}
            </GlassButton>
          </div>
        </header>

        {error && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-sm text-rose-800 dark:text-rose-100">
            {error}
          </div>
        )}

        {data?.warnings?.length > 0 && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/12 px-4 py-3 text-xs text-amber-900 dark:text-amber-100">
            <strong className="mr-1.5">数据源提示：</strong>
            {data.warnings.join('；')}
          </div>
        )}

        {tab === 'overview' && (
          <OverviewPanel
            data={data}
            latest={latest}
            history={history}
            ranking={ranking}
            tRanking={tRanking}
            hRanking={hRanking}
            hwRanking={hwRanking}
            con={con}
            tCon={tCon}
            hCon={hCon}
            hwCon={hwCon}
            frozenRecords={frozenRecords}
            includeHalfWave={includeHalfWave}
            onIncludeHalfWaveChange={setIncludeHalfWave}
            filterZodiacRank={filterZodiacRank}
            filterTailRank={filterTailRank}
            filterHeadRank={filterHeadRank}
            filterHalfWaveRank={filterHalfWaveRank}
            onFilterZodiacRankChange={setFilterZodiacRank}
            onFilterTailRankChange={setFilterTailRank}
            onFilterHeadRankChange={setFilterHeadRank}
            onFilterHalfWaveRankChange={setFilterHalfWaveRank}
            onRunFilter={runComboFilter}
            onApplyBest={applyBestCombo}
            bestComboInfo={bestComboInfo}
            filterResult={filterResult}
            comboFrozenRows={comboFrozenRows}
            comboStats20={comboStats20}
            comboStats30={comboStats30}
            comboStats50={comboStats50}
            comboStats100={comboStats100}
            onCopyZodiac={copyZodiac}
            onCopyTail={copyTails}
            onCopyHead={copyHeads}
            onCopyHalfWave={copyHalfWaves}
            onCopyFilterNumbers={copyFilterNumbers}
            onSwitchTab={setTab}
          />
        )}

        {tab === 'zodiac' && (
          <StrategyTable
            type="zodiac"
            nextExpect={data?.nextExpect}
            ranking={ranking}
            consensusData={con}
            frozenRecords={frozenRecords}
            onCopy={copyZodiac}
          />
        )}

        {tab === 'tail' && (
          <StrategyTable
            type="tail"
            nextExpect={data?.nextExpect}
            ranking={tRanking}
            consensusData={tCon}
            frozenRecords={frozenRecords}
            onCopy={copyTails}
          />
        )}

        {tab === 'head' && (
          <StrategyTable
            type="head"
            nextExpect={data?.nextExpect}
            ranking={hRanking}
            consensusData={hCon}
            frozenRecords={frozenRecords}
            onCopy={copyHeads}
          />
        )}

        {tab === 'halfWave' && (
          <StrategyTable
            type="halfWave"
            nextExpect={data?.nextExpect}
            ranking={hwRanking}
            consensusData={hwCon}
            frozenRecords={frozenRecords}
            onCopy={copyHalfWaves}
          />
        )}

        <footer className="px-2 pb-4 text-center text-xs text-slate-500 dark:text-slate-400">
          数据源：{data?.source || 'macaujc.com / macaumarksix.com'} · 每 30 秒静默检查新期号 · 外观：{themeMode === 'auto' ? `跟随系统（当前${isDark ? '深色' : '浅色'}）` : themeMode === 'dark' ? '深色' : '浅色'} · 历史滚动回测仅供比较参考，不保证未来开奖结果
        </footer>
      </div>

      <GlassToaster title="系统通知" />
    </div>
  )
}
