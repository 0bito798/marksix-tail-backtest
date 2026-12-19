import { getTail } from './constants.js'
import { summarizeRows } from './stats.js'

export const TAIL_PRIOR = {
  0: 4 / 49,
  1: 5 / 49, 2: 5 / 49, 3: 5 / 49, 4: 5 / 49, 5: 5 / 49,
  6: 5 / 49, 7: 5 / 49, 8: 5 / 49, 9: 5 / 49,
}

export const TAIL_FORMULAS = [
  { id: 't1', name: '方案1', model: 'bayes', label: '贝叶斯稳健', desc: '20/50/100期 + 理论先验，降低小样本波动' },
  { id: 't2', name: '方案2', model: 'ewma', label: '近期指数', desc: '近期开奖权重更高，快速跟随热度变化' },
  { id: 't3', name: '方案3', model: 'multi', label: '多周期共识', desc: '10/20/30/50/100期联合评分' },
  { id: 't4', name: '方案4', model: 'momentum', label: '动量趋势', desc: '比较10期与30/50期，捕捉升温和降温' },
  { id: 't5', name: '方案5', model: 'transition1', label: '一阶转移', desc: '根据上期尾数统计历史下一期尾数分布' },
  { id: 't6', name: '方案6', model: 'transition2', label: '二阶转移', desc: '结合最近2期尾数；样本不足自动回退' },
  { id: 't7', name: '方案7', model: 'gap', label: '遗漏校准', desc: '频率 + 轻度均值回归，不追“久未出必出”' },
  { id: 't8', name: '方案8', model: 'stability', label: '低波动稳定', desc: '多个周期都稳定的尾数优先保留' },
  { id: 't9', name: '方案9', model: 'validation', label: '滚动验证', desc: '自动选择最近滚动回测更稳的基础模型' },
  { id: 't10', name: '方案10', model: 'ensemble', label: '多模型共识', desc: '综合前9套模型的排除票与置信权重' },
]

function normalizeTailProb(scores) {
  const safe = scores.map((v) => Math.max(.0001, Number(v || 0)))
  const sum = safe.reduce((a, b) => a + b, 0) || 1
  return safe.map((v) => v / sum)
}

function tailCounts(history, size) {
  const src = history.slice(0, size)
  const counts = Array(10).fill(0)
  src.forEach((d) => {
    const t = getTail(d.specialNumber)
    if (t >= 0) counts[t]++
  })
  return { src, counts }
}

function empiricalTailProb(history, size, priorStrength = 20) {
  const { src, counts } = tailCounts(history, size)
  return counts.map((c, t) =>
    (c + priorStrength * TAIL_PRIOR[t]) / Math.max(1, src.length + priorStrength)
  )
}

function weightedTailProb(history, decay = .94, priorStrength = 12) {
  const score = Array(10).fill(0)
  history.slice(0, 70).forEach((d, i) => {
    const t = getTail(d.specialNumber)
    if (t >= 0) score[t] += Math.pow(decay, i)
  })
  return normalizeTailProb(score.map((v, t) => v + priorStrength * TAIL_PRIOR[t]))
}

function multiTailProb(history) {
  const total = Array(10).fill(0)
  ;[[10, .16], [20, .24], [30, .22], [50, .21], [100, .17]].forEach(([size, w]) => {
    const p = empiricalTailProb(history, size, 16)
    p.forEach((v, t) => { total[t] += v * w })
  })
  return normalizeTailProb(total)
}

function momentumTailProb(history) {
  const p10 = empiricalTailProb(history, 10, 10)
  const p30 = empiricalTailProb(history, 30, 16)
  const p50 = empiricalTailProb(history, 50, 20)
  return normalizeTailProb(p10.map((_, t) => {
    const mom = p10[t] - p30[t]
    return p10[t] * .28 + p30[t] * .42 + p50[t] * .30 + mom * .18
  }))
}

function transitionTailProb(history, order = 1) {
  if (history.length < 30) return empiricalTailProb(history, 50, 20)

  const tails = history.map((d) => getTail(d.specialNumber)).filter((t) => t >= 0)
  const chronological = [...tails].reverse()
  const currentState = tails.slice(0, order).reverse()
  const counts = Array(10).fill(0)
  let matches = 0

  for (let i = order; i < chronological.length; i++) {
    const prev = chronological.slice(i - order, i)
    if (prev.some((v, j) => v !== currentState[j])) continue
    counts[chronological[i]]++
    matches++
  }

  if (matches < (order === 2 ? 4 : 7)) {
    return order === 2 ? transitionTailProb(history, 1) : empiricalTailProb(history, 50, 20)
  }

  const prior = order === 2 ? 14 : 10
  return normalizeTailProb(counts.map((c, t) => c + prior * TAIL_PRIOR[t]))
}

function gapTailProb(history) {
  const base = multiTailProb(history)
  const omit = Array(10).fill(history.length)

  history.forEach((d, i) => {
    const t = getTail(d.specialNumber)
    if (t >= 0 && omit[t] === history.length) omit[t] = i
  })

  return normalizeTailProb(base.map((p, t) => {
    const gap = Math.min(20, omit[t])
    return p + (TAIL_PRIOR[t] - p) * Math.min(.20, gap * .01)
  }))
}

function stabilityTailProb(history) {
  const ps = [20, 30, 50, 100].map((w) => empiricalTailProb(history, w, 18))
  return normalizeTailProb(Array.from({ length: 10 }, (_, t) => {
    const vals = ps.map((p) => p[t])
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length
    const variance = vals.reduce((s, v) => s + (v - avg) ** 2, 0) / vals.length
    const shrink = Math.min(.48, Math.sqrt(variance) * 7)
    return avg * (1 - shrink) + TAIL_PRIOR[t] * shrink
  }))
}

function tailPickFromProb(prob) {
  const sorted = prob.map((p, t) => ({ t, p })).sort((a, b) => a.p - b.p || a.t - b.t)
  const exclude = sorted.slice(0, 2).map((x) => x.t).sort((a, b) => a - b)
  const picks = Array.from({ length: 10 }, (_, t) => t).filter((t) => !exclude.includes(t))
  const confidence = Math.max(0, Math.min(1, ((sorted[2]?.p || 0) - (sorted[1]?.p || 0)) * 8))
  return { exclude, picks, prob, confidence }
}

function baseTailResult(history, model) {
  if (model === 'bayes') {
    const p20 = empiricalTailProb(history, 20, 16)
    const p50 = empiricalTailProb(history, 50, 22)
    const p100 = empiricalTailProb(history, 100, 28)
    return tailPickFromProb(normalizeTailProb(
      p20.map((_, t) => p20[t] * .40 + p50[t] * .35 + p100[t] * .25)
    ))
  }
  if (model === 'ewma') return tailPickFromProb(weightedTailProb(history, .94, 14))
  if (model === 'multi') return tailPickFromProb(multiTailProb(history))
  if (model === 'momentum') return tailPickFromProb(momentumTailProb(history))
  if (model === 'transition1') return tailPickFromProb(transitionTailProb(history, 1))
  if (model === 'transition2') return tailPickFromProb(transitionTailProb(history, 2))
  if (model === 'gap') return tailPickFromProb(gapTailProb(history))
  if (model === 'stability') return tailPickFromProb(stabilityTailProb(history))
  return tailPickFromProb(empiricalTailProb(history, 50, 20))
}

const VALIDATION_MODELS = ['bayes', 'ewma', 'multi', 'momentum', 'transition1', 'gap', 'stability']

function createTailMemo(history) {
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
      res = baseTailResult(getPast(offset), model)
      baseCache.set(key, res)
    }
    return res
  }

  const getQuickRate = (offset, model, size = 45) => {
    let hit = 0
    let tested = 0
    const end = Math.min(offset + size, history.length)
    for (let k = offset; k < end; k++) {
      if (history.length - (k + 1) < 20) continue
      const r = getBase(k + 1, model)
      const actual = getTail(history[k].specialNumber)
      if (actual < 0) continue
      tested++
      if (r.picks.includes(actual)) hit++
    }
    return tested ? hit / tested : 0
  }

  const getAllAtOffset = (offset) => {
    const results = []
    for (const f of TAIL_FORMULAS) {
      if (f.model === 'validation') {
        const best = VALIDATION_MODELS
          .map((model) => ({ model, rate: getQuickRate(offset, model, 45) }))
          .sort((a, b) => b.rate - a.rate)[0]
        results.push(getBase(offset, best?.model || 'bayes'))
        continue
      }

      if (f.model === 'ensemble') {
        const votes = Array(10).fill(0)
        results.forEach((r) => {
          r.exclude.forEach((t) => { votes[t] += 1 + (r.confidence || 0) })
        })
        votes[0] += .12

        const ranked = votes.map((v, t) => ({ t, v })).sort((a, b) => b.v - a.v || a.t - b.t)
        const exclude = ranked.slice(0, 2).map((x) => x.t).sort((a, b) => a - b)
        results.push({
          exclude,
          picks: Array.from({ length: 10 }, (_, t) => t).filter((t) => !exclude.includes(t)),
          prob: normalizeTailProb(votes.map((v, t) => 1 / Math.max(.2, v + .35) + TAIL_PRIOR[t] * .15)),
          confidence: Math.min(1, Math.max(0, (ranked[1].v - (ranked[2]?.v || 0)) * .18)),
        })
        continue
      }

      results.push(getBase(offset, f.model))
    }
    return results
  }

  return { getAllAtOffset }
}

export function allTailResults(history) {
  return createTailMemo(history).getAllAtOffset(0)
}

export function buildTailRankingWithCache(history) {
  const memo = createTailMemo(history)
  const current = memo.getAllAtOffset(0)
  const limit = Math.min(100, history.length)
  const stepResults = []
  const byExpect = new Map()

  for (let i = 0; i < limit; i++) {
    if (history.length - (i + 1) < 20) continue
    const actual = getTail(history[i].specialNumber)
    const results = memo.getAllAtOffset(i + 1)
    byExpect.set(history[i].expect, results)
    if (actual < 0) continue
    stepResults.push({
      expect: history[i].expect,
      actual,
      results,
    })
  }

  const ranking = TAIL_FORMULAS.map((f, i) => {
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
    const score = r20.hitRate * .38 + r30.hitRate * .27 + r50.hitRate * .20 + r100.hitRate * .15 - r20.maxMiss * 1.25
    return { ...f, ...current[i], r20, r30, r50, r100, score: Number(score.toFixed(2)) }
  }).sort((a, b) =>
    b.score - a.score ||
    b.r20.hitRate - a.r20.hitRate ||
    b.r50.hitRate - a.r50.hitRate ||
    a.r20.maxMiss - b.r20.maxMiss
  )

  return { ranking, current, byExpect }
}

export function buildTailRanking(history) {
  return buildTailRankingWithCache(history).ranking
}

export function tailConsensus(ranking) {
  const votes = Array(10).fill(0)
  ranking.forEach((s, i) => {
    const rankWeight = 10 - i
    s.exclude.forEach((t) => {
      votes[t] += rankWeight * (1 + (s.confidence || 0) * .35)
    })
  })
  votes[0] += .4

  const ranked = votes.map((v, t) => ({ t, v })).sort((a, b) => b.v - a.v || a.t - b.t)
  const exclude = ranked.slice(0, 2).map((x) => x.t).sort((a, b) => a - b)

  return {
    exclude,
    picks: Array.from({ length: 10 }, (_, t) => t).filter((t) => !exclude.includes(t)),
    votes,
  }
}
