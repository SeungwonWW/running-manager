import { randomBytes } from 'node:crypto'
import { isLoop, type Mode, type Pin, type Route, type Seg } from './editor'
import { lineLengthM, type LngLat } from './geo'

export type SavePayload = { name: string; route: Route; segs: Seg[]; overwriteId?: string }
export type ParsedSave = { ok: true; value: SavePayload; distanceM: number; loop: boolean } | { ok: false; message: string }

const NAME_MAX = 40
const MAX_POINTS = 20000
const MAX_MIDS = 100
const BAD = '경로 정보가 올바르지 않아요.'

const bad = (message: string = BAD): ParsedSave => ({ ok: false, message })
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const round6 = (n: number) => Math.round(n * 1e6) / 1e6

function point(v: unknown): LngLat | null {
  if (!Array.isArray(v) || v.length !== 2) return null
  const [lng, lat] = v
  if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) return null
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null
  return [round6(lng), round6(lat)]
}

function pin(v: unknown): Pin | null {
  if (!isRecord(v) || (v.mode !== 'path' && v.mode !== 'line')) return null
  const p = point(v.p)
  return p ? { p, mode: v.mode as Mode } : null
}

/** 저장 요청을 확인한다. 거리는 보낸 값을 믿지 않고 경로선에서 다시 계산한다. */
export function parseSavePayload(input: unknown): ParsedSave {
  if (!isRecord(input)) return bad()
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return bad('경로 이름을 입력하세요.')
  if ([...name].length > NAME_MAX) return bad(`경로 이름은 ${NAME_MAX}자까지 쓸 수 있어요.`)

  const r = input.route
  if (!isRecord(r) || !Array.isArray(r.mids)) return bad()
  const start = point(r.start)
  if (!start) return bad()
  if (r.mids.length > MAX_MIDS) return bad()
  const mids: Pin[] = []
  for (const m of r.mids) {
    const p = pin(m)
    if (!p) return bad()
    mids.push(p)
  }
  let end: Pin | null = null
  if (r.end !== null && r.end !== undefined) {
    end = pin(r.end)
    if (!end) return bad()
  }
  const route: Route = { start, mids, end }

  if (!Array.isArray(input.segs)) return bad()
  const expected = mids.length + (end ? 1 : 0)
  if (expected < 1 || input.segs.length !== expected) return bad('저장할 경로선이 없어요.')
  const segs: Seg[] = []
  let total = 0
  for (const s of input.segs) {
    if (!isRecord(s) || (s.mode !== 'path' && s.mode !== 'line') || !Array.isArray(s.pts) || s.pts.length < 2) return bad()
    total += s.pts.length
    if (total > MAX_POINTS) return bad('경로가 너무 길어요.')
    const pts: LngLat[] = []
    for (const p of s.pts) {
      const q = point(p)
      if (!q) return bad()
      pts.push(q)
    }
    segs.push({ mode: s.mode as Mode, pts })
  }

  let overwriteId: string | undefined
  if (input.overwriteId !== undefined) {
    if (!isShareId(input.overwriteId)) return bad()
    overwriteId = input.overwriteId
  }

  const distanceM = segs.reduce((sum, s) => sum + lineLengthM(s.pts), 0)
  return { ok: true, value: { name, route, segs, overwriteId }, distanceM, loop: isLoop(route) }
}

/** 짐작할 수 없는 공유 번호. 무작위 128비트를 22글자로 쓴다. */
export function newShareId(): string {
  return randomBytes(16).toString('base64url')
}

export function isShareId(s: unknown): s is string {
  return typeof s === 'string' && /^[A-Za-z0-9_-]{22}$/.test(s)
}

const THUMB_MAX_POINTS = 200

/** 경로선을 w×h 안에 맞춘 SVG 경로 값. 지도 그림 없이 선 모양만 보여 주는 썸네일용이다. */
export function thumbPath(segs: Seg[], w: number, h: number): string {
  const all = segs.flatMap((s) => s.pts)
  if (all.length < 2) return ''
  const step = Math.max(1, Math.ceil(all.length / THUMB_MAX_POINTS))
  const pts = all.filter((_, i) => i % step === 0 || i === all.length - 1)
  const lat0 = all.reduce((s, p) => s + p[1], 0) / all.length
  const kx = Math.cos((lat0 * Math.PI) / 180)
  const xs = pts.map((p) => p[0] * kx)
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const pad = 6
  const scale = Math.min((w - 2 * pad) / (maxX - minX || 1e-9), (h - 2 * pad) / (maxY - minY || 1e-9))
  const ox = (w - (maxX - minX) * scale) / 2
  const oy = (h - (maxY - minY) * scale) / 2
  return pts
    .map((_, i) => `${i ? 'L' : 'M'}${(ox + (xs[i] - minX) * scale).toFixed(1)} ${(oy + (maxY - ys[i]) * scale).toFixed(1)}`)
    .join('')
}
