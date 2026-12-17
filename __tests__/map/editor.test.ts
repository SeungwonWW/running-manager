import { describe, expect, it } from 'vitest'
import {
  canSelect, clearRoute, closeLoop, initialEditor, isLoop, lapDistanceM, loadRoute, placePin, selectPinType,
  setMode, stepLaps, undo, type EditorState, type Router,
} from '@/lib/map/editor'
import type { LngLat } from '@/lib/map/geo'

/** 길 위의 점으로 붙이는 가짜 경로 서버. 위도를 0.001 단위로 반올림한 점으로 붙이고, 두 점 사이는 가운데 점 하나를 거친다. */
function fakeRouter(opts: { nearM?: number; fail?: boolean } = {}): Router & { calls: string[] } {
  const calls: string[] = []
  const snap = ([x, y]: LngLat): LngLat => [x, Math.round(y * 1000) / 1000]
  return {
    calls,
    async route(a, b) {
      calls.push(`route ${a}→${b}`)
      if (opts.fail) return null
      const from = snap(a), to = snap(b)
      return { pts: [from, [from[0] + 0.0005, (from[1] + to[1]) / 2], to], from, to }
    },
    async nearest(p) {
      calls.push(`nearest ${p}`)
      return opts.nearM === undefined ? { p: snap(p), distanceM: 5 } : { p: snap(p), distanceM: opts.nearM }
    },
  }
}

async function place(state: EditorState, tap: LngLat, router: Router) {
  const r = await placePin(state, tap, router)
  if (!r.ok) throw new Error('place failed: ' + r.reason)
  return r.state
}

describe('핀 종류 선택 규칙', () => {
  it('처음에는 출발이 선택돼 있고 중간·도착은 고를 수 없다', () => {
    const s = initialEditor()
    expect(s.pinType).toBe('start')
    expect(canSelect(s, 'start')).toBe(true)
    expect(canSelect(s, 'mid')).toBe(false)
    expect(canSelect(s, 'end')).toBe(false)
    expect(selectPinType(s, 'mid').pinType).toBe('start')
  })

  it('출발 핀을 처음 찍으면 핀 종류가 자동으로 중간으로 바뀐다', async () => {
    const s = await place(initialEditor(), [127, 37.5], fakeRouter())
    expect(s.route.start).not.toBeNull()
    expect(s.pinType).toBe('mid')
    expect(canSelect(s, 'end')).toBe(true)
  })

  it('도착 핀을 놓으면 핀 종류가 중간으로 돌아간다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = selectPinType(s, 'end')
    s = await place(s, [127, 37.52], r)
    expect(s.route.end).not.toBeNull()
    expect(s.pinType).toBe('mid')
  })

  it('경로를 지우면 출발을 다시 고르게 된다', async () => {
    const s = clearRoute(await place(initialEditor(), [127, 37.5], fakeRouter()))
    expect(s.pinType).toBe('start')
    expect(s.route.start).toBeNull()
  })
})

describe('핀 놓기', () => {
  it('출발 핀이 길에서 가까우면 길 위로 붙고, 멀면 누른 위치에 놓인다', async () => {
    const near = await place(initialEditor(), [127, 37.50049], fakeRouter({ nearM: 10 }))
    expect(near.route.start).toEqual([127, 37.5])
    const far = await place(initialEditor(), [127, 37.50049], fakeRouter({ nearM: 800 }))
    expect(far.route.start).toEqual([127, 37.50049])
  })

  it('러닝길 따라 모드의 중간 핀은 길 위로 붙고 앞 핀과 경로선으로 이어진다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.5204], r)
    expect(s.route.mids).toHaveLength(1)
    expect(s.route.mids[0]).toEqual({ p: [127, 37.52], mode: 'path' })
    expect(s.segs).toHaveLength(1)
    expect(s.segs[0].mode).toBe('path')
    expect(s.segs[0].pts.length).toBeGreaterThan(2)
  })

  it('직선 모드는 누른 위치 그대로 놓고 앞 핀과 직선으로 잇는다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = setMode(s, 'line')
    s = await place(s, [127.01, 37.5204], r)
    expect(s.route.mids[0]).toEqual({ p: [127.01, 37.5204], mode: 'line' })
    expect(s.segs[0]).toEqual({ mode: 'line', pts: [[127, 37.5], [127.01, 37.5204]] })
  })

  it('각 구간은 그 구간 끝 핀을 찍을 때 고른 방식을 따른다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    s = setMode(s, 'line')
    s = await place(s, [127.01, 37.53], r)
    expect(s.segs.map((x) => x.mode)).toEqual(['path', 'line'])
  })

  it('중간 핀은 순서대로 쌓이고 도착 핀이 있으면 그 앞에 들어간다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = selectPinType(s, 'end')
    s = await place(s, [127, 37.54], r)
    s = selectPinType(s, 'mid')
    s = await place(s, [127, 37.52], r)
    s = await place(s, [127, 37.53], r)
    expect(s.route.mids.map((m) => m.p[1])).toEqual([37.52, 37.53])
    expect(s.route.end?.p).toEqual([127, 37.54])
    expect(s.segs).toHaveLength(3)
    // 경로는 출발 → 중간1 → 중간2 → 도착 순서로 이어진다
    expect(s.segs[0].pts[0]).toEqual([127, 37.5])
    expect(s.segs[2].pts.at(-1)).toEqual([127, 37.54])
  })

  it('도착 핀을 다시 고르면 그 자리로 옮겨진다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = selectPinType(s, 'end')
    s = await place(s, [127, 37.52], r)
    s = selectPinType(s, 'end')
    s = await place(s, [127, 37.55], r)
    expect(s.route.end?.p).toEqual([127, 37.55])
    expect(s.segs).toHaveLength(1)
  })

  it('출발 핀을 옮기면 이어진 첫 구간도 다시 이어진다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    s = selectPinType(s, 'start')
    s = await place(s, [127, 37.49], r)
    expect(s.route.start).toEqual([127, 37.49])
    expect(s.segs[0].pts[0]).toEqual([127, 37.49])
  })

  it('길을 찾지 못하면 핀을 놓지 않고 그대로 둔다', async () => {
    let s = await place(initialEditor(), [127, 37.5], fakeRouter())
    const res = await placePin(s, [127, 37.52], fakeRouter({ fail: true }))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe('no-path')
    expect(res.state.route.mids).toHaveLength(0)
    s = res.state
    expect(s.history).toHaveLength(1)
  })

  it('이미 이어 둔 구간은 다시 요청하지 않는다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    const before = r.calls.filter((c) => c.startsWith('route')).length
    s = await place(s, [127, 37.53], r)
    expect(r.calls.filter((c) => c.startsWith('route')).length).toBe(before + 1)
    expect(s.segs).toHaveLength(2)
  })
})

describe('출발점으로 돌아오기', () => {
  it('도착 핀을 출발 위치에 놓아 루프를 닫는다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    const res = await closeLoop(s, r)
    expect(res.ok).toBe(true)
    expect(isLoop(res.state.route)).toBe(true)
    expect(res.state.route.end?.p).toEqual(res.state.route.start)
    expect(res.state.segs).toHaveLength(2)
    expect(res.state.segs[1].pts.at(-1)).toEqual([127, 37.5])
  })

  it('기존 도착 핀이 있었다면 마지막 중간 핀이 된다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = selectPinType(s, 'end')
    s = await place(s, [127, 37.54], r)
    const res = await closeLoop(s, r)
    expect(res.state.route.mids.at(-1)?.p).toEqual([127, 37.54])
    expect(isLoop(res.state.route)).toBe(true)
  })

  it('이미 루프면 그렇다고 알리고 아무것도 바꾸지 않는다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    const closed = (await closeLoop(s, r)).state
    const again = await closeLoop(closed, r)
    expect(again.already).toBe(true)
    expect(again.state).toBe(closed)
  })
})

describe('되돌리기, 지우기, 바퀴 수', () => {
  it('되돌리기는 핀 추가를 마지막 것부터 한 단계씩 취소한다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    s = await place(s, [127, 37.53], r)
    s = undo(s)
    expect(s.route.mids).toHaveLength(1)
    s = undo(s)
    expect(s.route.mids).toHaveLength(0)
    s = undo(s)
    expect(s.route.start).toBeNull()
    expect(s.pinType).toBe('start')
    expect(undo(s)).toBe(s)
  })

  it('출발점으로 돌아오기도 되돌릴 수 있다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    s = (await closeLoop(s, r)).state
    expect(isLoop(undo(s).route)).toBe(false)
  })

  it('지우기도 되돌릴 수 있고, 지우면 바퀴 수가 1로 돌아간다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = await place(s, [127, 37.52], r)
    s = stepLaps(s, 4)
    const cleared = clearRoute(s)
    expect(cleared.route).toEqual({ start: null, mids: [], end: null })
    expect(cleared.laps).toBe(1)
    expect(undo(cleared).route.mids).toHaveLength(1)
  })

  it('바퀴 수는 1~30 사이에서만 바뀐다', () => {
    let s = initialEditor()
    expect(stepLaps(s, -1).laps).toBe(1)
    s = stepLaps(s, 100)
    expect(s.laps).toBe(30)
    expect(stepLaps(s, 1).laps).toBe(30)
  })

  it('1바퀴 거리는 직선 구간까지 포함한 경로선 전체 길이다', async () => {
    const r = fakeRouter()
    let s = await place(initialEditor(), [127, 37.5], r)
    s = setMode(s, 'line')
    s = await place(s, [127, 37.51], r)
    expect(lapDistanceM(s)).toBeCloseTo(1111.95, 0)
  })

  it('불러온 경로는 저장한 경로선 그대로 쓰고 1바퀴로 시작한다', () => {
    const segs = [{ mode: 'path' as const, pts: [[127, 37.5], [127, 37.51]] as LngLat[] }]
    const s = loadRoute({ route: { start: [127, 37.5], mids: [], end: { p: [127, 37.51], mode: 'path' } }, segs })
    expect(s.laps).toBe(1)
    expect(s.segs).toBe(segs)
    expect(s.pinType).toBe('mid')
    expect(s.history).toHaveLength(0)
  })
})
