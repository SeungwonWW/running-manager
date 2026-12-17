'use client'

import { useEffect, useRef, useState } from 'react'
import { isLoop } from '@/lib/map/editor'
import type { LngLat } from '@/lib/map/geo'
import type { MapViewProps } from './types'

/* 네이버 지도 JavaScript API v3에서 쓰는 부분만 적은 최소 타입. https://navermaps.github.io/maps.js.ncp/docs/ */
type NLatLng = { lat(): number; lng(): number }
type NOverlay = { setMap(map: NMap | null): void }
type NMap = {
  setCenter(c: NLatLng): void
  setZoom(z: number, effect?: boolean): void
  getZoom(): number
  fitBounds(b: unknown, margin?: { top: number; right: number; bottom: number; left: number }): void
  destroy(): void
}
type NaverMaps = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => NMap
  LatLng: new (lat: number, lng: number) => NLatLng
  LatLngBounds: new (sw: NLatLng, ne: NLatLng) => unknown
  Polyline: new (opts: Record<string, unknown>) => NOverlay
  Marker: new (opts: Record<string, unknown>) => NOverlay
  BicycleLayer: new () => NOverlay
  Event: { addListener(target: unknown, name: string, fn: (e: { coord: NLatLng }) => void): unknown; removeListener(l: unknown): void }
}
declare global {
  interface Window {
    naver?: { maps: NaverMaps }
    navermap_authFailure?: () => void
  }
}

const MAP_CENTER: LngLat = [126.97, 37.52] // 한강 여의도~반포 일대
const SCRIPT_ID = 'naver-maps-sdk'

let sdk: Promise<NaverMaps> | undefined

/** 네이버 지도 SDK를 한 번만 불러온다. 클라이언트 ID는 공개 값이다. */
function loadSdk(): Promise<NaverMaps> {
  if (window.naver?.maps) return Promise.resolve(window.naver.maps)
  sdk ??= new Promise<NaverMaps>((resolve, reject) => {
    const id = process.env.NEXT_PUBLIC_NCP_MAPS_CLIENT_ID
    if (!id) return reject(new Error('지도 키가 설정되지 않았어요.'))
    window.navermap_authFailure = () => reject(new Error('지도 인증에 실패했어요. 서비스 URL 등록을 확인해 주세요.'))
    const s = document.createElement('script')
    s.id = SCRIPT_ID
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(id)}`
    s.async = true
    s.onload = () => (window.naver?.maps ? resolve(window.naver.maps) : reject(new Error('지도를 불러오지 못했어요.')))
    s.onerror = () => reject(new Error('지도를 불러오지 못했어요.'))
    document.head.append(s)
  }).catch((e) => {
    sdk = undefined
    document.getElementById(SCRIPT_ID)?.remove()
    throw e
  })
  return sdk
}

const PIN_SIZE = 28

function el(tag: string, css: string, text?: string): HTMLElement {
  const e = document.createElement(tag)
  e.style.cssText = css
  if (text !== undefined) e.textContent = text
  return e
}

/** 핀 모양: 출발 초록, 도착 빨강, 루프 보라, 중간은 흰 바탕에 주황 번호. */
function pinIcon(kind: 'start' | 'end' | 'loop' | 'mid', label: string) {
  const color = { start: '#2e7d32', end: '#e53935', loop: '#6a1b9a', mid: '#fff' }[kind]
  const text = kind === 'mid' ? '#ff5722' : '#fff'
  const ring = kind === 'mid' ? '#ff5722' : '#fff'
  const size = kind === 'mid' ? 24 : PIN_SIZE
  const content = el(
    'div',
    `width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2.5px solid ${ring};color:${text};display:flex;align-items:center;justify-content:center;font:700 10px system-ui;box-shadow:0 1px 3px rgba(0,0,0,.35)`,
    label,
  )
  return { content, anchor: { x: size / 2, y: size / 2 } }
}

/** 검색 위치 표시: 핀과 다르게 파란 점과 이름. 이름은 글자로만 넣는다. */
function searchIcon(name: string) {
  const wrap = el('div', 'display:flex;flex-direction:column;align-items:center;gap:2px;transform:translate(-50%,-100%)')
  wrap.append(
    el('div', 'background:#fff;border:1px solid #1e88e5;color:#1e88e5;border-radius:6px;padding:2px 6px;font:600 12px system-ui;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.2)', name),
    el('div', 'width:14px;height:14px;border-radius:50%;background:#1e88e5;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35)'),
  )
  return { content: wrap, anchor: { x: 0, y: 0 } }
}

export function NaverRunMap({ route, segs, searchMark, bike = true, onTap, focus, fit, children }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null)
  const [maps, setMaps] = useState<NaverMaps | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mapRef = useRef<NMap | null>(null)
  const bikeRef = useRef<NOverlay | null>(null)
  const drawn = useRef<NOverlay[]>([])
  const tapRef = useRef(onTap)
  useEffect(() => {
    tapRef.current = onTap
  })

  useEffect(() => {
    let dead = false
    loadSdk().then(
      (m) => !dead && setMaps(m),
      (e: Error) => !dead && setError(e.message),
    )
    return () => {
      dead = true
    }
  }, [])

  // 지도 만들기(한 번)
  useEffect(() => {
    if (!maps || !box.current) return
    const map = new maps.Map(box.current, {
      center: new maps.LatLng(MAP_CENTER[1], MAP_CENTER[0]),
      zoom: 13,
      zoomControl: false,
      scaleControl: true,
      mapDataControl: false,
    })
    mapRef.current = map
    const bikeLayer = new maps.BicycleLayer()
    bikeRef.current = bikeLayer
    const listener = maps.Event.addListener(map, 'click', (e) => tapRef.current?.([e.coord.lng(), e.coord.lat()]))
    return () => {
      maps.Event.removeListener(listener)
      drawn.current.forEach((o) => o.setMap(null))
      drawn.current = []
      map.destroy()
      mapRef.current = null
      bikeRef.current = null
    }
  }, [maps])

  useEffect(() => {
    if (mapRef.current) bikeRef.current?.setMap(bike ? mapRef.current : null)
  }, [maps, bike])

  // 경로선과 핀 그리기
  useEffect(() => {
    const map = mapRef.current
    if (!maps || !map) return
    drawn.current.forEach((o) => o.setMap(null))
    const out: NOverlay[] = []
    const ll = (p: LngLat) => new maps.LatLng(p[1], p[0])
    for (const s of segs) {
      const path = s.pts.map(ll)
      out.push(new maps.Polyline({ map, path, strokeColor: '#fff', strokeWeight: 8, strokeLineCap: 'round', strokeLineJoin: 'round', zIndex: 1 }))
      out.push(
        new maps.Polyline({
          map,
          path,
          strokeColor: '#ff5722',
          strokeWeight: 5,
          strokeStyle: s.mode === 'line' ? 'shortdash' : 'solid',
          strokeLineCap: 'round',
          strokeLineJoin: 'round',
          zIndex: 2,
        }),
      )
    }
    const marker = (p: LngLat, icon: ReturnType<typeof pinIcon>, z: number) => out.push(new maps.Marker({ map, position: ll(p), icon, zIndex: z, clickable: false }))
    if (route.start) {
      route.mids.forEach((m, i) => marker(m.p, pinIcon('mid', String(i + 1)), 3))
      if (isLoop(route)) marker(route.start, pinIcon('loop', '출·도'), 5)
      else {
        if (route.end) marker(route.end.p, pinIcon('end', '도착'), 4)
        marker(route.start, pinIcon('start', '출발'), 5)
      }
    }
    if (searchMark) out.push(new maps.Marker({ map, position: ll(searchMark.p), icon: searchIcon(searchMark.name), zIndex: 6, clickable: false }))
    drawn.current = out
  }, [maps, route, segs, searchMark])

  useEffect(() => {
    if (!maps || !mapRef.current || !fit) return
    const pts = segs.flatMap((s) => s.pts)
    if (!pts.length) return
    const lngs = pts.map((p) => p[0])
    const lats = pts.map((p) => p[1])
    mapRef.current.fitBounds(
      new maps.LatLngBounds(new maps.LatLng(Math.min(...lats), Math.min(...lngs)), new maps.LatLng(Math.max(...lats), Math.max(...lngs))),
      { top: 40, right: 40, bottom: 40, left: 40 },
    )
  }, [maps, segs, fit])

  useEffect(() => {
    if (!maps || !mapRef.current || !focus) return
    mapRef.current.setCenter(new maps.LatLng(focus.p[1], focus.p[0]))
    mapRef.current.setZoom(focus.zoom)
  }, [maps, focus])

  const zoom = (d: number) => mapRef.current?.setZoom(mapRef.current.getZoom() + d, true)

  return (
    <div>
      <div className="relative h-[52vh] min-h-[320px] overflow-hidden rounded-xl border border-line bg-[#eef0ea] md:h-[560px]">
        {/* 네이버 SDK가 지도 컨테이너의 position을 바꾸므로, 크기는 바깥 래퍼가 정한다. */}
        <div className="absolute inset-0">
          <div ref={box} className="h-full w-full touch-none" aria-label="지도" />
        </div>
        {error ? (
          <p role="alert" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            {error}
          </p>
        ) : !maps ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">지도를 불러오는 중이에요…</p>
        ) : null}
        {children}
        <div className="absolute bottom-10 right-2.5 z-10 flex flex-col overflow-hidden rounded-lg border border-line bg-white shadow-sm">
          <button type="button" aria-label="확대" onClick={() => zoom(1)} className="h-10 w-10 text-lg text-foreground md:h-9 md:w-9">＋</button>
          <button type="button" aria-label="축소" onClick={() => zoom(-1)} className="h-10 w-10 border-t border-line text-lg text-foreground md:h-9 md:w-9">−</button>
        </div>
      </div>
      <p className="mt-1 text-right text-[11px] text-muted">지도 © NAVER · 경로 © OpenStreetMap</p>
    </div>
  )
}
