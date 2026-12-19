import { ZODIACS } from './constants.js'
import { clamp, summarizeRows } from './stats.js'

// 10套固定公式。每套都不是“用当期开奖结果反推”，而是逐期只看该期以前的数据。
export const FORMULAS = [
  { id: 'f1', name: '稳健综合', desc: '20/30/50/100期均衡 + 近期权重', w: { r20: .30, r30: .25, r50: .20, r100: .15, rec: .10, omit: -.05, mom: .05 } },
  { id: 'f2', name: '短线热势', desc: '最近10/20期 + 近期加权', w: { r10: .30, r20: .35, r30: .10, rec: .20, mom: .10, omit: -.05 } },
  { id: 'f3', name: '中线均衡', desc: '20/30/50期稳定优先', w: { r20: .25, r30: .35, r50: .25, r100: .05, rec: .10 } },
  { id: 'f4', name: '长线稳定', desc: '50/100期占主要权重', w: { r20: .10, r30: .15, r50: .30, r100: .35, rec: .10 } },
  { id: 'f5', name: '热度防断', desc: '热度 + 短遗漏，避开长期断层', w: { r20: .35, r30: .20, rec: .20, shortOmit: .15, mom: .10 } },
  { id: 'f6', name: '回补平衡', desc: '中热为主 + 适度遗漏回补', w: { r20: .20, r30: .25, r50: .20, rec: .10, rebound: .25 } },
  { id: 'f7', name: '低波动', desc: '各窗口最低表现也要稳定', kind: 'stability' },
  { id: 'f8', name: '动量增强', desc: '最近10期相对30期升温', w: { r10: .25, r20: .25, r30: .15, r50: .10, rec: .10, mom: .25 } },
  { id: 'f9', name: '防冷过滤', desc: '频率为主，强惩罚极冷和长遗漏', w: { r20: .25, r30: .25, r50: .20, r100: .10, rec: .10, omit: -.10, coldPenalty: -.20 } },
  { id: 'f10', name: '多模型共识', desc: '综合前9套公式排名', kind: 'ensemble' },
]

function metrics(history) {
  const getWindow = (n) => history.slice(0, n)
  return ZODIACS.map((z) => {
    const count = (n) => getWindow(n).filter((x) => x.specialZodiac === z).length
    const rate = (n) => (n ? count(n) / Math.min(n, history.length || 1) : 0)
    let omit = history.length
    history.forEach((d, i) => {
      if (omit === history.length && d.specialZodiac === z) omit = i
    })
    let rec = 0
    let den = 0
    history.slice(0, 30).forEach((d, i) => {
      const w = 30 - i
      den += w
      if (d.specialZodiac === z) rec += w
    })
    const r10 = rate(10)
    const r20 = rate(20)
    const r30 = rate(30)
    const r50 = rate(50)
    const r100 = rate(100)
    const expected = 1 / 12
    const mom = r10 - r30
    // 短遗漏分：0~4期较强，太久未出不继续无限加分
    const shortOmit = clamp(1 - omit / 8)
    // 回补分：适度遗漏2~8期更高，极端遗漏反而下降
    const rebound = clamp(1 - Math.abs(omit - 5) / 8)
    const coldPenalty = omit >= 10 || r30 < expected * .45 ? 1 : 0
    return { z, r10, r20, r30, r50, r100, rec: den ? rec / den : 0, omit: clamp(omit / 15), shortOmit, rebound, mom, coldPenalty }
  })
}

function rawScore(m, formula) {
  if (formula.kind === 'stability') {
    const floor = Math.min(m.r20, m.r30, m.r50, m.r100)
    const avg = (m.r20 + m.r30 + m.r50 + m.r100) / 4
    return floor * .65 + avg * .25 + m.rec * .10 - m.omit * .04
  }
  const w = formula.w || {}
  return (
    (w.r10 || 0) * m.r10 + (w.r20 || 0) * m.r20 + (w.r30 || 0) * m.r30 +
    (w.r50 || 0) * m.r50 + (w.r100 || 0) * m.r100 + (w.rec || 0) * m.rec +
    (w.omit || 0) * m.omit + (w.shortOmit || 0) * m.shortOmit +
    (w.rebound || 0) * m.rebound + (w.mom || 0) * m.mom +
    (w.coldPenalty || 0) * m.coldPenalty
  )
}

function chooseForFormula(ms, formula, priorFormulaPicks = null) {
  if (formula.kind === 'ensemble') {
    const rankScore = new Map(ZODIACS.map((z) => [z, 0]))
    for (const picks of priorFormulaPicks || []) {
      picks.forEach((z, idx) => rankScore.set(z, rankScore.get(z) + (9 - idx)))
    }
    return [...rankScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 9).map((x) => x[0])
  }

  return ms
    .map((m) => ({ ...m, score: rawScore(m, formula) }))
    .sort((a, b) => b.score - a.score || a.omit - b.omit)
    .slice(0, 9)
    .map((x) => x.z)
}

export function allPicks(history) {
  // 同一个 history 切片下 metrics 只算一次，与原逻辑逐位一致。
  const ms = metrics(history)
  const out = []
  for (const f of FORMULAS) {
    out.push(chooseForFormula(ms, f, out))
  }
  return out
}

export function buildRankingWithCache(history) {
  const picksList = allPicks(history)
  const limit = Math.min(100, history.length)
  const stepPicks = []
  const byExpect = new Map()

  for (let i = 0; i < limit; i++) {
    const past = history.slice(i + 1)
    if (past.length < 20) continue
    const picks = allPicks(past)
    const entry = {
      expect: history[i].expect,
      actual: history[i].specialZodiac,
      picksList: picks,
    }
    stepPicks.push(entry)
    byExpect.set(entry.expect, picks)
  }

  const ranking = FORMULAS.map((f, i) => {
    const fullRows = stepPicks.map((step) => {
      const picks = step.picksList[i]
      return {
        expect: step.expect,
        actual: step.actual,
        picks,
        hit: Boolean(step.actual) && picks.includes(step.actual),
      }
    })
    const r20 = summarizeRows(fullRows, 20)
    const r30 = summarizeRows(fullRows, 30)
    const r50 = summarizeRows(fullRows, 50)
    const r100 = summarizeRows(fullRows, 100)
    // 更重视最近20/30期，但保留长样本；同时惩罚连错。
    const score = r20.hitRate * .40 + r30.hitRate * .30 + r50.hitRate * .20 + r100.hitRate * .10 - r20.maxMiss * 1.5
    return { ...f, picks: picksList[i], r20, r30, r50, r100, score }
  }).sort((a, b) => b.score - a.score || b.r20.hitRate - a.r20.hitRate || a.r20.maxMiss - b.r20.maxMiss)

  return { ranking, picksList, byExpect }
}

export function buildRanking(history) {
  return buildRankingWithCache(history).ranking
}

export function consensus(ranking) {
  const map = new Map(ZODIACS.map((z) => [z, { z, appear: 0, weight: 0 }]))
  ranking.forEach((s, i) =>
    s.picks.forEach((z) => {
      const old = map.get(z)
      map.set(z, { ...old, appear: old.appear + 1, weight: old.weight + (10 - i) })
    })
  )
  const stats = [...map.values()].sort((a, b) => b.appear - a.appear || b.weight - a.weight)
  return { picks: stats.slice(0, 9).map((x) => x.z), stats }
}
