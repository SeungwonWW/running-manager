import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { AppNav } from '@/components/app-nav'
import { UNLOCK_COOKIE } from '@/lib/auth'
import { getRouteStore } from '@/lib/db/client'
import { MAP_ENABLED } from '@/lib/features'
import { listRoutesFor } from '@/lib/map/service'
import { deleteRouteAction, unlockAction } from '../actions'
import { MapNav } from '../map-nav'
import { PasswordGate } from './password-gate'
import { RouteList } from './route-list'

export const metadata = { title: '내 경로 · 러닝 매니저' }

export default function RoutesPage() {
  return (
    <>
      <AppNav current="map" mapEnabled={MAP_ENABLED} />
      <MapNav current="routes" />
      <Suspense fallback={<p className="mx-auto w-full max-w-5xl px-4 py-10 text-sm text-muted">내 경로를 불러오는 중이에요…</p>}>
        <MyRoutes />
      </Suspense>
    </>
  )
}

async function MyRoutes() {
  await connection()
  const cookieStore = await cookies()
  const list = await listRoutesFor({
    routes: getRouteStore(),
    expectedPassword: process.env.APP_PASSWORD,
    cookieToken: cookieStore.get(UNLOCK_COOKIE)?.value,
  })
  if (!list) return <PasswordGate unlock={unlockAction} />
  return <RouteList routes={list.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }))} deleteRoute={deleteRouteAction} />
}
