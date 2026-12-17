'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { kstDate } from '@/lib/kst'
import { formatKm } from '@/lib/map/geo'
import type { deleteRouteAction } from '../actions'

export type RouteCard = { id: string; name: string; distanceM: number; loop: boolean; updatedAt: string; thumb: string }

const btn = 'rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-foreground no-underline'

export function RouteList({ routes, deleteRoute }: { routes: RouteCard[]; deleteRoute: typeof deleteRouteAction }) {
  const router = useRouter()
  const [confirm, setConfirm] = useState<RouteCard | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(t)
  }, [toast])

  async function copyLink(id: string) {
    const url = `${location.origin}/map/r/${id}`
    try {
      await navigator.clipboard.writeText(url)
      setToast('공유 링크를 복사했어요.')
    } catch {
      setToast(`복사하지 못했어요. 이 링크를 직접 복사하세요: ${url}`)
    }
  }

  async function remove(r: RouteCard) {
    setConfirm(null)
    try {
      const res = await deleteRoute(r.id)
      setToast(res === 'deleted' ? `“${r.name}”을(를) 삭제했어요.` : '삭제하지 못했어요. 비밀번호를 다시 확인해 주세요.')
      router.refresh()
    } catch {
      setToast('삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    }
  }

  if (!routes.length) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-12 text-center text-sm text-muted">
        저장한 경로가 없어요.<br />
        <Link href="/map" className="underline">경로 그리기</Link>에서 경로를 그리고 저장해 보세요.
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10">
      <p className="mb-2 text-xs text-muted">저장한 경로 {routes.length}개</p>
      {routes.map((r) => (
        <article key={r.id} className="mb-2 grid grid-cols-[96px_1fr] gap-3 rounded-xl border border-line bg-surface p-2.5">
          <svg viewBox="0 0 192 144" role="img" aria-label={`${r.name} 경로 모양`} className="h-[72px] w-24 rounded-md bg-[#eef0ea]">
            {r.thumb && <path d={r.thumb} fill="none" stroke="#ff5722" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />}
          </svg>
          <div className="min-w-0">
            <div className="truncate font-semibold">{r.name}</div>
            <div className="mt-0.5 text-xs text-muted">{formatKm(r.distanceM)} km · {r.loop ? '루프' : '편도'} · {kstDate(new Date(r.updatedAt))} 저장</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link href={`/map?load=${r.id}`} className={btn}>불러오기</Link>
              <button type="button" className={btn} onClick={() => void copyLink(r.id)}>공유 링크 복사</button>
              <button type="button" className={`${btn} text-[#c62828]`} onClick={() => setConfirm(r)}>삭제</button>
            </div>
          </div>
        </article>
      ))}

      {confirm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35">
          <div role="dialog" aria-modal="true" aria-labelledby="del-title" className="w-[min(360px,92%)] rounded-xl bg-surface p-[18px]">
            <h3 id="del-title" className="m-0 mb-1.5 text-base font-semibold">경로 삭제</h3>
            <p className="m-0 mb-2.5 text-[13px] text-muted">“{confirm.name}”을(를) 삭제할까요? 이 경로의 공유 링크도 더 이상 열리지 않아요.</p>
            <div className="mt-3.5 flex justify-end gap-2">
              <button type="button" className={btn} onClick={() => setConfirm(null)}>취소</button>
              <button type="button" className="rounded-lg border border-[#c62828] bg-[#c62828] px-2.5 py-1.5 text-xs text-white" onClick={() => void remove(confirm)}>삭제</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div role="status" className="fixed bottom-6 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 rounded-xl bg-[#222] px-3.5 py-2.5 text-[13px] text-white md:w-auto">{toast}</div>}
    </div>
  )
}
