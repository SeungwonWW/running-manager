import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { AppNav } from '@/components/app-nav'
import { UNLOCK_COOKIE, isUnlockToken } from '@/lib/auth'
import { getStore } from '@/lib/db/client'
import { MAP_ENABLED } from '@/lib/features'
import { kstDate } from '@/lib/kst'
import { refreshStatus } from '@/lib/races/status'
import { setFavoriteAction } from './actions'
import { RaceBoard } from './race-board'

export const metadata = { title: '전국 러닝 대회 · 러닝 매니저' }

export default function RacesPage() {
  return (
    <>
      <AppNav current="races" mapEnabled={MAP_ENABLED} />
      <Suspense fallback={<p className="mx-auto w-full max-w-4xl px-4 py-10 text-sm text-muted">대회 목록을 불러오는 중이에요…</p>}>
        <Races />
      </Suspense>
    </>
  )
}

async function Races() {
  await connection()
  const store = getStore()
  const now = new Date()
  const [races, favorites, runs, cookieStore] = await Promise.all([
    store.listRaces(),
    store.listFavorites(),
    store.latestRuns(),
    cookies(),
  ])
  const favoriteNos = new Set(favorites.map((f) => f.raceNo))
  const status = refreshStatus({ ...runs, now })

  return (
    <RaceBoard
      races={races.map((r) => ({ ...r, favorite: favoriteNos.has(r.no) }))}
      today={kstDate(now)}
      updatedAt={status.updatedAt}
      banner={status.banner}
      unlocked={isUnlockToken(cookieStore.get(UNLOCK_COOKIE)?.value, process.env.APP_PASSWORD)}
      setFavorite={setFavoriteAction}
    />
  )
}
