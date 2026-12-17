import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { AppNav } from '@/components/app-nav'
import { UNLOCK_COOKIE, isUnlockToken } from '@/lib/auth'
import { getRouteStore } from '@/lib/db/client'
import { MAP_ENABLED } from '@/lib/features'
import { getRouteFor } from '@/lib/map/service'
import { saveRouteAction } from './actions'
import { MapNav } from './map-nav'
import { RouteEditor, type LoadedRoute } from './route-editor'

export const metadata = { title: '러너용 지도 · 러닝 매니저' }

export default function MapPage({ searchParams }: PageProps<'/map'>) {
  return (
    <>
      <AppNav current="map" mapEnabled={MAP_ENABLED} />
      <MapNav current="draw" />
      <Suspense fallback={<p className="mx-auto w-full max-w-5xl px-4 py-10 text-sm text-muted">지도를 준비하는 중이에요…</p>}>
        <Draw searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Draw({ searchParams }: { searchParams: PageProps<'/map'>['searchParams'] }) {
  await connection()
  const [sp, cookieStore] = await Promise.all([searchParams, cookies()])
  const cookieToken = cookieStore.get(UNLOCK_COOKIE)?.value
  const expectedPassword = process.env.APP_PASSWORD
  const unlocked = isUnlockToken(cookieToken, expectedPassword)

  // 내 경로에서 불러오기: 비밀번호를 넣은 브라우저만 저장한 경로를 연다.
  let loaded: LoadedRoute | null = null
  if (typeof sp.load === 'string') {
    const r = await getRouteFor({ routes: getRouteStore(), expectedPassword, cookieToken, id: sp.load })
    if (r && r !== 'locked') loaded = { id: r.id, name: r.name, snap: { route: r.route, segs: r.segs } }
  }
  return <RouteEditor key={loaded?.id ?? 'new'} loaded={loaded} unlocked={unlocked} saveRoute={saveRouteAction} />
}
