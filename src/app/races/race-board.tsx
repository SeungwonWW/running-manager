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
  none: 'bg-[#efeee9] text-[#77787f]',
  before: 'bg-[#e7efff] text-[#1d4fb8]',
  open: 'bg-accent text-ink',
  closed: 'bg-[#f1f1f1] text-[#9a9a9a]',
  check: 'bg-[#fff1e0] text-[#b35900]',
}

/** 카드 왼쪽 레인 색: 접수 상태를 한눈에 */
const LANE: Record<RegistrationStatus, string> = {
  none: 'before:bg-line',
  before: 'before:bg-[#5b8def]',
  open: 'before:bg-accent',
  closed: 'before:bg-[#d6d6d6]',
  check: 'before:bg-[#ffa94d]',
}

const pill = 'rounded-full border border-line bg-surface'
const linkCls =
  'inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-strong no-underline hover:bg-primary hover:text-white max-sm:py-1 max-sm:text-[13px]'

function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
}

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
  const openCount = races.filter((r) => registrationStatus(parsePeriod(r.registrationRaw), today) === 'open').length
  const favCount = races.filter((r) => r.favorite).length

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-2">
      <header className="relative mb-4 mt-1 animate-rise overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-[#ff7043] to-[#ff9e40] px-5 py-5 text-white shadow-[0_10px_30px_-12px_rgba(255,87,34,0.6)] sm:px-6 sm:py-6">
        <span aria-hidden className="pointer-events-none absolute -right-3 -top-6 select-none text-[120px] leading-none opacity-15 sm:text-[150px]">🏃</span>
        <p className="m-0 text-[11px] font-bold uppercase tracking-[0.2em] text-white/80">Race Calendar</p>
        <h1 className="m-0 mt-0.5 text-2xl font-extrabold tracking-tight sm:text-[28px]">전국 러닝 대회</h1>
        <div className="mt-1 text-[13px] text-white/85">
          출처: 마라톤온라인{updatedAt ? <> · 마지막 갱신 {updatedAt}</> : null}
        </div>
        <dl className="relative m-0 mt-4 grid max-w-md grid-cols-3 gap-2">
          {(
            [
              ['다가오는 대회', races.length],
              ['지금 접수중', openCount],
              ['내 관심', favCount],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="rounded-xl bg-white/15 px-3 py-2 backdrop-blur-sm">
              <dd className="m-0 text-xl font-extrabold leading-tight sm:text-2xl">{n}</dd>
              <dt className="text-[11px] text-white/85">{label}</dt>
            </div>
          ))}
        </dl>
      </header>

      {banner ? (
        <div role="alert" className="mb-3 rounded-xl border border-[#f0c48a] bg-[#fff4e5] px-3 py-2.5 text-[13px] text-[#7a4b00]">
          {banner}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className={`${pill} inline-flex flex-none gap-1 p-1 shadow-sm`}>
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
              className={`cursor-pointer rounded-full border-0 px-3.5 py-1.5 text-sm ${tab === key ? 'bg-ink font-semibold text-white' : 'bg-transparent text-foreground hover:bg-primary-soft'}`}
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
          className={`${pill} order-2 min-w-40 flex-[1_0_100%] px-4 py-2.5 text-base shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:order-none sm:flex-1 sm:py-2 sm:text-[13px]`}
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
              className={`flex-none cursor-pointer whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] sm:px-3 sm:py-[5px] sm:text-xs ${month === m.key ? 'border-primary bg-primary font-semibold text-white shadow-sm' : 'border-line bg-surface text-foreground hover:border-primary/50'}`}
            >
              {m.label}
              {m.count !== null ? <span className={`ml-[3px] ${month === m.key ? 'text-white/75' : 'text-muted'}`}>{m.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <p className="mb-2 mt-0 text-xs text-muted">{countText({ tab, month, n: rows.length })}</p>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface py-12 text-center text-sm text-muted">
          <div aria-hidden className="mb-2 text-3xl">👟</div>
          {emptyMessage({ tab, query })}
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-2 mt-6 flex items-center gap-2 text-sm font-extrabold text-foreground after:h-px after:flex-1 after:bg-line before:h-3.5 before:w-1 before:rounded-full before:bg-primary">{g.label}</h2>
            {g.races.map((race) => (
              <RaceCard key={race.no} race={race} today={today} onStar={() => onStar(race)} />
            ))}
          </section>
        ))
      )}

      {pending ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPending(null)
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="pw-title" className="w-[min(340px,92%)] animate-pop rounded-2xl bg-surface p-5 shadow-2xl">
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
              className="w-full rounded-lg border border-line p-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:p-[9px]"
            />
            {error ? <div className="mt-1.5 text-xs text-[#c62828]">{error}</div> : null}
            <div className="mt-3.5 flex justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="cursor-pointer rounded-full border border-line bg-surface px-[18px] py-2.5 text-sm sm:px-4 sm:py-[7px] sm:text-[13px]">
                취소
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitPassword}
                className="cursor-pointer rounded-full border border-primary bg-primary px-[18px] py-2.5 text-sm font-semibold text-white hover:bg-primary-strong disabled:opacity-60 sm:px-4 sm:py-[7px] sm:text-[13px]"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div role="status" className="fixed bottom-6 left-1/2 z-[60] w-[calc(100%-32px)] max-w-md -translate-x-1/2 animate-pop rounded-xl border-l-4 border-accent bg-ink px-4 py-2.5 text-center text-[13px] text-white shadow-xl sm:w-auto sm:rounded-full">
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
  const dday = daysUntil(race.date, today)
  return (
    <article
      aria-label={race.name}
      className={`relative mb-2.5 grid animate-rise grid-cols-[52px_1fr] items-start gap-2.5 overflow-hidden rounded-xl border bg-surface py-3 pl-4 pr-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] before:absolute before:inset-y-0 before:left-0 before:w-1.5 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-10px_rgba(0,0,0,0.25)] sm:grid-cols-[68px_1fr_auto] sm:gap-3.5 sm:py-3.5 sm:pl-5 ${LANE[status]} ${race.favorite ? 'border-primary/60 bg-gradient-to-r from-primary-soft to-surface' : 'border-line'}`}
    >
      <div className="rounded-lg bg-background py-1.5 text-center leading-[1.15]">
        <div className="text-[17px] font-extrabold tracking-tight sm:text-xl">{`${Number(m)}.${Number(d)}`}</div>
        <div className="text-xs text-muted">{weekdayOf(race.date)}</div>
        {dday <= 30 ? (
          <div className={`mx-auto mt-1 w-fit rounded-full px-1.5 text-[10px] font-bold ${dday <= 7 ? 'bg-primary text-white' : 'bg-ink/10 text-foreground'}`}>
            {dday === 0 ? 'D-DAY' : `D-${dday}`}
          </div>
        ) : null}
      </div>
      <div>
        <div className="text-[15px] font-bold sm:text-base">{race.name}</div>
        <div className="mt-[3px] text-xs text-muted">{`${race.region} · ${race.place}`}</div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {race.kinds.map((k) => (
            <span key={k} className="rounded-full bg-ink px-2 py-px text-[11px] font-semibold text-white">
              {k}
            </span>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] sm:gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${BADGE[status]}`}>{STATUS_LABEL[status]}</span>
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
        className={`cursor-pointer whitespace-nowrap rounded-full border px-3 py-2.5 text-sm font-semibold max-sm:col-start-2 max-sm:justify-self-stretch sm:py-1.5 sm:text-[13px] ${race.favorite ? 'border-primary bg-primary text-white shadow-[0_4px_12px_-4px_rgba(255,87,34,0.6)]' : 'border-line bg-surface text-foreground hover:border-primary hover:text-primary'}`}
      >
        {race.favorite ? '★ 관심 대회' : '☆ 관심'}
      </button>
    </article>
  )
}
