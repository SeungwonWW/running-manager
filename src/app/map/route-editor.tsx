'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent } from 'react'
import { NaverRunMap } from '@/components/map/naver-map'
import type { MapFocus, MapViewProps, SearchMark } from '@/components/map/types'
import {
  canSelect, clearRoute, closeLoop, initialEditor, lapDistanceM, loadRoute, placePin, selectPinType, setMode, stepLaps, undo,
  type EditorState, type Mode, type PinType, type Router, type Snapshot,
} from '@/lib/map/editor'
import { formatKm, type LngLat } from '@/lib/map/geo'
import { createClientRouter } from '@/lib/map/routing'
import type { Place } from '@/lib/map/search'
import type { SaveResult } from '@/lib/map/service'

export type LoadedRoute = { id: string; name: string; snap: Snapshot }

type Props = {
  loaded?: LoadedRoute | null
  unlocked: boolean
  saveRoute: (input: { payload: unknown; password?: string }) => Promise<SaveResult>
  /** 시험에서 지도·경로 서버를 바꿔 끼우는 자리. 기본은 네이버 지도와 이 서비스의 서버. */
  MapView?: ComponentType<MapViewProps>
  router?: Router
  fetchFn?: typeof fetch
}

type Toast = { msg: string; action?: { label: string; run: () => void } }
type Found = { status: 'list'; items: Place[] } | { status: 'empty'; query: string } | { status: 'unavailable' }

const PIN_LABEL: Record<PinType, string> = { start: '출발', mid: '중간', end: '도착' }
const PIN_DOT: Record<PinType, string> = { start: 'bg-[#2e7d32]', mid: 'border-2 border-[#ff5722] bg-white', end: 'bg-[#e53935]' }
const SEARCH_ZOOM = 16
const btn = 'rounded-xl border border-line bg-surface px-2.5 py-2.5 text-[13px] font-medium text-foreground hover:border-primary/50 hover:bg-primary-soft disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-surface md:py-2'
const primary = 'rounded-xl border border-primary bg-primary px-2.5 py-2.5 text-[13px] font-bold text-white shadow-[0_4px_12px_-4px_rgba(255,87,34,0.6)] hover:bg-primary-strong disabled:opacity-40 disabled:shadow-none md:py-2'

export function RouteEditor({ loaded, unlocked: unlockedAtStart, saveRoute, MapView = NaverRunMap, router, fetchFn }: Props) {
  const [editor, setEditor] = useState<EditorState>(() => (loaded ? loadRoute(loaded.snap) : initialEditor()))
  const [loadedInfo, setLoadedInfo] = useState<{ id: string; name: string } | null>(loaded ? { id: loaded.id, name: loaded.name } : null)
  const [busy, setBusy] = useState(false)
  const [bike, setBike] = useState(true)
  const [focus, setFocus] = useState<MapFocus | null>(null)
  const [searchMark, setSearchMark] = useState<SearchMark | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)
  const [saving, setSaving] = useState(false)
  const [unlocked, setUnlocked] = useState(unlockedAtStart)
  const focusN = useRef(0)
  const searchBox = useRef<HTMLDivElement>(null)
  const doFetch = fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const routerImpl = useMemo(() => router ?? createClientRouter(doFetch), [router]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.action ? 6000 : 2600)
    return () => clearTimeout(t)
  }, [toast])

  // 검색 결과 목록 밖을 누르면 닫는다.
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!searchBox.current?.contains(e.target as Node)) setFound(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const hasLine = editor.segs.length > 0
  const lapM = lapDistanceM(editor)
  const goTo = (p: LngLat) => setFocus({ p, zoom: SEARCH_ZOOM, n: ++focusN.current })

  async function guarded(run: () => Promise<{ ok: boolean; reason?: string; state: EditorState; already?: boolean }>) {
    if (busy) return
    setBusy(true)
    try {
      const r = await run()
      if (r.already) setToast({ msg: '이미 출발점으로 돌아와 있어요.' })
      else if (!r.ok) setToast({ msg: '이 위치까지 이어지는 길을 찾지 못했어요. 직선으로 이어 보세요.' })
      setEditor(r.state)
    } catch {
      setToast({ msg: '지금은 길을 찾을 수 없어요. 직선으로 이어 보세요.' })
    } finally {
      setBusy(false)
    }
  }

  const tap = (p: LngLat) => void guarded(() => placePin(editor, p, routerImpl))

  async function search(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    try {
      const res = await doFetch(`/api/map/search?q=${encodeURIComponent(q)}`)
      if (!res.ok) return setFound({ status: 'unavailable' })
      const { results } = (await res.json()) as { results: Place[] }
      setFound(results.length ? { status: 'list', items: results } : { status: 'empty', query: q })
    } catch {
      setFound({ status: 'unavailable' })
    }
  }

  function pick(place: Place) {
    setFound(null)
    setQuery(place.name)
    setSearchMark({ p: place.point, name: place.name })
    goTo(place.point)
  }

  function locate() {
    if (!navigator.geolocation) return setToast({ msg: '이 브라우저에서는 현재 위치를 쓸 수 없어요.' })
    navigator.geolocation.getCurrentPosition(
      (pos) => goTo([pos.coords.longitude, pos.coords.latitude]),
      () => setToast({ msg: '위치 권한이 없어 현재 위치를 쓸 수 없어요.' }),
    )
  }

  async function copyLink(id: string) {
    const url = `${location.origin}/map/r/${id}`
    try {
      await navigator.clipboard.writeText(url)
      setToast({ msg: '공유 링크를 복사했어요.' })
    } catch {
      setToast({ msg: `복사하지 못했어요. 이 링크를 직접 복사하세요: ${url}` })
    }
  }

  async function submitSave(name: string, password: string | undefined, overwrite: boolean): Promise<string | null> {
    setSaving(true)
    try {
      const r = await saveRoute({
        payload: { name, route: editor.route, segs: editor.segs, overwriteId: overwrite && loadedInfo ? loadedInfo.id : undefined },
        password,
      })
      if (!r.ok) return r.message
      setUnlocked(true)
      setLoadedInfo({ id: r.id, name })
      setToast({
        msg: r.notice ?? (r.overwritten ? '덮어썼어요. 공유 링크는 그대로예요.' : '저장했어요.'),
        action: { label: '공유 링크 복사', run: () => void copyLink(r.id) },
      })
      return null
    } catch {
      return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
    } finally {
      setSaving(false)
    }
  }

  const hint =
    busy ? '길을 찾는 중이에요…'
    : editor.pinType === 'start' ? (editor.route.start ? '누른 곳으로 출발 핀을 옮겨요.' : '지도를 눌러 출발 핀을 찍으세요.')
    : editor.pinType === 'end' ? (editor.route.end ? '누른 곳으로 도착 핀을 옮겨요.' : '지도를 눌러 도착 핀을 찍으세요.')
    : `누른 곳에 중간 핀 ${editor.route.mids.length + 1}을 추가해요.` + (editor.mode === 'line' ? ' (직선으로 이어요)' : '')

  const [dialog, setDialog] = useState(false)

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10">
      <div ref={searchBox} className="relative mb-2.5 md:max-w-[calc(100%-312px)]">
        <form role="search" onSubmit={search} className="flex gap-1.5">
          <input
            type="search"
            aria-label="위치 검색"
            placeholder="장소 이름이나 주소로 찾기 (예: 반포한강공원)"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button type="submit" className={`${primary} px-4`}>검색</button>
        </form>
        {found && (
          <div className="absolute inset-x-0 top-[calc(100%+4px)] z-30 animate-pop overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
            {found.status === 'list' &&
              found.items.map((p, i) => (
                <button key={i} type="button" onClick={() => pick(p)} className="block w-full border-0 px-3 py-2.5 text-left hover:bg-primary-soft [&+button]:border-t [&+button]:border-line">
                  <div className="text-sm font-semibold">
                    <span className="mr-1.5 inline-block rounded-full bg-primary-soft px-1.5 text-[11px] font-semibold text-primary-strong">{p.kind}</span>
                    {p.name}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">{p.address}</div>
                </button>
              ))}
            {found.status === 'empty' && <p className="p-3 text-[13px] text-muted">“{found.query}”에 맞는 장소나 주소가 없어요. 이름이나 주소를 다시 확인해 주세요.</p>}
            {found.status === 'unavailable' && <p className="p-3 text-[13px] text-muted">지금은 검색할 수 없어요. 지도를 끌어서 옮겨 주세요.</p>}
          </div>
        )}
      </div>

      <div className="grid items-start gap-3 md:grid-cols-[1fr_300px]">
        <MapView route={editor.route} segs={editor.segs} searchMark={searchMark} bike={bike} onTap={tap} focus={focus}>
          <div role="group" aria-label="찍을 핀" className="absolute left-2.5 top-2.5 z-10 flex gap-0.5 overflow-hidden rounded-xl bg-white p-1 shadow-md">
            {(['start', 'mid', 'end'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={editor.pinType === t}
                disabled={!canSelect(editor, t)}
                onClick={() => setEditor(selectPinType(editor, t))}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-[13px] disabled:opacity-35 rounded-lg md:py-1.5 md:text-xs ${editor.pinType === t ? 'bg-ink font-semibold text-white' : 'text-foreground hover:bg-background'}`}
              >
                <i className={`inline-block size-2.5 rounded-full ${PIN_DOT[t]}`} />
                {PIN_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="absolute right-2.5 top-2.5 z-10 flex flex-col gap-1.5">
            <button type="button" aria-pressed={bike} onClick={() => setBike(!bike)} className={`rounded-xl border px-2.5 py-2 text-xs font-medium shadow-md ${bike ? 'border-[#2e7d32] bg-[#2e7d32] text-white' : 'border-white bg-white'}`}>🚲 자전거도로</button>
            <button type="button" onClick={locate} className="rounded-xl border border-white bg-white px-2.5 py-2 text-xs font-medium shadow-md hover:text-primary">◎ 내 위치</button>
          </div>
          <p className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-70px)] rounded-xl border-l-4 border-primary bg-white/95 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-md">{hint}</p>
        </MapView>

        <aside className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <div className="relative bg-ink px-4 pb-4 pt-3.5 text-white">
            <span aria-hidden className="pointer-events-none absolute -right-1 -top-2 select-none text-6xl opacity-20">👟</span>
          {loadedInfo && <div className="relative mb-2.5 w-fit max-w-full truncate rounded-full bg-white/15 px-2.5 py-1 text-xs">불러온 경로: {loadedInfo.name}</div>}
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">1바퀴 거리</div>
            <div className="text-[34px] font-black leading-tight tracking-tight tabular-nums md:text-[42px]" data-testid="lap-distance">{formatKm(lapM)}<small className="ml-1 text-[15px] font-semibold text-white/70">km</small></div>
          </div>
          <div className="p-4">
          <div className="mt-2 flex items-center justify-between gap-2 md:mt-3">
            <span className="text-xs text-muted">바퀴 수</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-background p-1">
              <button type="button" aria-label="바퀴 줄이기" onClick={() => setEditor(stepLaps(editor, -1))} className="size-8 rounded-full bg-surface text-base shadow-sm hover:text-primary">−</button>
              <span className="min-w-12 text-center text-sm font-bold">{editor.laps}바퀴</span>
              <button type="button" aria-label="바퀴 늘리기" onClick={() => setEditor(stepLaps(editor, 1))} className="size-8 rounded-full bg-surface text-base shadow-sm hover:text-primary">＋</button>
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 md:mt-3">
            <span className="text-xs text-muted">총 거리</span>
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm font-extrabold text-ink tabular-nums" data-testid="total-distance">{formatKm(lapM * editor.laps)} km</span>
          </div>
          <div className="mt-3.5 text-xs text-muted">다음 구간 잇는 방식</div>
          <div role="group" aria-label="다음 구간 잇는 방식" className="mt-1.5 flex gap-1 rounded-xl bg-background p-1">
            {([['path', '러닝길 따라'], ['line', '직선']] as [Mode, string][]).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={editor.mode === m} onClick={() => setEditor(setMode(editor, m))} className={`flex-1 rounded-lg py-2 text-sm md:text-[13px] ${editor.mode === m ? 'bg-ink font-semibold text-white shadow-sm' : 'text-foreground hover:bg-surface'}`}>{label}</button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5 md:grid-cols-2">
            <button type="button" className={btn} disabled={!editor.history.length || busy} onClick={() => setEditor(undo(editor))}>↶ 되돌리기</button>
            <button type="button" className={btn} disabled={!hasLine || busy} onClick={() => void guarded(() => closeLoop(editor, routerImpl))}>⟲ 출발점</button>
            <button type="button" className={`${btn} text-[#c62828]`} disabled={!editor.route.start || busy} onClick={() => { setEditor(clearRoute(editor)); setLoadedInfo(null) }}>지우기</button>
            <button type="button" className={primary} disabled={!hasLine || busy} onClick={() => setDialog(true)}>저장</button>
          </div>
          </div>
        </aside>
      </div>

      {dialog && (
        <SaveDialog
          loadedName={loadedInfo?.name}
          canOverwrite={!!loadedInfo}
          unlocked={unlocked}
          saving={saving}
          onCancel={() => setDialog(false)}
          onSubmit={async (name, password, overwrite) => {
            const err = await submitSave(name, password, overwrite)
            if (!err) setDialog(false)
            return err
          }}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-md -translate-x-1/2 items-center gap-2.5 animate-pop rounded-xl border-l-4 border-accent bg-ink px-4 py-2.5 text-[13px] text-white shadow-xl md:w-auto">
          <span className="min-w-0 break-words">{toast.msg}</span>
          {toast.action && (
            <button type="button" onClick={() => { const a = toast.action!; setToast(null); a.run() }} className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-ink">{toast.action.label}</button>
          )}
        </div>
      )}
      <p className="mt-3 text-center text-xs text-muted">
        <Link href="/map/routes" className="font-semibold text-primary underline-offset-2 hover:underline">내 경로</Link>에서 저장한 경로를 다시 불러와 고치거나 공유할 수 있어요.
      </p>
    </div>
  )
}

function SaveDialog(props: {
  loadedName?: string
  canOverwrite: boolean
  unlocked: boolean
  saving: boolean
  onCancel: () => void
  onSubmit: (name: string, password: string | undefined, overwrite: boolean) => Promise<string | null>
}) {
  const [name, setName] = useState(props.loadedName ?? '')
  const [password, setPassword] = useState('')
  const [overwrite, setOverwrite] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('경로 이름을 입력하세요.')
    setError(await props.onSubmit(name, props.unlocked ? undefined : password, props.canOverwrite && overwrite))
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/50 backdrop-blur-[2px]">
      <form role="dialog" aria-modal="true" aria-labelledby="save-title" onSubmit={submit} className="w-[min(360px,92%)] animate-pop rounded-2xl bg-surface p-5 shadow-2xl">
        <h3 id="save-title" className="m-0 mb-1.5 text-base font-semibold">경로 저장</h3>
        <p className="m-0 mb-2.5 text-[13px] text-muted">저장하면 내 경로에서 다시 불러오고 공유 링크를 만들 수 있어요.</p>
        {props.canOverwrite && (
          <div className="mt-2.5 flex flex-col gap-1.5 text-[13px]">
            <label><input type="radio" name="save-mode" checked={overwrite} onChange={() => setOverwrite(true)} /> 불러온 경로에 덮어쓰기</label>
            <label><input type="radio" name="save-mode" checked={!overwrite} onChange={() => setOverwrite(false)} /> 새 경로로 저장</label>
          </div>
        )}
        <label htmlFor="route-name" className="mb-1 mt-2.5 block text-xs text-muted">경로 이름</label>
        <input id="route-name" value={name} maxLength={40} placeholder="예: 여의도–반포 한강 왕복" onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-line px-3 py-2.5 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" autoFocus />
        {!props.unlocked && (
          <>
            <label htmlFor="route-password" className="mb-1 mt-2.5 block text-xs text-muted">비밀번호</label>
            <input id="route-password" type="password" value={password} placeholder="비밀번호" autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-line px-3 py-2.5 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
          </>
        )}
        {error && <p role="alert" className="mt-1.5 text-xs text-[#c62828]">{error}</p>}
        <div className="mt-3.5 flex justify-end gap-2">
          <button type="button" className={btn} onClick={props.onCancel}>취소</button>
          <button type="submit" className={primary} disabled={props.saving}>저장</button>
        </div>
      </form>
    </div>
  )
}
