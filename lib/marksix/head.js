import { getHead } from './constants.js'
import { summarizeRows } from './stats.js'

export const HEAD_PRIOR = {
  // 01-09 共9个号码；10-19、20-29、30-39、40-49 各10个号码
  0: 9 / 49,
  1: 10 / 49,
  2: 10 / 49,
  3: 10 / 49,
  4: 10 / 49,
}

// 头数最合理的目标不是“选四个热头”，而是：
// 先估计下一期 0~4 头各自概率，再排除估计概率最低的1个头。
// 这样每套方案始终覆盖4个头，同时能正确考虑 0头只有9个号码这一结构差异。
export const HEAD_FORMULAS = [
  { id: 'h1', name: '方案1', model: 'bayes', label: '贝叶斯稳健', desc: '20/50/100期 + 理论先验收缩，防止小样本过拟合' },
  { id: 'h2', name: '方案2', model: 'ewma', label: '近期指数', desc: '越近的开奖权重越高，同时保留理论基础概率' },
  { id: 'h3', name: '方案3', model: 'multi', label: '多周期共识', desc: '10/20/30/50/100期同时评分，寻找跨周期最低头' },
  { id: 'h4', name: '方案4', model: 'momentum', label: '冷势动量', desc: '比较近10期与近30/50期，排除近期持续走弱头' },
  { id: 'h5', name: '方案5', model: 'transition1', label: '一阶转移', desc: '根据上一期开奖头，统计历史上下一期最少出现的头' },
  { id: 'h6', name: '方案6', model: 'transition2', label: '二阶转移', desc: '结合最近2期头数状态；样本不足时自动回退稳健模型' },
  { id: 'h7', name: '方案7', model: 'gap', label: '遗漏校准', desc: '频率 + 当前遗漏，但对超长遗漏做收缩，不追“必回补”' },
  { id: 'h8', name: '方案8', model: 'stability', label: '低波动稳定', desc: '寻找多个窗口都偏低的头，降低单一窗口偶然性' },
  { id: 'h9', name: '方案9', model: 'validation', label: '滚动验证', desc: '从基础模型中选最近历史滚动回测表现更稳的排除头' },
  { id: 'h10', name: '方案10', model: 'ensemble', label: '多模型共识', desc: '综合前9套模型投票与置信权重，给最终4头' },
]

function normalizeHeadProb(scores) {
  const safe = scores.map((v) => Math.max(0.0001, Number(v || 0)))
  const total = safe.reduce((a, b) => a + b, 0) || 1
  return safe.map((v) => v / total)
}

function headCounts(history, size) {
  const src = history.slice(0, size)
  const counts = [0, 0, 0, 0, 0]
  for (const d of src) {
    const h = getHead(d.specialNumber)
    if (h >= 0) counts[h]++
  }
  return { src, counts }
}

function empiricalProb(history, size, priorStrength = 12) {
  const { src, counts } = headCounts(history, size)
  const n = src.length
  return counts.map((c, h) =>
    (c + priorStrength * HEAD_PRIOR[h]) / Math.max(1, n + priorStrength)
  )
}

function weightedRecentProb(history, decay = 0.92, priorStrength = 8) {
  const score = [0, 0, 0, 0, 0]
  history.slice(0, 60).forEach((d, i) => {
    const h = getHead(d.specialNumber)
    if (h < 0) return
    const w = Math.pow(decay, i)
    score[h] += w
  })
  return normalizeHeadProb(score.map((v, h) => v + priorStrength * HEAD_PRIOR[h]))
}

function multiWindowProb(history) {
  const windows = [
    [10, .18],
    [20, .24],
    [30, .22],
    [50, .20],
    [100, .16],
  ]
  const total = [0, 0, 0, 0, 0]
  windows.forEach(([size, w]) => {
    const p = empiricalProb(history, size, 10)
    p.forEach((v, h) => { total[h] += v * w })
  })
  return normalizeHeadProb(total)
}

function momentumProb(history) {
  const p10 = empiricalProb(history, 10, 8)
  const p30 = empiricalProb(history, 30, 12)
  const p50 = empiricalProb(history, 50, 16)
  return normalizeHeadProb(p10.map((_, h) => {
    const momentum = p10[h] - p30[h]
    return p30[h] * .45 + p50[h] * .30 + p10[h] * .25 + momentum * .18
  }))
}

function transitionProb(history, order = 1) {
  if (history.length < 25) return empiricalProb(history, 50, 16)

  const heads = history.map((d) => getHead(d.specialNumber)).filter((h) => h >= 0)
  if (heads.length < 20) return empiricalProb(history, 50, 16)

  // history 是最新在前。为了按时间正序统计转移，先反转。
  const chronological = [...heads].reverse()
  const currentState = heads.slice(0, order).reverse()
  const counts = [0, 0, 0, 0, 0]
  let matches = 0

  for (let i = order; i < chronological.length; i++) {
    const prev = chronological.slice(i - order, i)
    let same = true
    for (let j = 0; j < order; j++) {
      if (prev[j] !== currentState[j]) { same = false; break }
    }
    if (!same) continue

    const next = chronological[i]
    if (next >= 0) {
      counts[next]++
      matches++
    }
  }

  // 二阶样本很容易过少：自动回退一阶/贝叶斯。
  if (matches < (order === 2 ? 5 : 8)) {
    return order === 2 ? transitionProb(history, 1) : empiricalProb(history, 50, 16)
  }

  const priorStrength = order === 2 ? 10 : 8
  return normalizeHeadProb(counts.map((c, h) => c + priorStrength * HEAD_PRIOR[h]))
}

function gapAdjustedProb(history) {
  const base = multiWindowProb(history)
  const omit = [history.length, history.length, history.length, history.length, history.length]

  history.forEach((d, i) => {
    const h = getHead(d.specialNumber)
    if (h >= 0 && omit[h] === history.length) omit[h] = i
  })

  // 不使用“越久没出越该出”的赌徒谬误。
  // 只对极端遗漏做非常轻微回归均值调整，主要信号仍来自频率。
  return normalizeHeadProb(base.map((p, h) => {
    const gap = Math.min(15, omit[h])
    const meanReversion = (HEAD_PRIOR[h] - p) * Math.min(.18, gap * .012)
    return p + meanReversion
  }))
}

function stabilityProb(history) {
  const windows = [20, 30, 50, 100]
  const ps = windows.map((w) => empiricalProb(history, w, 12))
  return normalizeHeadProb([0, 1, 2, 3, 4].map((h) => {
    const vals = ps.map((p) => p[h])
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length
    const variance = vals.reduce((s, v) => s + (v - avg) ** 2, 0) / vals.length
    // 对波动大的估计向理论概率收缩
    const shrink = Math.min(.45, Math.sqrt(variance) * 5)
    return avg * (1 - shrink) + HEAD_PRIOR[h] * shrink
  }))
}

function picksFromProb(prob) {
  let exclude = 0
  for (let h = 1; h < 5; h++) {
    if (prob[h] < prob[exclude]) exclude = h
  }
  return {
    exclude,
    picks: [0, 1, 2, 3, 4].filter((h) => h !== exclude),
    prob,
    confidence: Math.max(0, Math.min(1,
      (Math.min(...prob.filter((_, h) => h !== exclude)) - prob[exclude]) * 5
    )),
  }
}

function baseModelResult(history, model) {
  if (model === 'bayes') {
    const p20 = empiricalProb(history, 20, 14)
    const p50 = empiricalProb(history, 50, 18)
    const p100 = empiricalProb(history, 100, 24)
    return picksFromProb(normalizeHeadProb(p20.map((_, h) => p20[h] * .40 + p50[h] * .35 + p100[h] * .25)))
  }
  if (model === 'ewma') return picksFromProb(weightedRecentProb(history, .93, 10))
  if (model === 'multi') return picksFromProb(multiWindowProb(history))
  if (model === 'momentum') return picksFromProb(momentumProb(history))
  if (model === 'transition1') return picksFromProb(transitionProb(history, 1))
  if (model === 'transition2') return picksFromProb(transitionProb(history, 2))
  if (model === 'gap') return picksFromProb(gapAdjustedProb(history))
  if (model === 'stability') return picksFromProb(stabilityProb(history))
  return picksFromProb(empiricalProb(history, 50, 16))
}

const VALIDATION_MODELS = ['bayes', 'ewma', 'multi', 'momentum', 'transition1', 'gap', 'stability']

function createHeadMemo(history) {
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
      res = baseModelResult(getPast(offset), model)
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
      const actual = getHead(history[k].specialNumber)
      if (actual < 0) continue
      tested++
      if (result.picks.includes(actual)) hit++
    }
    return tested ? hit / tested : 0
  }

  const getAllAtOffset = (offset) => {
    const results = []
    for (const f of HEAD_FORMULAS) {
      if (f.model === 'validation') {
        const ranked = VALIDATION_MODELS
          .map((model) => ({ model, rate: getQuickRate(offset, model, 40) }))
          .sort((a, b) => b.rate - a.rate)
        results.push(getBase(offset, ranked[0]?.model || 'bayes'))
        continue
      }

      if (f.model === 'ensemble') {
        // 综合前9套：被更多模型判定为“应排除”的头，排除票更高。
        const vote = [0, 0, 0, 0, 0]
        results.forEach((r) => {
          vote[r.exclude] += 1 + (r.confidence || 0)
        })

        // 理论上0头只有9个号码，若票数接近，优先排除0头。
        vote[0] += .12

        let exclude = 0
        for (let h = 1; h < 5; h++) {
          if (vote[h] > vote[exclude]) exclude = h
        }

        const pseudoProb = normalizeHeadProb(
          vote.map((v, h) => 1 / Math.max(.15, v + .3) + HEAD_PRIOR[h] * .15)
        )

        results.push({
          exclude,
          picks: [0, 1, 2, 3, 4].filter((h) => h !== exclude),
          prob: pseudoProb,
          confidence: Math.min(1, (vote[exclude] - [...vote].sort((a, b) => b - a)[1]) * .25),
        })
        continue
      }

      results.push(getBase(offset, f.model))
    }
    return results
  }

  return { getAllAtOffset }
}

export function allHeadResults(history) {
  return createHeadMemo(history).getAllAtOffset(0)
}

export function buildHeadRankingWithCache(history) {
  const memo = createHeadMemo(history)
  const current = memo.getAllAtOffset(0)
  const limit = Math.min(100, history.length)
  const stepResults = []
  const byExpect = new Map()

  for (let i = 0; i < limit; i++) {
    if (history.length - (i + 1) < 20) continue
    const actual = getHead(history[i].specialNumber)
    const results = memo.getAllAtOffset(i + 1)
    byExpect.set(history[i].expect, results)
    if (actual < 0) continue
    stepResults.push({
      expect: history[i].expect,
      actual,
      results,
    })
  }

  const ranking = HEAD_FORMULAS.map((f, i) => {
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

    // 排名优先近期，但要求长样本不能太差；连错会扣分。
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

export function buildHeadRanking(history) {
  return buildHeadRankingWithCache(history).ranking
}

export function headConsensus(ranking) {
  // 不是简单数“4头出现次数”，直接统计每套公式想排除哪个头。
  const excludeVotes = [0, 0, 0, 0, 0]

  ranking.forEach((s, i) => {
    const rankWeight = 10 - i
    excludeVotes[s.exclude] += rankWeight * (1 + (s.confidence || 0) * .35)
  })

  // 0头只覆盖9个号码，长期理论概率稍低，因此平票时略优先排除0头。
  excludeVotes[0] += .5

  let exclude = 0
  for (let h = 1; h < 5; h++) {
    if (excludeVotes[h] > excludeVotes[exclude]) exclude = h
  }

  return {
    exclude,
    picks: [0, 1, 2, 3, 4].filter((h) => h !== exclude),
    votes: excludeVotes,
  }
}
