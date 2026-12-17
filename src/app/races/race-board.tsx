'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { formatPeriod, parsePeriod, registrationStatus, STATUS_LABEL, type RegistrationStatus } from '@/lib/races/period'
import { weekdayOf } from '@/lib/races/messages'
import {
  countText,
  emptyMessage,
  filterRaces,
  groupByMonth,
  monthButtons,
  type Tab,
  type ViewRace,
} from '@/lib/races/view'

export type ActionResult =
  | { ok: true; favorite: boolean; notice: string }
  | { ok: false; reason: string; message: string }
export type SetFavorite = (input: { raceNo: number; add: boolean; password?: string }) => Promise<ActionResult>

export type RaceBoardProps = {
  races: ViewRace[]
  today: string
  updatedAt: string | null
  banner: string | null
  unlocked: boolean
  setFavorite: SetFavorite
}

const BADGE: Record<RegistrationStatus, string> = {
  none: 'bg-[#eee] text-[#777]',
  before: 'bg-[#e6efff] text-[#1d4fb8]',
  open: 'bg-[#e3f6e8] text-[#17803d]',
  closed: 'bg-[#f1f1f1] text-[#999]',
  check: 'bg-[#fff1e0] text-[#b35900]',
}

const pill = 'rounded-full border border-line bg-surface'
const linkCls = 'text-xs text-[#1d4fb8] no-underline max-sm:basis-full max-sm:py-1 max-sm:text-[13px]'

export function RaceBoard({ races: initial, today, updatedAt, banner, unlocked: initiallyUnlocked, setFavorite }: RaceBoardProps) {
  const [favorites, setFavorites] = useState(() => new Set(initial.filter((r) => r.favorite).map((r) => r.no)))
  const [tab, setTab] = useState<Tab>('all')
  const [month, setMonth] = useState('')
  const [query, setQuery] = useState('')
  const [unlocked, setUnlocked] = useState(initiallyUnlocked)
  const [pending, setPending] = useState<ViewRace | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // 갱신이 늦거나 실패해도 대회일이 지난 대회는 보여주지 않는다.
  const races = useMemo(
    () => initial.filter((r) => r.date >= today).map((r) => ({ ...r, favorite: favorites.has(r.no) })),
    [initial, favorites, today],
  )
  const rows = filterRaces({ races, tab, month, query })
  const months = monthButtons(races)

  function showToast(text: string) {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 3500)
  }

  async function change(race: ViewRace, pw?: string) {
    setBusy(true)
    try {
      const add = !race.favorite
      const result = await setFavorite(pw === undefined ? { raceNo: race.no, add } : { raceNo: race.no, add, password: pw })
      if (!result.ok) {
        if (result.reason === 'password' || result.reason === 'locked') {
          setUnlocked(false)
          setError(result.message)
          setPending(race)
        } else {
          setPending(null)
          showToast(result.message)
        }
        return
      }
      setFavorites((prev) => {
        const next = new Set(prev)
        if (result.favorite) next.add(race.no)
        else next.delete(race.no)
        return next
      })
      setUnlocked(true)
      setPending(null)
      setError(null)
      showToast(result.notice)
    } catch {
      setPending(null)
      showToast('저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  function onStar(race: ViewRace) {
    if (busy) return
    if (unlocked) {
      void change(race)
      return
    }
    setPassword('')
    setError(null)
    setPending(race)
  }

  function submitPassword() {
    if (pending && !busy) void change(pending, password)
  }

  const groups = groupByMonth(rows)

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-2">
      <header className="mb-3.5 mt-2">
        <h1 className="m-0 text-xl font-bold sm:text-[22px]">전국 러닝 대회</h1>
        <div className="mt-1 text-[13px] text-muted">
          출처: 마라톤온라인{updatedAt ? <> · 마지막 갱신 {updatedAt}</> : null}
        </div>
      </header>

      {banner ? (
        <div role="alert" className="mb-3 rounded-md border border-[#f0c48a] bg-[#fff4e5] px-3 py-2.5 text-[13px] text-[#7a4b00]">
          {banner}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className={`${pill} inline-flex flex-none overflow-hidden`}>
          {(
            [
              ['all', '전체'],
              ['fav', `관심 대회 ${races.filter((r) => r.favorite).length}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`cursor-pointer border-0 px-3.5 py-2 text-sm ${tab === key ? 'bg-foreground text-white' : 'bg-transparent text-foreground'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="대회명·지역 검색"
          aria-label="대회 검색"
          className={`${pill} order-2 min-w-40 flex-[1_0_100%] px-3.5 py-2.5 text-base sm:order-none sm:flex-1 sm:py-[7px] sm:text-[13px]`}
        />
      </div>

      {tab === 'all' ? (
        <div role="group" aria-label="월별 필터" className="-mt-1 mb-2.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
          {[{ key: '', label: '전체 월', count: null as number | null }, ...months].map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={month === m.key}
              onClick={() => setMonth(m.key)}
              className={`flex-none cursor-pointer whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] sm:px-3 sm:py-[5px] sm:text-xs ${month === m.key ? 'border-foreground bg-foreground text-white' : 'border-line bg-surface text-foreground'}`}
            >
              {m.label}
              {m.count !== null ? <span className={`ml-[3px] ${month === m.key ? 'text-[#ccc]' : 'text-muted'}`}>{m.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <p className="mb-2 mt-0 text-xs text-muted">{countText({ tab, month, n: rows.length })}</p>

      {groups.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted">{emptyMessage({ tab, query })}</div>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-1.5 mt-[18px] text-[13px] font-semibold text-muted">{g.label}</h2>
            {g.races.map((race) => (
              <RaceCard key={race.no} race={race} today={today} onStar={() => onStar(race)} />
            ))}
          </section>
        ))
      )}

      {pending ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPending(null)
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="pw-title" className="w-[min(340px,92%)] rounded-[10px] bg-surface p-[18px]">
            <h3 id="pw-title" className="m-0 mb-1.5 text-base font-semibold">
              {pending.favorite ? '관심 대회에서 해제' : '관심 대회로 추가'}
            </h3>
            <p className="m-0 mb-3 text-[13px] text-muted">{pending.name} · 관심 대회를 바꾸려면 비밀번호를 입력하세요.</p>
            <input
              type="password"
              autoFocus
              value={password}
              placeholder="비밀번호"
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitPassword()
                if (e.key === 'Escape') setPending(null)
              }}
              className="w-full rounded-md border border-line p-3 text-base sm:p-[9px]"
            />
            {error ? <div className="mt-1.5 text-xs text-[#c62828]">{error}</div> : null}
            <div className="mt-3.5 flex justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="cursor-pointer rounded-md border border-line bg-surface px-[18px] py-2.5 text-sm sm:px-3.5 sm:py-[7px] sm:text-[13px]">
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitPassword}
                className="cursor-pointer rounded-md border border-foreground bg-foreground px-[18px] py-2.5 text-sm text-white disabled:opacity-60 sm:px-3.5 sm:py-[7px] sm:text-[13px]"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div role="status" className="fixed bottom-6 left-1/2 z-[60] w-[calc(100%-32px)] max-w-md -translate-x-1/2 rounded-[10px] bg-[#222] px-3.5 py-2 text-center text-[13px] text-white sm:w-auto sm:rounded-full">
          {toast}
        </div>
      ) : null}
    </div>
  )
}

function RaceCard({ race, today, onStar }: { race: ViewRace; today: string; onStar: () => void }) {
  const period = parsePeriod(race.registrationRaw)
  const status = registrationStatus(period, today)
  const [, m, d] = race.date.split('-')
  return (
    <article
      aria-label={race.name}
      className={`mb-2 grid grid-cols-[48px_1fr] items-start gap-2.5 rounded-md border bg-surface px-2.5 py-3 sm:grid-cols-[64px_1fr_auto] sm:gap-3 sm:p-3 ${race.favorite ? 'border-foreground' : 'border-line'}`}
    >
      <div className="text-center leading-[1.15]">
        <div className="text-[17px] font-bold sm:text-xl">{`${Number(m)}.${Number(d)}`}</div>
        <div className="text-xs text-muted">{weekdayOf(race.date)}</div>
      </div>
      <div>
        <div className="text-[15px] font-semibold">{race.name}</div>
        <div className="mt-[3px] text-xs text-muted">{`${race.region} · ${race.place}`}</div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {race.kinds.map((k) => (
            <span key={k} className="rounded-full border border-line px-2 text-[11px]">
              {k}
            </span>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] sm:gap-2">
          <span className={`rounded px-[7px] py-0.5 text-[11px] font-semibold ${BADGE[status]}`}>{STATUS_LABEL[status]}</span>
          <span>{status === 'none' ? '접수 아직 공개되지 않음' : `접수 ${formatPeriod(period)}`}</span>
          {race.homepage ? (
            <a className={linkCls} href={race.homepage} target="_blank" rel="noopener noreferrer">
              공식 홈페이지 ↗
            </a>
          ) : null}
          {race.courseUrl ? (
            <a className={linkCls} href={race.courseUrl} target="_blank" rel="noopener noreferrer">
              코스 보기 ↗
            </a>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        aria-pressed={race.favorite}
        onClick={onStar}
        className={`cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-2.5 text-sm max-sm:col-start-2 max-sm:justify-self-stretch sm:py-1.5 sm:text-[13px] ${race.favorite ? 'border-foreground bg-foreground text-white' : 'border-line bg-surface'}`}
      >
        {race.favorite ? '★ 관심 대회' : '☆ 관심'}
      </button>
    </article>
  )
}
