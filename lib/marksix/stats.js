export function pct(v) {
  return `${Number(v || 0).toFixed(2)}%`
}

export function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v))
}

export function maxMiss(rs) {
  let m = 0
  let c = 0
  for (const x of rs) {
    if (x) c = 0
    else {
      c++
      m = Math.max(m, c)
    }
  }
  return m
}

export function currentMiss(rs) {
  let c = 0
  for (const x of rs) {
    if (x) break
    c++
  }
  return c
}

export function summarizeRows(allRows, size) {
  const rows = allRows.slice(0, size)
  const rs = rows.map((x) => x.hit)
  const hitCount = rows.filter((x) => x.hit).length
  return {
    rows,
    testedCount: rows.length,
    hitCount,
    hitRate: rows.length ? (hitCount / rows.length) * 100 : 0,
    maxMiss: maxMiss(rs),
    currentMiss: currentMiss(rs),
  }
}
