import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RouteEditor, type LoadedRoute } from '@/app/map/route-editor'
import type { MapViewProps } from '@/components/map/types'
import type { Router } from '@/lib/map/editor'
import type { LngLat } from '@/lib/map/geo'
import type { SaveResult } from '@/lib/map/service'

afterEach(cleanup)

/** 지도 대신 쓰는 가짜 지도: 누르기 버튼으로 onTap을 부르고, 받은 속성을 기록한다. */
let tapAt: LngLat = [127, 37.5]
let lastMap: MapViewProps
function FakeMap(props: MapViewProps) {
  useEffect(() => {
    lastMap = props
  })
  return (
    <div data-testid="map">
      <button type="button" onClick={() => props.onTap?.(tapAt)}>지도 누르기</button>
      {props.children}
    </div>
  )
}

/** 위도를 0.001 단위로 맞춰 길 위로 붙이는 가짜 경로 서버. */
function fakeRouter(opts: { fail?: boolean; throws?: boolean } = {}): Router {
  const snap = ([x, y]: LngLat): LngLat => [x, Math.round(y * 1000) / 1000]
  return {
    async route(a, b) {
      if (opts.throws) throw new Error('503')
      if (opts.fail) return null
      const from = snap(a), to = snap(b)
      return { pts: [from, to], from, to }
    },
    async nearest(p) {
      return { p: snap(p), distanceM: 3 }
    },
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

type Over = Partial<React.ComponentProps<typeof RouteEditor>>
function setup(over: Over = {}) {
  const saveRoute = vi.fn<(i: { payload: unknown; password?: string }) => Promise<SaveResult>>(async () => ({ ok: true, id: 'A'.repeat(22), overwritten: false }))
  render(<RouteEditor unlocked={false} saveRoute={saveRoute} MapView={FakeMap} router={fakeRouter()} {...over} />)
  return { saveRoute }
}
const tapMap = async (p: LngLat) => {
  tapAt = p
  fireEvent.click(screen.getByText('지도 누르기'))
  await waitFor(() => expect(screen.queryByText('길을 찾는 중이에요…')).toBeNull())
}
const pinBtn = (name: string) => within(screen.getByRole('group', { name: '찍을 핀' })).getByRole('button', { name: new RegExp(name) }) as HTMLButtonElement
const lap = () => screen.getByTestId('lap-distance').textContent
const total = () => screen.getByTestId('total-distance').textContent

describe('핀 종류와 안내', () => {
  it('처음에는 출발이 선택돼 있고 중간·도착은 고를 수 없으며 저장도 할 수 없다', () => {
    setup()
    expect(pinBtn('출발').getAttribute('aria-pressed')).toBe('true')
    expect(pinBtn('중간').disabled).toBe(true)
    expect(pinBtn('도착').disabled).toBe(true)
    expect(screen.getByRole('button', { name: '저장' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('지도를 눌러 출발 핀을 찍으세요.')).toBeTruthy()
  })

  it('출발 핀을 찍으면 중간이 선택되고 중간·도착을 고를 수 있다', async () => {
    setup()
    await tapMap([127, 37.5])
    expect(pinBtn('중간').getAttribute('aria-pressed')).toBe('true')
    expect(pinBtn('도착').disabled).toBe(false)
    expect(screen.getByText('누른 곳에 중간 핀 1을 추가해요.')).toBeTruthy()
  })

  it('직선을 고르면 안내에 직선으로 이어요가 붙는다', async () => {
    setup()
    await tapMap([127, 37.5])
    fireEvent.click(screen.getByRole('button', { name: '직선' }))
    expect(screen.getByText('누른 곳에 중간 핀 1을 추가해요. (직선으로 이어요)')).toBeTruthy()
  })

  it('길을 찾지 못하면 핀을 놓지 않고 직선을 권한다', async () => {
    setup({ router: fakeRouter({ fail: true }) })
    // 출발 핀은 길 찾기가 필요 없다
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    expect(await screen.findByText('이 위치까지 이어지는 길을 찾지 못했어요. 직선으로 이어 보세요.')).toBeTruthy()
    expect(lastMap.route.mids).toHaveLength(0)
  })

  it('경로 서버가 응답하지 않아도 화면이 멈추지 않고 안내한다', async () => {
    setup({ router: fakeRouter({ throws: true }) })
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    expect(await screen.findByText('지금은 길을 찾을 수 없어요. 직선으로 이어 보세요.')).toBeTruthy()
    expect(lastMap.route.start).not.toBeNull()
    expect(lastMap.route.mids).toHaveLength(0)
  })
})

describe('거리 패널', () => {
  it('1바퀴 거리, 바퀴 수, 총 거리를 보여 준다', async () => {
    setup()
    expect(lap()).toBe('0.00km')
    await tapMap([127, 37.5])
    fireEvent.click(screen.getByRole('button', { name: '직선' }))
    await tapMap([127, 37.51])
    expect(lap()).toBe('1.11km')
    expect(total()).toBe('1.11 km')
    fireEvent.click(screen.getByRole('button', { name: '바퀴 늘리기' }))
    fireEvent.click(screen.getByRole('button', { name: '바퀴 늘리기' }))
    expect(screen.getByText('3바퀴')).toBeTruthy()
    expect(total()).toBe('3.34 km')
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: '바퀴 줄이기' }))
    expect(screen.getByText('1바퀴')).toBeTruthy()
  })

  it('경로선이 생기면 되돌리기·출발점·저장을 쓸 수 있고, 지우면 처음으로 돌아간다', async () => {
    setup()
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    expect((screen.getByRole('button', { name: '저장' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: /되돌리기/ }))
    expect(lastMap.route.mids).toHaveLength(0)
    await tapMap([127, 37.52])
    fireEvent.click(screen.getByRole('button', { name: '지우기' }))
    expect(lastMap.route.start).toBeNull()
    expect(pinBtn('출발').getAttribute('aria-pressed')).toBe('true')
    expect(lap()).toBe('0.00km')
  })

  it('출발점으로 돌아오면 루프가 되고, 한 번 더 누르면 이미 돌아와 있다고 알린다', async () => {
    setup()
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    fireEvent.click(screen.getByRole('button', { name: /출발점/ }))
    await waitFor(() => expect(lastMap.route.end?.p).toEqual(lastMap.route.start))
    fireEvent.click(screen.getByRole('button', { name: /출발점/ }))
    expect(await screen.findByText('이미 출발점으로 돌아와 있어요.')).toBeTruthy()
  })
})

describe('위치 검색', () => {
  const place = (name: string, kind: '장소' | '주소' = '장소') => ({ kind, name, address: `${name} 주소`, point: [126.995, 37.51] })

  it('검색창이 비어 있으면 아무 일도 일어나지 않는다', () => {
    const fetchFn = vi.fn()
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('결과를 목록으로 보여 주고, 하나를 고르면 목록이 닫히고 지도가 그 위치로 옮겨지며 검색 위치가 표시된다', async () => {
    const fetchFn = vi.fn(async () => json({ results: [place('반포 한강공원'), place('서초구 반포동 115-5', '주소')] }))
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    fireEvent.change(screen.getByRole('searchbox', { name: '위치 검색' }), { target: { value: '반포한강공원' } })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    expect(await screen.findByText('반포 한강공원')).toBeTruthy()
    expect(screen.getByText('주소', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('반포 한강공원 주소')).toBeTruthy()
    expect(fetchFn).toHaveBeenCalledWith('/api/map/search?q=%EB%B0%98%ED%8F%AC%ED%95%9C%EA%B0%95%EA%B3%B5%EC%9B%90')

    fireEvent.click(screen.getByText('반포 한강공원'))
    expect(screen.queryByText('반포 한강공원 주소')).toBeNull()
    expect(lastMap.focus).toMatchObject({ p: [126.995, 37.51], zoom: 16 })
    expect(lastMap.searchMark).toEqual({ p: [126.995, 37.51], name: '반포 한강공원' })
    // 검색해도 핀은 자동으로 찍히지 않고, 거리에도 영향이 없다
    expect(lastMap.route.start).toBeNull()
    expect(lap()).toBe('0.00km')
  })

  it('이미 그리던 경로와 핀은 검색해도 그대로 남는다', async () => {
    const fetchFn = vi.fn(async () => json({ results: [place('잠수교')] }))
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    fireEvent.change(screen.getByRole('searchbox', { name: '위치 검색' }), { target: { value: '잠수교' } })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    fireEvent.click(await screen.findByText('잠수교'))
    expect(lastMap.route.mids).toHaveLength(1)
    expect(lastMap.segs).toHaveLength(1)
  })

  it('맞는 장소도 주소도 없으면 안내하고 지도는 움직이지 않는다', async () => {
    const fetchFn = vi.fn(async () => json({ results: [] }))
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    fireEvent.change(screen.getByRole('searchbox', { name: '위치 검색' }), { target: { value: '없는곳' } })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    expect(await screen.findByText('“없는곳”에 맞는 장소나 주소가 없어요. 이름이나 주소를 다시 확인해 주세요.')).toBeTruthy()
    expect(lastMap.focus ?? null).toBeNull()
  })

  it('검색할 수 없을 때는 지도를 끌어서 옮기라고 안내하고, 그리기는 그대로 된다', async () => {
    const fetchFn = vi.fn(async () => json({ error: 'unavailable' }, 503))
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    fireEvent.change(screen.getByRole('searchbox', { name: '위치 검색' }), { target: { value: '반포' } })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    expect(await screen.findByText('지금은 검색할 수 없어요. 지도를 끌어서 옮겨 주세요.')).toBeTruthy()
    await tapMap([127, 37.5])
    expect(lastMap.route.start).not.toBeNull()
  })

  it('목록 밖을 누르면 목록이 닫힌다', async () => {
    const fetchFn = vi.fn(async () => json({ results: [place('반포 한강공원')] }))
    setup({ fetchFn: fetchFn as unknown as typeof fetch })
    fireEvent.change(screen.getByRole('searchbox', { name: '위치 검색' }), { target: { value: '반포' } })
    fireEvent.click(screen.getByRole('button', { name: '검색' }))
    await screen.findByText('반포 한강공원 주소')
    fireEvent.pointerDown(document.body)
    expect(screen.queryByText('반포 한강공원 주소')).toBeNull()
  })
})

describe('저장', () => {
  const drawRoute = async () => {
    await tapMap([127, 37.5])
    await tapMap([127, 37.52])
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
  }

  it('이름이 비어 있으면 저장하지 않고 이유를 보여 준다', async () => {
    const { saveRoute } = setup()
    await drawRoute()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }))
    expect(await screen.findByText('경로 이름을 입력하세요.')).toBeTruthy()
    expect(saveRoute).not.toHaveBeenCalled()
  })

  it('비밀번호를 넣은 적 없으면 비밀번호를 받고, 틀리면 이유가 보이고 창이 남는다', async () => {
    const { saveRoute } = setup()
    saveRoute.mockResolvedValueOnce({ ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' })
    await drawRoute()
    fireEvent.change(screen.getByLabelText('경로 이름'), { target: { value: '한강 왕복' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'wrong' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }))
    expect(await screen.findByText('비밀번호가 맞지 않아요.')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(saveRoute.mock.calls[0][0].password).toBe('wrong')
  })

  it('이미 비밀번호를 넣은 브라우저에서는 비밀번호를 묻지 않는다', async () => {
    const { saveRoute } = setup({ unlocked: true })
    await drawRoute()
    expect(screen.queryByLabelText('비밀번호')).toBeNull()
    fireEvent.change(screen.getByLabelText('경로 이름'), { target: { value: '한강 왕복' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }))
    await waitFor(() => expect(saveRoute).toHaveBeenCalled())
    expect(saveRoute.mock.calls[0][0].password).toBeUndefined()
  })

  it('저장하면 안내와 함께 공유 링크 복사를 바로 누를 수 있다', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const { saveRoute } = setup()
    await drawRoute()
    fireEvent.change(screen.getByLabelText('경로 이름'), { target: { value: '한강 왕복' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'pw' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }))
    expect(await screen.findByText('저장했어요.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    const payload = saveRoute.mock.calls[0][0].payload as { name: string; segs: unknown[]; overwriteId?: string }
    expect(payload.name).toBe('한강 왕복')
    expect(payload.segs).toHaveLength(1)
    expect(payload.overwriteId).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: '공유 링크 복사' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${location.origin}/map/r/${'A'.repeat(22)}`))
    expect(await screen.findByText('공유 링크를 복사했어요.')).toBeTruthy()
  })
})

describe('불러온 경로', () => {
  const loaded: LoadedRoute = {
    id: 'B'.repeat(22),
    name: '솔내천 아침',
    snap: {
      route: { start: [127, 37.5], mids: [], end: { p: [127, 37.52], mode: 'path' } },
      segs: [{ mode: 'path', pts: [[127, 37.5], [127, 37.52]] }],
    },
  }

  it('핀과 경로선을 그대로 복원하고, 불러온 경로 이름과 거리를 보여 주며 1바퀴로 시작한다', () => {
    setup({ loaded, unlocked: true })
    expect(screen.getByText('불러온 경로: 솔내천 아침')).toBeTruthy()
    expect(lastMap.route).toEqual(loaded.snap.route)
    expect(lastMap.segs).toBe(loaded.snap.segs)
    expect(lap()).toBe('2.22km')
    expect(screen.getByText('1바퀴')).toBeTruthy()
  })

  it('저장할 때 덮어쓰기가 기본이고, 새 경로로 저장을 고를 수 있다', async () => {
    const { saveRoute } = setup({ loaded, unlocked: true })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    const dialog = screen.getByRole('dialog')
    expect((within(dialog).getByLabelText('불러온 경로에 덮어쓰기') as HTMLInputElement).checked).toBe(true)
    expect((within(dialog).getByLabelText('경로 이름') as HTMLInputElement).value).toBe('솔내천 아침')
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }))
    await waitFor(() => expect(saveRoute).toHaveBeenCalledTimes(1))
    expect((saveRoute.mock.calls[0][0].payload as { overwriteId?: string }).overwriteId).toBe('B'.repeat(22))
    expect(await screen.findByText('저장했어요.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    fireEvent.click(screen.getByLabelText('새 경로로 저장'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }))
    await waitFor(() => expect(saveRoute).toHaveBeenCalledTimes(2))
    expect((saveRoute.mock.calls[1][0].payload as { overwriteId?: string }).overwriteId).toBeUndefined()
  })

  it('지우면 불러온 경로 표시도 없어진다', () => {
    setup({ loaded, unlocked: true })
    fireEvent.click(screen.getByRole('button', { name: '지우기' }))
    expect(screen.queryByText(/불러온 경로:/)).toBeNull()
  })
})
