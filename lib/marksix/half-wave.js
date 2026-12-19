import {
  HALF_WAVES,
  HALF_WAVE_KEYS,
  HALF_WAVE_PRIOR_ARRAY,
  getHalfWaveIndex,
} from './constants.js'
import { summarizeRows } from './stats.js'

const N = HALF_WAVES.length // 6 个半波
const GREEN_EVEN_INDEX = 5  // 绿双仅 7 个号码（7/49），理论概率最低

// 与头数/尾数完全同架构：先估计下一期 6 个半波各自概率，再排除概率最低的 1 个半波，保留 5 个半波。
// 按官网 macaujc.com 规则，49 号归入「绿单」（共 9 个号码，9/49）。
export const HALF_WAVE_FORMULAS = [
  { id: 'hw1', name: '方案1', model: 'bayes', label: '贝叶斯稳健', desc: '20/50/100期 + 理论先验收缩，降低小样本波动' },
  { id: 'hw2', name: '方案2', model: 'ewma', label: '近期指数', desc: '越近的开奖权重更高，同时保留理论基础概率' },
  { id: 'hw3', name: '方案3', model: 'multi', label: '多周期共识', desc: '10/20/30/50/100期同时评分，寻找跨周期最低半波' },
  { id: 'hw4', name: '方案4', model: 'momentum', label: '冷势动量', desc: '比较近10期与近30/50期，排除近期持续走弱半波' },
  { id: 'hw5', name: '方案5', model: 'transition1', label: '一阶转移', desc: '根据上一期半波，统计历史下一期最少出现的半波' },
  { id: 'hw6', name: '方案6', model: 'transition2', label: '二阶转移', desc: '结合最近2期半波状态；样本不足自动回退一阶/贝叶斯' },
  { id: 'hw7', name: '方案7', model: 'gap', label: '遗漏校准', desc: '频率 + 轻度均值回归，不对超长遗漏盲目追回补' },
  { id: 'hw8', name: '方案8', model: 'stability', label: '低波动稳定', desc: '寻找多个窗口都偏低的半波，降低单一窗口偶然性' },
  { id: 'hw9', name: '方案9', model: 'validation', label: '滚动验证', desc: '从基础模型中选择近40期滚动回测更稳的排除半波' },
  { id: 'hw10', name: '方案10', model: 'ensemble', label: '多模型共识', desc: '综合前9套模型投票与置信权重，给最终5半波' },
]

function normalizeProb(scores) {
  const safe = scores.map((v) => Math.max(0.0001, Number(v || 0)))
  const total = safe.reduce((a, b) => a + b, 0) || 1
  return safe.map((v) => v / total)
}

function halfWaveCounts(history, size) {
  const src = history.slice(0, size)
  const counts = Array(N).fill(0)
  for (const d of src) {
    const idx = getHalfWaveIndex(d)
    if (idx >= 0) counts[idx]++
  }
  return { src, counts }
}

function empiricalProb(history, size, priorStrength = 14) {
  const { src, counts } = halfWaveCounts(history, size)
  const n = src.length
  return counts.map((c, idx) =>
    (c + priorStrength * HALF_WAVE_PRIOR_ARRAY[idx]) / Math.max(1, n + priorStrength)
  )
}

function weightedRecentProb(history, decay = 0.93, priorStrength = 10) {
  const score = Array(N).fill(0)
  history.slice(0, 60).forEach((d, i) => {
    const idx = getHalfWaveIndex(d)
    if (idx < 0) return
    score[idx] += Math.pow(decay, i)
  })
  return normalizeProb(score.map((v, idx) => v + priorStrength * HALF_WAVE_PRIOR_ARRAY[idx]))
}

function multiWindowProb(history) {
  const windows = [
    [10, .18],
    [20, .24],
    [30, .22],
    [50, .20],
    [100, .16],
  ]
  const total = Array(N).fill(0)
  windows.forEach(([size, w]) => {
    const p = empiricalProb(history, size, 12)
    p.forEach((v, idx) => { total[idx] += v * w })
  })
  return normalizeProb(total)
}

function momentumProb(history) {
  const p10 = empiricalProb(history, 10, 8)
  const p30 = empiricalProb(history, 30, 14)
  const p50 = empiricalProb(history, 50, 18)
  return normalizeProb(p10.map((_, idx) => {
    const momentum = p10[idx] - p30[idx]
    return p30[idx] * .45 + p50[idx] * .30 + p10[idx] * .25 + momentum * .18
  }))
}

function transitionProb(history, order = 1) {
  if (history.length < 25) return empiricalProb(history, 50, 18)

  const seq = history.map((d) => getHalfWaveIndex(d)).filter((idx) => idx >= 0)
  if (seq.length < 20) return empiricalProb(history, 50, 18)

  const chronological = [...seq].reverse()
  const currentState = seq.slice(0, order).reverse()
  const counts = Array(N).fill(0)
  let matches = 0

  for (let i = order; i < chronological.length; i++) {
    const prev = chronological.slice(i - order, i)
    let same = true
    for (let j = 0; j < order; j++) {
      if (prev[j] !== currentState[j]) { same = false; break }
    }
    if (!same) continue
    counts[chronological[i]]++
    matches++
  }

  if (matches < (order === 2 ? 4 : 7)) {
    return order === 2 ? transitionProb(history, 1) : empiricalProb(history, 50, 18)
  }

  const priorStrength = order === 2 ? 12 : 9
  return normalizeProb(counts.map((c, idx) => c + priorStrength * HALF_WAVE_PRIOR_ARRAY[idx]))
}

function gapAdjustedProb(history) {
  const base = multiWindowProb(history)
  const omit = Array(N).fill(history.length)

  history.forEach((d, i) => {
    const idx = getHalfWaveIndex(d)
    if (idx >= 0 && omit[idx] === history.length) omit[idx] = i
  })

  return normalizeProb(base.map((p, idx) => {
    const gap = Math.min(18, omit[idx])
    const meanReversion = (HALF_WAVE_PRIOR_ARRAY[idx] - p) * Math.min(.18, gap * .01)
    return p + meanReversion
  }))
}

function stabilityProb(history) {
  const ps = [20, 30, 50, 100].map((w) => empiricalProb(history, w, 14))
  return normalizeProb(Array.from({ length: N }, (_, idx) => {
    const vals = ps.map((p) => p[idx])
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length
    const variance = vals.reduce((s, v) => s + (v - avg) ** 2, 0) / vals.length
    const shrink = Math.min(.46, Math.sqrt(variance) * 6)
    return avg * (1 - shrink) + HALF_WAVE_PRIOR_ARRAY[idx] * shrink
  }))
}

function picksFromProb(prob) {
  let excludeIdx = 0
  for (let i = 1; i < N; i++) {
    if (prob[i] < prob[excludeIdx]) excludeIdx = i
  }
  const secondLowest = Math.min(...prob.filter((_, i) => i !== excludeIdx))
  return {
    exclude: HALF_WAVE_KEYS[excludeIdx],
    picks: HALF_WAVE_KEYS.filter((_, i) => i !== excludeIdx),
    prob,
    confidence: Math.max(0, Math.min(1, (secondLowest - prob[excludeIdx]) * 6)),
  }
}

function baseHalfWaveResult(history, model) {
  if (model === 'bayes') {
    const p20 = empiricalProb(history, 20, 14)
    const p50 = empiricalProb(history, 50, 18)
    const p100 = empiricalProb(history, 100, 24)
    return picksFromProb(normalizeProb(
      p20.map((_, idx) => p20[idx] * .40 + p50[idx] * .35 + p100[idx] * .25)
    ))
  }
  if (model === 'ewma') return picksFromProb(weightedRecentProb(history, .93, 10))
  if (model === 'multi') return picksFromProb(multiWindowProb(history))
  if (model === 'momentum') return picksFromProb(momentumProb(history))
  if (model === 'transition1') return picksFromProb(transitionProb(history, 1))
  if (model === 'transition2') return picksFromProb(transitionProb(history, 2))
  if (model === 'gap') return picksFromProb(gapAdjustedProb(history))
  if (model === 'stability') return picksFromProb(stabilityProb(history))
  return picksFromProb(empiricalProb(history, 50, 18))
}

const VALIDATION_MODELS = ['bayes', 'ewma', 'multi', 'momentum', 'transition1', 'gap', 'stability']

function createHalfWaveMemo(history) {
  const pastCache = new Map()
  const baseCache = new Map()

  const getPast = (offset) => {
    let slice = pastCache.get(offset)
    if (!slice) {
      slice = offset === 0 ? history : history.slice(offset)
      pastCache.set(offset, slice)
    }
    return slice
  }

  const getBase = (offset, model) => {
    const key = `${offset}:${model}`
    let res = baseCache.get(key)
    if (!res) {
      res = baseHalfWaveResult(getPast(offset), model)
      baseCache.set(key, res)
    }
    return res
  }

  const getQuickRate = (offset, model, size = 40) => {
    let hit = 0
    let tested = 0
    const end = Math.min(offset + size, history.length)
    for (let k = offset; k < end; k++) {
      if (history.length - (k + 1) < 20) continue
      const result = getBase(k + 1, model)
      const actualIdx = getHalfWaveIndex(history[k])
      if (actualIdx < 0) continue
      const actualKey = HALF_WAVE_KEYS[actualIdx]
      tested++
      if (result.picks.includes(actualKey)) hit++
    }
    return tested ? hit / tested : 0
  }

  const getAllAtOffset = (offset) => {
    const results = []
    for (const f of HALF_WAVE_FORMULAS) {
      if (f.model === 'validation') {
        const ranked = VALIDATION_MODELS
          .map((model) => ({ model, rate: getQuickRate(offset, model, 40) }))
          .sort((a, b) => b.rate - a.rate)
        results.push(getBase(offset, ranked[0]?.model || 'bayes'))
        continue
      }

      if (f.model === 'ensemble') {
        const vote = Array(N).fill(0)
        results.forEach((r) => {
          const exIdx = HALF_WAVE_KEYS.indexOf(r.exclude)
          if (exIdx >= 0) vote[exIdx] += 1 + (r.confidence || 0)
        })

        // 绿双仅 7 个号码（7/49），理论概率最低；票数接近时优先排除绿双。
        vote[GREEN_EVEN_INDEX] += .12

        let excludeIdx = 0
        for (let i = 1; i < N; i++) {
          if (vote[i] > vote[excludeIdx]) excludeIdx = i
        }

        const sortedVotes = [...vote].sort((a, b) => b - a)
        const pseudoProb = normalizeProb(
          vote.map((v, i) => 1 / Math.max(.15, v + .3) + HALF_WAVE_PRIOR_ARRAY[i] * .15)
        )

        results.push({
          exclude: HALF_WAVE_KEYS[excludeIdx],
          picks: HALF_WAVE_KEYS.filter((_, i) => i !== excludeIdx),
          prob: pseudoProb,
          confidence: Math.min(1, Math.max(0, (sortedVotes[0] - sortedVotes[1]) * .25)),
        })
        continue
      }

      results.push(getBase(offset, f.model))
    }
    return results
  }

  return { getAllAtOffset }
}

export function allHalfWaveResults(history) {
  return createHalfWaveMemo(history).getAllAtOffset(0)
}

export function buildHalfWaveRankingWithCache(history) {
  const memo = createHalfWaveMemo(history)
  const current = memo.getAllAtOffset(0)
  const limit = Math.min(100, history.length)
  const stepResults = []
  const byExpect = new Map()

  for (let i = 0; i < limit; i++) {
    if (history.length - (i + 1) < 20) continue
    const actualIdx = getHalfWaveIndex(history[i])
    const results = memo.getAllAtOffset(i + 1)
    byExpect.set(history[i].expect, results)
    if (actualIdx < 0) continue
    stepResults.push({
      expect: history[i].expect,
      actual: HALF_WAVE_KEYS[actualIdx],
      results,
    })
  }

  const ranking = HALF_WAVE_FORMULAS.map((f, i) => {
    const fullRows = stepResults.map((step) => {
      const result = step.results[i]
      return {
        expect: step.expect,
        actual: step.actual,
        exclude: result.exclude,
        picks: result.picks,
        hit: result.picks.includes(step.actual),
      }
    })
    const r20 = summarizeRows(fullRows, 20)
    const r30 = summarizeRows(fullRows, 30)
    const r50 = summarizeRows(fullRows, 50)
    const r100 = summarizeRows(fullRows, 100)

    const score =
      r20.hitRate * .38 +
      r30.hitRate * .27 +
      r50.hitRate * .20 +
      r100.hitRate * .15 -
      r20.maxMiss * 1.25

    return {
      ...f,
      ...current[i],
      r20, r30, r50, r100,
      score: Number(score.toFixed(2)),
    }
  }).sort((a, b) =>
    b.score - a.score ||
    b.r20.hitRate - a.r20.hitRate ||
    b.r50.hitRate - a.r50.hitRate ||
    a.r20.maxMiss - b.r20.maxMiss
  )

  return { ranking, current, byExpect }
}

export function buildHalfWaveRanking(history) {
  return buildHalfWaveRankingWithCache(history).ranking
}

export function halfWaveConsensus(ranking) {
  const excludeVotes = Array(N).fill(0)

  ranking.forEach((s, i) => {
    const rankWeight = 10 - i
    const exIdx = HALF_WAVE_KEYS.indexOf(s.exclude)
    if (exIdx >= 0) {
      excludeVotes[exIdx] += rankWeight * (1 + (s.confidence || 0) * .35)
    }
  })

  // 绿双仅 7 个号码（7/49），平票时略优先排除绿双。
  excludeVotes[GREEN_EVEN_INDEX] += .35

  let excludeIdx = 0
  for (let i = 1; i < N; i++) {
    if (excludeVotes[i] > excludeVotes[excludeIdx]) excludeIdx = i
  }

  return {
    exclude: HALF_WAVE_KEYS[excludeIdx],
    picks: HALF_WAVE_KEYS.filter((_, i) => i !== excludeIdx),
    votes: excludeVotes,
  }
}
