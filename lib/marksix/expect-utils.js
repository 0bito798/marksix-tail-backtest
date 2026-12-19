export function isLeapYear(year) {
  const y = Number(year)
  return Number.isInteger(y) && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)
}

export function parseExpect(expect) {
  const raw = String(expect || '').trim()
  const match = raw.match(/^(\d{4})(\d{3,})$/)
  if (!match) return null
  return {
    year: Number(match[1]),
    seq: Number(match[2]),
    width: match[2].length,
  }
}

export function formatExpect(year, seq, width = 3) {
  return `${year}${String(seq).padStart(width, '0')}`
}

/**
 * 解析开奖时间字符串（按澳门/北京 UTC+8 口径提取 YYYY-MM-DD，避免 Vercel UTC 服务器跨日偏移）。
 */
export function extractUtc8DateParts(openTime) {
  if (!openTime) return null
  const text = String(openTime).trim()

  // 常见格式：2026-12-31 21:32:30 或 2026/12/31 21:32:30（上游直接给出澳门本地时间）
  const localMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (localMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
    const year = Number(localMatch[1])
    const month = Number(localMatch[2])
    const day = Number(localMatch[3])
    if (year >= 1990 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day }
    }
  }

  const ts = Date.parse(text)
  if (Number.isNaN(ts)) return null
  const shifted = new Date(ts + 8 * 60 * 60 * 1000)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

export function addOneDay(parts) {
  if (!parts) return null
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1))
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  }
}

export function resolveNextExpect(latest, nowDate = new Date()) {
  const fallbackNext = () => {
    try {
      return (BigInt(latest?.expect) + 1n).toString()
    } catch {
      return ''
    }
  }

  if (!latest?.expect) {
    return { nextExpect: '', rollover: false, latestDate: '', nextDayYear: null }
  }

  const parsed = parseExpect(latest.expect)
  if (!parsed) {
    return { nextExpect: fallbackNext(), rollover: false, latestDate: '', nextDayYear: null }
  }

  const openParts = extractUtc8DateParts(latest.openTime)
  const latestDate = openParts
    ? `${openParts.year}-${String(openParts.month).padStart(2, '0')}-${String(openParts.day).padStart(2, '0')}`
    : ''
  const nextDay = addOneDay(openParts)
  const nowUtc8 = new Date(nowDate.getTime() + 8 * 60 * 60 * 1000)
  const nowYear = nowUtc8.getUTCFullYear()

  // 情形 1：最新开奖日的下一天已进入新公历年（例如 2026-12-31 -> 2027-01-01）。
  if (nextDay && nextDay.year > parsed.year) {
    return {
      nextExpect: formatExpect(nextDay.year, 1, parsed.width),
      rollover: true,
      latestDate,
      nextDayYear: nextDay.year,
    }
  }

  // 情形 2：年末休市导致最后一期并非 12-31（如 12-29/12-30），但当前北京时间已进入新一年。
  if (
    nowYear > parsed.year &&
    openParts &&
    openParts.year === parsed.year &&
    openParts.month === 12 &&
    openParts.day >= 20
  ) {
    return {
      nextExpect: formatExpect(nowYear, 1, parsed.width),
      rollover: true,
      latestDate,
      nextDayYear: nowYear,
    }
  }

  // 情形 3：同一年常规递增。
  return {
    nextExpect: formatExpect(parsed.year, parsed.seq + 1, parsed.width),
    rollover: false,
    latestDate,
    nextDayYear: nextDay?.year || null,
  }
}

export function getPrevYearProbeCandidates(prevYear, width = 3) {
  const maxDay = isLeapYear(prevYear) ? 366 : 365
  return [maxDay, maxDay - 1, maxDay - 2, maxDay - 3]
    .filter((seq) => seq >= 1)
    .map((seq) => formatExpect(prevYear, seq, width))
}

export function findMaxSeqInYear(existingExpects, year) {
  let maxSeq = 0
  for (const expect of existingExpects || []) {
    const parsed = parseExpect(expect)
    if (parsed && parsed.year === year && parsed.seq > maxSeq) {
      maxSeq = parsed.seq
    }
  }
  return maxSeq
}

export function buildSameYearFallbackTargets(parsed, existingSet, maxCount) {
  const targets = []
  const count = Math.min(parsed.seq, maxCount)
  for (let offset = 0; offset < count; offset += 1) {
    const expect = formatExpect(parsed.year, parsed.seq - offset, parsed.width)
    if (!existingSet.has(expect)) {
      targets.push(expect)
    }
  }
  return targets
}

export function buildPrevYearFallbackTargets(prevYear, startSeq, width, existingSet, maxCount) {
  const targets = []
  const count = Math.min(startSeq, maxCount)
  for (let offset = 0; offset < count; offset += 1) {
    const expect = formatExpect(prevYear, startSeq - offset, width)
    if (!existingSet.has(expect)) {
      targets.push(expect)
    }
  }
  return targets
}
