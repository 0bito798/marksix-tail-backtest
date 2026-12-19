import { getHead, getTail, getHalfWave, getHalfWaveLabel } from './constants.js'
import { maxMiss, currentMiss } from './stats.js'
import { FORMULAS, allPicks } from './zodiac.js'
import { HEAD_FORMULAS, allHeadResults } from './head.js'
import { TAIL_FORMULAS, allTailResults } from './tail.js'
import { HALF_WAVE_FORMULAS, allHalfWaveResults } from './half-wave.js'

// 保留原有 v5 键前缀，升级后既有生肖/头/尾冻结档案零丢失。
export const FREEZE_VERSION = 'macau-predict-freeze-v5'
// 半波使用独立冻结键，与 v5 按期号合并展示，互不覆盖。
export const HALFWAVE_FREEZE_VERSION = 'macau-predict-halfwave-v1'

export function getFreezeKey(expect) {
  return `macaujc-predict-${FREEZE_VERSION}-${expect}`
}

export function getHalfWaveFreezeKey(expect) {
  return `macaujc-predict-${HALFWAVE_FREEZE_VERSION}-${expect}`
}

function readJsonByKey(key, expectedVersion, expect) {
  if (typeof window === 'undefined' || !expect) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (data?.version !== expectedVersion || String(data?.expect) !== String(expect)) {
      return null
    }
    return data
  } catch {
    return null
  }
}

export function readFreeze(expect) {
  return readJsonByKey(getFreezeKey(expect), FREEZE_VERSION, expect)
}

export function readHalfWaveFreeze(expect) {
  return readJsonByKey(getHalfWaveFreezeKey(expect), HALFWAVE_FREEZE_VERSION, expect)
}

export function saveFreeze(record) {
  if (typeof window === 'undefined' || !record?.expect) return record
  // 已经有记录时永远不重写预测。
  const old = readFreeze(record.expect)
  if (old) return old
  try {
    window.localStorage.setItem(getFreezeKey(record.expect), JSON.stringify(record))
  } catch {}
  return record
}

export function saveHalfWaveFreeze(record) {
  if (typeof window === 'undefined' || !record?.expect) return record
  const old = readHalfWaveFreeze(record.expect)
  if (old) return old
  try {
    window.localStorage.setItem(getHalfWaveFreezeKey(record.expect), JSON.stringify(record))
  } catch {}
  return record
}

export function createFreezeRecord(expect, pastHistory, source = 'live', cached = null) {
  const zodiacPicks = cached?.zodiacPicks || allPicks(pastHistory)
  const headResults = cached?.headResults || allHeadResults(pastHistory)
  const tailResults = cached?.tailResults || allTailResults(pastHistory)

  return {
    version: FREEZE_VERSION,
    expect: String(expect || ''),
    createdAt: Date.now(),
    source,
    settled: false,

    zodiac: FORMULAS.map((formula, index) => ({
      id: formula.id,
      name: formula.name,
      picks: [...(zodiacPicks[index] || [])],
      hit: null,
    })),

    head: HEAD_FORMULAS.map((formula, index) => ({
      id: formula.id,
      name: formula.name,
      picks: [...(headResults[index]?.picks || [])],
      exclude: headResults[index]?.exclude,
      hit: null,
    })),

    tail: TAIL_FORMULAS.map((formula, index) => ({
      id: formula.id,
      name: formula.name,
      picks: [...(tailResults[index]?.picks || [])],
      exclude: [...(tailResults[index]?.exclude || [])],
      hit: null,
    })),
  }
}

export function createHalfWaveFreezeRecord(expect, pastHistory, source = 'live', cachedResults = null) {
  const halfWaveResults = cachedResults || allHalfWaveResults(pastHistory)

  return {
    version: HALFWAVE_FREEZE_VERSION,
    expect: String(expect || ''),
    createdAt: Date.now(),
    source,
    settled: false,

    halfWave: HALF_WAVE_FORMULAS.map((formula, index) => ({
      id: formula.id,
      name: formula.name,
      picks: [...(halfWaveResults[index]?.picks || [])],
      exclude: halfWaveResults[index]?.exclude || '',
      hit: null,
    })),
  }
}

export function settleFreeze(record, draw) {
  if (!record || record.settled) return record

  const actualZodiac = draw?.specialZodiac || ''
  const actualHead = getHead(draw?.specialNumber)
  const actualTail = getTail(draw?.specialNumber)

  const settled = {
    ...record,
    settled: true,
    settledAt: Date.now(),

    actual: {
      specialNumber: draw?.specialNumber,
      zodiac: actualZodiac,
      head: actualHead,
      tail: actualTail,
    },

    zodiac: (record.zodiac || []).map((row) => ({
      ...row,
      hit: Boolean(actualZodiac) && row.picks.includes(actualZodiac),
    })),

    head: (record.head || []).map((row) => ({
      ...row,
      hit: actualHead >= 0 && row.picks.includes(actualHead),
    })),

    tail: (record.tail || []).map((row) => ({
      ...row,
      hit: actualTail >= 0 && row.picks.includes(actualTail),
    })),
  }

  try {
    window.localStorage.setItem(getFreezeKey(record.expect), JSON.stringify(settled))
  } catch {}

  return settled
}

export function settleHalfWaveFreeze(record, draw) {
  if (!record || record.settled) return record

  const actualHalfWave =
    draw?.specialHalfWave || getHalfWave(draw?.specialNumber, draw?.specialWave)

  const settled = {
    ...record,
    settled: true,
    settledAt: Date.now(),
    actualHalfWave,
    actualHalfWaveLabel: getHalfWaveLabel(actualHalfWave),
    halfWave: (record.halfWave || []).map((row) => ({
      ...row,
      hit: Boolean(actualHalfWave) && row.picks.includes(actualHalfWave),
    })),
  }

  try {
    window.localStorage.setItem(getHalfWaveFreezeKey(record.expect), JSON.stringify(settled))
  } catch {}

  return settled
}

export function syncFreezeRecords(analysisHistory, nextExpect, cached = null) {
  if (typeof window === 'undefined' || !analysisHistory?.length) return []

  // 真正的开奖前冻结：当前页面第一次看到下一期时立刻保存（复用当前已算好的推荐结果）。
  if (nextExpect && !readFreeze(nextExpect)) {
    saveFreeze(
      createFreezeRecord(nextExpect, analysisHistory, 'live', {
        zodiacPicks: cached?.currentZodiac,
        headResults: cached?.currentHead,
        tailResults: cached?.currentTail,
      })
    )
  }

  if (nextExpect && !readHalfWaveFreeze(nextExpect)) {
    saveHalfWaveFreeze(
      createHalfWaveFreezeRecord(nextExpect, analysisHistory, 'live', cached?.currentHalfWave)
    )
  }

  const records = []

  // 最近100期开奖。没有旧冻结的期，只在本版本第一次运行时严格使用“该期之前的数据”补建一次，随后永久锁定。
  analysisHistory.slice(0, 100).forEach((draw, index) => {
    let record = readFreeze(draw.expect)
    let hwRecord = readHalfWaveFreeze(draw.expect)
    const past = (!record || !hwRecord) ? analysisHistory.slice(index + 1) : null

    if (!record && past && past.length >= 20) {
      record = saveFreeze(
        createFreezeRecord(draw.expect, past, 'backfill', {
          zodiacPicks: cached?.zodiacByExpect?.get(draw.expect),
          headResults: cached?.headByExpect?.get(draw.expect),
          tailResults: cached?.tailByExpect?.get(draw.expect),
        })
      )
    }

    if (!hwRecord && past && past.length >= 20) {
      hwRecord = saveHalfWaveFreeze(
        createHalfWaveFreezeRecord(
          draw.expect,
          past,
          'backfill',
          cached?.halfWaveByExpect?.get(draw.expect)
        )
      )
    }

    if (record) {
      record = settleFreeze(record, draw)
    }

    if (hwRecord) {
      hwRecord = settleHalfWaveFreeze(hwRecord, draw)
    }

    if (record?.settled) {
      const actualHalfWave =
        hwRecord?.actualHalfWave ||
        draw?.specialHalfWave ||
        getHalfWave(draw?.specialNumber, draw?.specialWave)
      records.push({
        ...record,
        actual: {
          ...record.actual,
          halfWave: actualHalfWave,
          halfWaveLabel: getHalfWaveLabel(actualHalfWave),
        },
        halfWave: hwRecord?.settled ? hwRecord.halfWave : [],
        halfWaveSource: hwRecord?.source || null,
      })
    }
  })

  return records
}

export function getFrozenStats(records, type, strategyId, size) {
  const rows = records
    .slice(0, size)
    .map((record) => record?.[type]?.find((item) => item.id === strategyId))
    .filter((item) => typeof item?.hit === 'boolean')

  const results = rows.map((item) => item.hit)
  const hitCount = rows.filter((item) => item.hit).length

  return {
    testedCount: rows.length,
    hitCount,
    hitRate: rows.length ? (hitCount / rows.length) * 100 : 0,
    maxMiss: maxMiss(results),
    currentMiss: currentMiss(results),
  }
}
