export const ZODIACS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']
export const WINDOWS = [20, 30, 50, 100]

export const RED_NUMBERS = [1, 2, 7, 8, 12, 13, 18, 19, 23, 24, 29, 30, 34, 35, 40, 45, 46]
export const BLUE_NUMBERS = [3, 4, 9, 10, 14, 15, 20, 25, 26, 31, 36, 37, 41, 42, 47, 48]
export const GREEN_NUMBERS = [5, 6, 11, 16, 17, 21, 22, 27, 28, 32, 33, 38, 39, 43, 44, 49]

const RED_SET = new Set(RED_NUMBERS)
const BLUE_SET = new Set(BLUE_NUMBERS)
const GREEN_SET = new Set(GREEN_NUMBERS)

export const WAVE_LABELS = {
  red: '红波',
  blue: '蓝波',
  green: '绿波',
}

// 官网 macaujc.com 规则：49 归属绿波且为单数，即「绿单」（共 9 个号）。
export const HALF_WAVES = [
  { key: 'redOdd', label: '红单', short: '红单', wave: 'red', parity: 'odd', count: 8 },
  { key: 'redEven', label: '红双', short: '红双', wave: 'red', parity: 'even', count: 9 },
  { key: 'blueOdd', label: '蓝单', short: '蓝单', wave: 'blue', parity: 'odd', count: 8 },
  { key: 'blueEven', label: '蓝双', short: '蓝双', wave: 'blue', parity: 'even', count: 8 },
  { key: 'greenOdd', label: '绿单', short: '绿单', wave: 'green', parity: 'odd', count: 9 },
  { key: 'greenEven', label: '绿双', short: '绿双', wave: 'green', parity: 'even', count: 7 },
]

export const HALF_WAVE_KEYS = HALF_WAVES.map((item) => item.key)
export const HALF_WAVE_MAP = Object.fromEntries(HALF_WAVES.map((item) => [item.key, item]))
export const HALF_WAVE_INDEX = Object.fromEntries(HALF_WAVES.map((item, idx) => [item.key, idx]))

export const HALF_WAVE_PRIOR = Object.fromEntries(
  HALF_WAVES.map((item) => [item.key, item.count / 49])
)
export const HALF_WAVE_PRIOR_ARRAY = HALF_WAVES.map((item) => item.count / 49)

export function getHead(n) {
  const v = Number(n)
  return v >= 1 && v <= 49 ? Math.floor(v / 10) : -1
}

export function getTail(n) {
  const v = Number(n)
  return v >= 1 && v <= 49 ? v % 10 : -1
}

export function normalizeWaveName(value) {
  const key = String(value || '').trim().toLowerCase()
  if (key === 'red' || key === '红' || key === '紅' || key === '红波' || key === '紅波') return 'red'
  if (key === 'blue' || key === '蓝' || key === '藍' || key === '蓝波' || key === '藍波') return 'blue'
  if (key === 'green' || key === '绿' || key === '綠' || key === '绿波' || key === '綠波') return 'green'
  return ''
}

export function getWave(n) {
  const v = Number(n)
  if (!Number.isInteger(v) || v < 1 || v > 49) return ''
  if (RED_SET.has(v)) return 'red'
  if (BLUE_SET.has(v)) return 'blue'
  if (GREEN_SET.has(v)) return 'green'
  return ''
}

export function getParity(n) {
  const v = Number(n)
  if (!Number.isInteger(v) || v < 1 || v > 49) return ''
  return v % 2 === 1 ? 'odd' : 'even'
}

export function getHalfWave(n, waveOverride = '') {
  const v = Number(n)
  if (!Number.isInteger(v) || v < 1 || v > 49) return ''
  const wave = normalizeWaveName(waveOverride) || getWave(v)
  const parity = v % 2 === 1 ? 'Odd' : 'Even'
  return wave ? `${wave}${parity}` : ''
}

export function getHalfWaveIndex(drawOrNumber) {
  if (typeof drawOrNumber === 'object' && drawOrNumber !== null) {
    const key = drawOrNumber.specialHalfWave
    if (key && Object.prototype.hasOwnProperty.call(HALF_WAVE_INDEX, key)) {
      return HALF_WAVE_INDEX[key]
    }
    const computed = getHalfWave(drawOrNumber.specialNumber, drawOrNumber.specialWave)
    return computed ? HALF_WAVE_INDEX[computed] : -1
  }
  const computed = getHalfWave(drawOrNumber)
  return computed ? HALF_WAVE_INDEX[computed] : -1
}

export function getHalfWaveLabel(key) {
  return HALF_WAVE_MAP[key]?.label || String(key || '-')
}
