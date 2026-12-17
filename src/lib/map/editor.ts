import { distanceM, lineLengthM, type LngLat } from './geo'

export type Mode = 'path' | 'line'
export type PinType = 'start' | 'mid' | 'end'
/** 출발 다음 핀. mode는 앞 핀에서 이 핀까지 구간을 잇는 방식이다. */
export type Pin = { p: LngLat; mode: Mode }
export type Route = { start: LngLat | null; mids: Pin[]; end: Pin | null }
export type Seg = { mode: Mode; pts: LngLat[] }
export type Snapshot = { route: Route; segs: Seg[] }
export type EditorState = Snapshot & {
  pinType: PinType
  mode: Mode
  laps: number
  history: Snapshot[]
}
export type Router = {
  route(a: LngLat, b: LngLat): Promise<{ pts: LngLat[]; from: LngLat; to: LngLat } | null>
  nearest(p: LngLat): Promise<{ p: LngLat; distanceM: number } | null>
}
export type PlaceResult =
  | { ok: true; state: EditorState }
  | { ok: false; reason: 'no-start' | 'no-path'; state: EditorState }

/** 출발 핀이 길에서 이 거리 안이면 길 위로 붙인다. */
const START_SNAP_M = 50
const SAME_POINT_M = 1
export const MAX_LAPS = 30

const emptyRoute = (): Route => ({ start: null, mids: [], end: null })
const autoPinType = (route: Route): PinType => (route.start ? 'mid' : 'start')

export function initialEditor(): EditorState {
  return { route: emptyRoute(), segs: [], pinType: 'start', mode: 'path', laps: 1, history: [] }
}

export function isLoop(route: Route): boolean {
  return !!route.start && !!route.end && distanceM(route.end.p, route.start) < SAME_POINT_M
}

export function canSelect(state: EditorState, type: PinType): boolean {
  return type === 'start' || !!state.route.start
}

export function selectPinType(state: EditorState, type: PinType): EditorState {
  return canSelect(state, type) ? { ...state, pinType: type } : state
}

export function setMode(state: EditorState, mode: Mode): EditorState {
  return { ...state, mode }
}

export function stepLaps(state: EditorState, delta: number): EditorState {
  return { ...state, laps: Math.min(MAX_LAPS, Math.max(1, state.laps + delta)) }
}

export function lapDistanceM(state: Snapshot): number {
  return state.segs.reduce((sum, s) => sum + lineLengthM(s.pts), 0)
}

function snapshot(state: EditorState): Snapshot {
  return { route: state.route, segs: state.segs }
}

/** 시작·끝점이 핀과 정확히 맞도록 경로선 끝을 맞춘다. */
function fit(pts: LngLat[], a: LngLat, b: LngLat): LngLat[] {
  const out = pts.slice()
  if (out.length === 0) return [a, b]
  if (distanceM(out[0], a) > SAME_POINT_M) out.unshift(a)
  else out[0] = a
  if (distanceM(out.at(-1)!, b) > SAME_POINT_M) out.push(b)
  else out[out.length - 1] = b
  return out
}

const segKey = (mode: Mode, a: LngLat, b: LngLat) => `${mode}|${a[0]},${a[1]}|${b[0]},${b[1]}`

/** 핀 순서대로 구간을 다시 만든다. 앞에서 이미 이어 둔 구간은 다시 요청하지 않는다. */
async function rebuild(route: Route, prev: Seg[], router: Router, seed?: Map<string, Seg>): Promise<Seg[] | null> {
  const cache = new Map<string, Seg>(seed)
  for (const s of prev) cache.set(segKey(s.mode, s.pts[0], s.pts[s.pts.length - 1]), s)
  if (!route.start) return []
  const chain = [{ p: route.start, mode: 'path' as Mode }, ...route.mids, ...(route.end ? [route.end] : [])]
  const out: Seg[] = []
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1].p
    const { p: b, mode } = chain[i]
    const hit = cache.get(segKey(mode, a, b))
    if (hit) {
      out.push(hit)
      continue
    }
    if (mode === 'line') {
      out.push({ mode, pts: [a, b] })
      continue
    }
    const res = await router.route(a, b)
    if (!res) return null
    out.push({ mode, pts: fit(res.pts, a, b) })
  }
  return out
}

export async function placePin(state: EditorState, tap: LngLat, router: Router): Promise<PlaceResult> {
  const type = state.pinType
  const { route } = state

  if (type === 'start') {
    const near = await router.nearest(tap).catch(() => null)
    const p: LngLat = near && near.distanceM <= START_SNAP_M ? near.p : tap
    const loop = isLoop(route)
    const next: Route = {
      ...route,
      start: p,
      end: loop && route.end ? { ...route.end, p } : route.end,
    }
    const segs = await rebuild(next, state.segs, router)
    if (!segs) return { ok: false, reason: 'no-path', state }
    const only = !next.end && next.mids.length === 0
    return {
      ok: true,
      state: { ...state, route: next, segs, pinType: only ? 'mid' : state.pinType, history: [...state.history, snapshot(state)] },
    }
  }

  if (!route.start) return { ok: false, reason: 'no-start', state }
  const before = route.mids.at(-1)?.p ?? route.start
  const mode = state.mode
  const seed = new Map<string, Seg>()
  let p: LngLat = tap
  if (mode === 'path') {
    const res = await router.route(before, tap)
    if (!res) return { ok: false, reason: 'no-path', state }
    p = res.to
    seed.set(segKey(mode, before, p), { mode, pts: fit(res.pts, before, p) })
  }
  const pin: Pin = { p, mode }
  const next: Route = type === 'mid' ? { ...route, mids: [...route.mids, pin] } : { ...route, end: pin }
  const segs = await rebuild(next, state.segs, router, seed)
  if (!segs) return { ok: false, reason: 'no-path', state }
  return {
    ok: true,
    state: { ...state, route: next, segs, pinType: type === 'end' ? 'mid' : state.pinType, history: [...state.history, snapshot(state)] },
  }
}

export async function closeLoop(state: EditorState, router: Router): Promise<PlaceResult & { already?: boolean }> {
  const { route } = state
  if (!route.start) return { ok: false, reason: 'no-start', state }
  if (isLoop(route)) return { ok: true, state, already: true }
  const next: Route = {
    start: route.start,
    mids: route.end ? [...route.mids, route.end] : route.mids,
    end: { p: route.start, mode: state.mode },
  }
  const segs = await rebuild(next, state.segs, router)
  if (!segs) return { ok: false, reason: 'no-path', state }
  return { ok: true, state: { ...state, route: next, segs, pinType: 'mid', history: [...state.history, snapshot(state)] } }
}

export function undo(state: EditorState): EditorState {
  const last = state.history.at(-1)
  if (!last) return state
  return { ...state, ...last, pinType: autoPinType(last.route), history: state.history.slice(0, -1) }
}

export function clearRoute(state: EditorState): EditorState {
  return { ...state, route: emptyRoute(), segs: [], laps: 1, pinType: 'start', history: [...state.history, snapshot(state)] }
}

/** 저장한 경로를 그대로 연다. 경로선은 다시 계산하지 않고, 바퀴 수는 1로 시작한다. */
export function loadRoute(snap: Snapshot): EditorState {
  return { ...initialEditor(), route: snap.route, segs: snap.segs, pinType: autoPinType(snap.route) }
}
