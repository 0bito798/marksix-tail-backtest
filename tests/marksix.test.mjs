import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

import {
  RED_NUMBERS,
  BLUE_NUMBERS,
  GREEN_NUMBERS,
  HALF_WAVES,
  HALF_WAVE_PRIOR,
  getWave,
  getParity,
  getHalfWave,
  getHalfWaveIndex,
} from '../lib/marksix/constants.js'
import {
  buildRanking,
  consensus,
} from '../lib/marksix/zodiac.js'
import {
  buildTailRanking,
  tailConsensus,
} from '../lib/marksix/tail.js'
import {
  buildHeadRanking,
  headConsensus,
} from '../lib/marksix/head.js'
import {
  HALF_WAVE_FORMULAS,
  allHalfWaveResults,
  buildHalfWaveRanking,
  halfWaveConsensus,
} from '../lib/marksix/half-wave.js'
import {
  isLeapYear,
  resolveNextExpect,
  getPrevYearProbeCandidates,
  buildSameYearFallbackTargets,
  buildPrevYearFallbackTargets,
  parseExpect,
} from '../lib/marksix/expect-utils.js'
import {
  buildNumberZodiacMap,
  buildComboFilterResult,
  findBestCombo,
} from '../lib/marksix/combo.js'

const ZODIACS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']

function makeDeterministicHistory(count = 160) {
  let seed = 20261220
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  const rows = []
  for (let i = 0; i < count; i += 1) {
    const pool = Array.from({ length: 49 }, (_, k) => k + 1)
    const nums = []
    for (let j = 0; j < 7; j += 1) {
      const idx = Math.floor(nextRand() * pool.length)
      nums.push(pool.splice(idx, 1)[0])
    }
    const zodiacs = nums.map((n) => ZODIACS[(n - 1) % 12])
    const specialNumber = nums[6]
    const expectNum = 2026354 - i
    rows.push({
      expect: String(expectNum),
      openTime: `2026-12-20 21:32:00`,
      openCode: nums.join(','),
      numbers: nums,
      specialNumber,
      zodiac: zodiacs,
      specialZodiac: zodiacs[6],
      wave: nums.map(getWave),
      specialWave: getWave(specialNumber),
      specialParity: getParity(specialNumber),
      specialHalfWave: getHalfWave(specialNumber),
    })
  }
  return rows
}

test('wave colors and half-waves partition 1..49 completely with 49 as greenOdd', () => {
  assert.equal(RED_NUMBERS.length, 17)
  assert.equal(BLUE_NUMBERS.length, 16)
  assert.equal(GREEN_NUMBERS.length, 16)

  const seen = new Set([...RED_NUMBERS, ...BLUE_NUMBERS, ...GREEN_NUMBERS])
  assert.equal(seen.size, 49)
  for (let n = 1; n <= 49; n += 1) {
    assert.ok(seen.has(n), `missing number ${n}`)
  }

  assert.equal(getWave(49), 'green')
  assert.equal(getParity(49), 'odd')
  assert.equal(getHalfWave(49), 'greenOdd')
  assert.equal(getHalfWaveIndex(49), 4)

  const counts = Object.fromEntries(HALF_WAVES.map((w) => [w.key, 0]))
  for (let n = 1; n <= 49; n += 1) {
    counts[getHalfWave(n)] += 1
  }
  assert.deepEqual(counts, {
    redOdd: 8,
    redEven: 9,
    blueOdd: 8,
    blueEven: 8,
    greenOdd: 9,
    greenEven: 7,
  })
  const priorSum = Object.values(HALF_WAVE_PRIOR).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(priorSum - 1) < 1e-12)
})

test('half-wave formulas pick 5, exclude 1, and stay strictly causal', () => {
  const history = makeDeterministicHistory(120)
  const ranking = buildHalfWaveRanking(history)
  assert.equal(ranking.length, HALF_WAVE_FORMULAS.length)

  for (const s of ranking) {
    assert.equal(s.picks.length, 5)
    assert.ok(s.exclude && !s.picks.includes(s.exclude))
    assert.ok(s.r20.testedCount === 20)
  }

  const con = halfWaveConsensus(ranking)
  assert.equal(con.picks.length, 5)
  assert.ok(!con.picks.includes(con.exclude))

  // 修改第 0 期结果不应影响只使用 slice(1) 的预测结果
  const tampered = history.map((item, idx) =>
    idx === 0 ? { ...item, specialNumber: 49, specialWave: 'green', specialHalfWave: 'greenOdd' } : item
  )
  const origPast = allHalfWaveResults(history.slice(1))
  const tamperedPast = allHalfWaveResults(tampered.slice(1))
  assert.deepEqual(origPast, tamperedPast)
})

test('expect rollover handles normal, non-leap, leap year, holiday gap, and cross-year fallback', () => {
  assert.equal(isLeapYear(2024), true)
  assert.equal(isLeapYear(2026), false)
  assert.equal(isLeapYear(2000), true)
  assert.equal(isLeapYear(1900), false)

  // 年中常规递增
  const mid = resolveNextExpect(
    { expect: '2026166', openTime: '2026-06-15 21:32:30' },
    new Date('2026-06-15T14:00:00Z')
  )
  assert.equal(mid.nextExpect, '2026167')
  assert.equal(mid.rollover, false)

  // 平年 12-31 跨年 -> 2027001
  const nonLeap = resolveNextExpect(
    { expect: '2026365', openTime: '2026-12-31 21:32:30' },
    new Date('2026-12-31T14:00:00Z')
  )
  assert.equal(nonLeap.nextExpect, '2027001')
  assert.equal(nonLeap.rollover, true)

  // 闰年 12-31 跨年 -> 2025001
  const leap = resolveNextExpect(
    { expect: '2024366', openTime: '2024-12-31 21:32:30' },
    new Date('2024-12-31T14:00:00Z')
  )
  assert.equal(leap.nextExpect, '2025001')
  assert.equal(leap.rollover, true)

  // 年末休市（最后一期停在 12-30），北京时间已进入新年 1-1
  const holiday = resolveNextExpect(
    { expect: '2026364', openTime: '2026-12-30 21:32:30' },
    new Date('2026-12-31T16:30:00Z') // 北京时间 2027-01-01 00:30:00
  )
  assert.equal(holiday.nextExpect, '2027001')
  assert.equal(holiday.rollover, true)

  // UTC+8 时区验证：2026-12-31T15:00:00Z 在北京时间已是 23:00，尚未跨年
  const beforeMidnight = resolveNextExpect(
    { expect: '2026365', openTime: '2026-12-30 21:32:30' },
    new Date('2026-12-31T15:00:00Z')
  )
  assert.equal(beforeMidnight.rollover, false)
  assert.equal(beforeMidnight.nextExpect, '2026366')

  // 跨年补历史候选探测
  assert.deepEqual(getPrevYearProbeCandidates(2024, 3), ['2024366', '2024365', '2024364', '2024363'])
  assert.deepEqual(getPrevYearProbeCandidates(2026, 3), ['2026365', '2026364', '2026363', '2026362'])

  const parsed = parseExpect('2027003')
  const existing = new Set(['2027003'])
  const sameYear = buildSameYearFallbackTargets(parsed, existing, 190)
  assert.deepEqual(sameYear, ['2027002', '2027001'])

  const prevYear = buildPrevYearFallbackTargets(2026, 365, 3, existing, 5)
  assert.deepEqual(prevYear, ['2026365', '2026364', '2026363', '2026362', '2026361'])
})

test('4D combo filter and optimized findBestCombo handle half-wave accurately', () => {
  const history = makeDeterministicHistory(120)
  const zRank = buildRanking(history)
  const tRank = buildTailRanking(history)
  const hRank = buildHeadRanking(history)
  const hwRank = buildHalfWaveRanking(history)
  const nzMap = buildNumberZodiacMap(history)

  const rows3d = buildComboFilterResult(zRank[0], tRank[0], hRank[0], nzMap, null)
  const rows4d = buildComboFilterResult(zRank[0], tRank[0], hRank[0], nzMap, hwRank[0])
  assert.ok(rows4d.length <= rows3d.length)
  for (const r of rows4d) {
    assert.ok(hwRank[0].picks.includes(r.halfWave))
  }

  // 构造 30 期冻结记录验证 3D / 4D 自动寻优
  const frozenRecords = history.slice(0, 30).map((d) => ({
    expect: d.expect,
    source: 'backfill',
    actual: { specialNumber: d.specialNumber, zodiac: d.specialZodiac, halfWave: d.specialHalfWave },
    zodiac: zRank.map((s) => ({ id: s.id, hit: s.picks.includes(d.specialZodiac) })),
    tail: tRank.map((s) => ({ id: s.id, hit: s.picks.includes(d.specialNumber % 10) })),
    head: hRank.map((s) => ({ id: s.id, hit: s.picks.includes(Math.floor(d.specialNumber / 10)) })),
    halfWave: hwRank.map((s) => ({ id: s.id, hit: s.picks.includes(d.specialHalfWave) })),
  }))

  const best3 = findBestCombo(frozenRecords, zRank, tRank, hRank, hwRank, false)
  const best4 = findBestCombo(frozenRecords, zRank, tRank, hRank, hwRank, true)
  assert.ok(best3 && best3.halfWaveRank === null)
  assert.ok(best4 && best4.halfWaveRank >= 1 && best4.halfWaveRank <= 10)
  assert.equal(best4.s20.testedCount, 20)
})

test('strict bit-for-bit equivalence with original HEAD app/page.jsx logic (if scratch baseline exists)', async (t) => {
  const baselinePath = process.env.BASELINE_PATH
  if (!baselinePath) {
    t.skip('Set BASELINE_PATH to run baseline comparison')
    return
  }

  const base = await import(pathToFileURL(path.resolve(baselinePath)).href)
  const history = makeDeterministicHistory(160)

  const t0 = performance.now()
  const baseZ = base.buildRanking(history)
  const baseT = base.buildTailRanking(history)
  const baseH = base.buildHeadRanking(history)
  const baseMs = performance.now() - t0

  const t1 = performance.now()
  const newZ = buildRanking(history)
  const newT = buildTailRanking(history)
  const newH = buildHeadRanking(history)
  const newMs = performance.now() - t1

  console.log(`Benchmark (160 draws): baseline=${baseMs.toFixed(1)}ms vs optimized=${newMs.toFixed(1)}ms (${(baseMs / Math.max(0.01, newMs)).toFixed(1)}x faster)`)

  assert.deepEqual(newZ, baseZ)
  assert.deepEqual(newT, baseT)
  assert.deepEqual(newH, baseH)
  assert.deepEqual(consensus(newZ), base.consensus(baseZ))
  assert.deepEqual(tailConsensus(newT), base.tailConsensus(baseT))
  assert.deepEqual(headConsensus(newH), base.headConsensus(baseH))

  // 边界长度验证
  for (const len of [19, 20, 50, 100]) {
    const slice = history.slice(0, len)
    assert.deepEqual(buildRanking(slice), base.buildRanking(slice))
    assert.deepEqual(buildTailRanking(slice), base.buildTailRanking(slice))
    assert.deepEqual(buildHeadRanking(slice), base.buildHeadRanking(slice))
  }

  // findBestCombo 3D 等价验证
  const frozenRecords = history.slice(0, 60).map((d) => ({
    expect: d.expect,
    source: 'backfill',
    actual: { specialNumber: d.specialNumber, zodiac: d.specialZodiac },
    zodiac: baseZ.map((s) => ({ id: s.id, hit: s.picks.includes(d.specialZodiac) })),
    tail: baseT.map((s) => ({ id: s.id, hit: s.picks.includes(d.specialNumber % 10) })),
    head: baseH.map((s) => ({ id: s.id, hit: s.picks.includes(Math.floor(d.specialNumber / 10)) })),
  }))
  const baseBest = base.findBestCombo(frozenRecords, baseZ, baseT, baseH)
  const newBest = findBestCombo(frozenRecords, newZ, newT, newH, null, false)
  assert.equal(newBest.zodiacRank, baseBest.zodiacRank)
  assert.equal(newBest.tailRank, baseBest.tailRank)
  assert.equal(newBest.headRank, baseBest.headRank)
  assert.equal(newBest.score, baseBest.score)
  assert.deepEqual(newBest.s20, baseBest.s20)
  assert.deepEqual(newBest.s30, baseBest.s30)
  assert.deepEqual(newBest.s50, baseBest.s50)
  assert.deepEqual(newBest.s100, baseBest.s100)
})
