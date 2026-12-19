import { NextResponse } from 'next/server'
import {
  normalizeWaveName,
  getWave,
  getParity,
  getHalfWave,
} from '@/lib/marksix/constants'
import {
  parseExpect,
  formatExpect,
  resolveNextExpect,
  getPrevYearProbeCandidates,
  findMaxSeqInYear,
  buildSameYearFallbackTargets,
  buildPrevYearFallbackTargets,
} from '@/lib/marksix/expect-utils'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const HISTORY_HOST = 'https://history.macaumarksix.com'
const LATEST_URL = 'https://macaumarksix.com/api/macaujc2.com'

const DISPLAY_HISTORY = 100
const ANALYSIS_HISTORY = 160
const TIMEOUT_MS = 12000

const ZODIAC_MAP = {
  '鼠': '鼠', '牛': '牛', '虎': '虎', '兔': '兔',
  '龙': '龙', '龍': '龙', '蛇': '蛇',
  '马': '马', '馬': '马', '羊': '羊', '猴': '猴',
  '鸡': '鸡', '雞': '鸡', '狗': '狗',
  '猪': '猪', '豬': '猪',
}

function normalizeZodiacName(value) {
  const key = String(value || '').trim()
  return ZODIAC_MAP[key] || key
}

function parseOpenCode(openCode) {
  if (!openCode) return []
  return String(openCode)
    .split(',')
    .map((n) => Number(String(n).trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 49)
}

function parseZodiac(value) {
  if (!value) return []
  const source = Array.isArray(value) ? value : String(value).split(',')
  return source.map(normalizeZodiacName).filter(Boolean)
}

function parseWaveList(value, numbers) {
  const rawList = value
    ? (Array.isArray(value) ? value : String(value).split(','))
    : []

  return numbers.slice(0, 7).map((num, idx) =>
    normalizeWaveName(rawList[idx]) || getWave(num)
  )
}

function normalizeItem(item) {
  const numbers = parseOpenCode(item?.openCode)
  const zodiac = parseZodiac(item?.zodiac)

  if (numbers.length < 7) return null

  const slicedNumbers = numbers.slice(0, 7)
  const wave = parseWaveList(item?.wave, slicedNumbers)
  const specialNumber = slicedNumbers[6]
  const specialWave = wave[6] || getWave(specialNumber)
  const specialParity = getParity(specialNumber)
  const specialHalfWave = getHalfWave(specialNumber, specialWave)

  return {
    expect: String(item?.expect || ''),
    openTime: item?.openTime || '',
    openCode: slicedNumbers.join(','),
    numbers: slicedNumbers,
    specialNumber,
    zodiac: zodiac.slice(0, 7),
    specialZodiac: zodiac[6] || '',
    wave,
    specialWave,
    specialParity,
    specialHalfWave,
  }
}

function sortHistory(list) {
  return [...list].sort((a, b) => {
    const ea = BigInt(String(a?.expect || '0').replace(/\D/g, '') || '0')
    const eb = BigInt(String(b?.expect || '0').replace(/\D/g, '') || '0')

    if (ea !== eb) return eb > ea ? 1 : -1

    const ta = new Date(a?.openTime || 0).getTime()
    const tb = new Date(b?.openTime || 0).getTime()
    return tb - ta
  })
}

async function fetchJson(url, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        accept: 'application/json, text/plain, */*',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150 Safari/537.36',
      },
    })

    const text = await res.text()

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }

    if (!text || !text.trim()) {
      throw new Error('接口返回空内容')
    }

    if (text.trim().startsWith('<')) {
      throw new Error('接口返回网页而不是JSON')
    }

    try {
      return JSON.parse(text)
    } catch {
      throw new Error(`JSON解析失败：${text.slice(0, 120)}`)
    }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchLatest() {
  const json = await fetchJson(LATEST_URL)
  const raw = Array.isArray(json) ? json[0] : null
  return normalizeItem(raw)
}

async function fetchYear(year) {
  const json = await fetchJson(`${HISTORY_HOST}/history/macaujc2/y/${year}`)

  if (
    Number(json?.code) !== 200 &&
    json?.result !== true &&
    !Array.isArray(json?.data)
  ) {
    throw new Error(json?.message || '历史接口状态异常')
  }

  return Array.isArray(json?.data) ? json.data : []
}

async function fetchExpect(expect) {
  try {
    const json = await fetchJson(`${HISTORY_HOST}/history/macaujc2/expect/${expect}`, 8000)
    const raw = Array.isArray(json?.data) ? json.data[0] : null
    return normalizeItem(raw)
  } catch {
    return null
  }
}

function addRawList(unique, list) {
  for (const item of list || []) {
    const row = normalizeItem(item)
    if (row?.expect) {
      unique.set(row.expect, row)
    }
  }
}

async function fetchExpectBatches(unique, targets) {
  for (let i = 0; i < targets.length && unique.size < ANALYSIS_HISTORY; i += 15) {
    const batch = targets.slice(i, i + 15)
    const rows = await Promise.all(batch.map(fetchExpect))
    for (const row of rows) {
      if (row?.expect) {
        unique.set(row.expect, row)
      }
    }
  }
}

async function fallbackByExpect(unique, latestExpect) {
  const parsed = parseExpect(latestExpect)
  if (!parsed || !parsed.year || !parsed.seq) return

  // 1. 先补齐当前年份缺失期号。
  const sameYearTargets = buildSameYearFallbackTargets(
    parsed,
    unique,
    ANALYSIS_HISTORY + 30
  )
  await fetchExpectBatches(unique, sameYearTargets)

  // 2. 年初若仍不足 160 期，跨年回退至上一年年末。
  if (unique.size >= ANALYSIS_HISTORY) return

  const prevYear = parsed.year - 1
  if (prevYear < 2000) return

  let prevMaxSeq = findMaxSeqInYear(unique.keys(), prevYear)

  if (!prevMaxSeq) {
    const probes = getPrevYearProbeCandidates(prevYear, parsed.width)
    const probeRows = await Promise.all(probes.map(fetchExpect))
    for (const row of probeRows) {
      if (row?.expect) {
        unique.set(row.expect, row)
        const p = parseExpect(row.expect)
        if (p && p.year === prevYear && p.seq > prevMaxSeq) {
          prevMaxSeq = p.seq
        }
      }
    }
  }

  if (!prevMaxSeq) return

  const remainingBudget = Math.max(0, ANALYSIS_HISTORY - unique.size) + 30
  const prevTargets = buildPrevYearFallbackTargets(
    prevYear,
    prevMaxSeq,
    parsed.width,
    unique,
    remainingBudget
  )
  await fetchExpectBatches(unique, prevTargets)
}

async function getData() {
  const unique = new Map()
  const warnings = []

  let latest = null

  // 先读最新一期，避免直接依赖 Vercel 服务器年份。
  try {
    latest = await fetchLatest()
    if (latest?.expect) {
      unique.set(latest.expect, latest)
    }
  } catch (error) {
    warnings.push(`最新开奖读取失败：${error.message}`)
  }

  const latestYear =
    Number(String(latest?.expect || '').slice(0, 4)) ||
    Number(String(latest?.openTime || '').slice(0, 4)) ||
    new Date().getFullYear()

  // 并发拉取当前开奖年份 + 上一年。
  const years = [latestYear, latestYear - 1]
  const yearResults = await Promise.allSettled(years.map(fetchYear))
  yearResults.forEach((result, idx) => {
    const year = years[idx]
    if (result.status === 'fulfilled') {
      addRawList(unique, result.value)
    } else {
      warnings.push(`${year}历史读取失败：${result.reason?.message || '未知错误'}`)
    }
  })

  // 年度历史不足时，再按期号补齐（支持跨年回退至上一年）。
  if (unique.size < ANALYSIS_HISTORY && latest?.expect) {
    try {
      await fallbackByExpect(unique, latest.expect)
    } catch (error) {
      warnings.push(`按期号补历史失败：${error.message}`)
    }
  }

  let allHistory = sortHistory(Array.from(unique.values())).slice(0, ANALYSIS_HISTORY)

  if (!allHistory.length) {
    throw new Error(
      `没有取得新澳门六合彩历史数据${warnings.length ? `；${warnings.join('；')}` : ''}`
    )
  }

  latest = allHistory[0]
  let nextMeta = resolveNextExpect(latest)

  // 若触发跨年，主动探测新年第 1 期，防止 latest 接口短暂滞后导致漏掉已开奖的新年期。
  if (nextMeta.rollover && nextMeta.nextExpect && !unique.has(nextMeta.nextExpect)) {
    const probeFirst = await fetchExpect(nextMeta.nextExpect)
    if (probeFirst?.expect) {
      unique.set(probeFirst.expect, probeFirst)
      allHistory = sortHistory(Array.from(unique.values())).slice(0, ANALYSIS_HISTORY)
      latest = allHistory[0]
      nextMeta = resolveNextExpect(latest)
    }
  }

  // 安全兜底：确保期号非空时总能返回格式正确的 nextExpect。
  const parsedLatest = parseExpect(latest.expect)
  if (!nextMeta.nextExpect && parsedLatest) {
    nextMeta = {
      ...nextMeta,
      nextExpect: formatExpect(parsedLatest.year, parsedLatest.seq + 1, parsedLatest.width),
    }
  }

  const history = allHistory.slice(0, DISPLAY_HISTORY)

  return {
    ok: true,
    play: 'new-macau',
    source: 'macaujc.com / macaumarksix.com',

    latest,
    nextExpect: nextMeta.nextExpect,
    nextExpectMeta: {
      rollover: nextMeta.rollover,
      latestDate: nextMeta.latestDate,
      nextDayYear: nextMeta.nextDayYear,
    },

    history,
    historyCount: history.length,
    maxHistory: DISPLAY_HISTORY,

    // 这160期只用于让最近100期滚动回测都有足够的“开奖前历史”。
    analysisHistory: allHistory,
    analysisHistoryCount: allHistory.length,

    warnings,
    updatedAt: new Date().toISOString(),
  }
}

export async function GET() {
  try {
    const data = await getData()

    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    })
  } catch (error) {
    console.error('新澳门六合彩API错误：', error)

    return NextResponse.json(
      {
        ok: false,
        message: error?.message || '获取开奖数据失败',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    )
  }
}
