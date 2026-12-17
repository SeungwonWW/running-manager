import { connection } from 'next/server'
import { Suspense } from 'react'
import { getRouteStore } from '@/lib/db/client'
import { formatKm } from '@/lib/map/geo'
import { sharedRoute } from '@/lib/map/service'
import { SharedMap } from './shared-map'

// 공유 링크는 주인이 그린 경로를 보여 주는 화면이라, 검색 결과에 나오지 않게 한다.
export const metadata = { title: '공유받은 경로 · 러닝 매니저', robots: { index: false, follow: false } }

export default function SharedPage({ params }: PageProps<'/map/r/[id]'>) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-5xl px-4 py-10 text-sm text-muted">경로를 불러오는 중이에요…</p>}>
      <Shared params={params} />
    </Suspense>
  )
}

async function Shared({ params }: { params: PageProps<'/map/r/[id]'>['params'] }) {
  await connection()
  const { id } = await params
  const r = await sharedRoute(getRouteStore(), id)
  if (!r) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16 text-center">
        <div aria-hidden className="mb-2 text-4xl">🏳️</div>
        <b>이 경로는 더 이상 볼 수 없어요</b>
        <p className="mt-2 text-[13px] text-muted">공유한 사람이 경로를 삭제했어요.</p>
      </div>
    )
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10">
      <div className="mb-3 mt-4 overflow-hidden rounded-2xl bg-ink text-white shadow-sm">
        <div aria-hidden className="pace-line h-px" />
        <div className="px-5 py-4">
          <p className="m-0 text-[11px] font-bold uppercase tracking-[0.18em] text-accent">🏃 Shared Route</p>
          <h1 className="mb-0 mt-0.5 text-xl font-extrabold tracking-tight sm:text-2xl">{r.name}</h1>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <div className="rounded-xl bg-white/10 px-3.5 py-2">
              <b className="block text-[22px] font-black tabular-nums">{formatKm(r.distanceM)} km</b>
              <span className="text-xs text-white/70">1바퀴 거리</span>
            </div>
            <div className="rounded-xl bg-white/10 px-3.5 py-2">
              <b className="block text-[22px] font-black">{r.loop ? '같은 곳 (루프)' : '다른 곳 (편도)'}</b>
              <span className="text-xs text-white/70">출발 · 도착</span>
            </div>
          </div>
        </div>
      </div>
      <SharedMap route={r.route} segs={r.segs} />
      <p className="mt-2.5 text-xs text-muted">러너용 지도로 그린 경로예요. 링크로 보기만 할 수 있어요.</p>
    </div>
  )
}
