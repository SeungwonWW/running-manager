import { kstDate, kstDateTime } from '@/lib/kst'
import { planAlerts, type RaceSnapshot } from './alerts'
import { findCourseLink } from './course'
import { refreshFailedMessage } from './messages'
import { normalizeRaw } from './period'
import { parseDetail, parseList, type ListEntry } from './roadrun'
import type { RaceStore } from './store'

export type FetchText = (url: string, opts: { timeoutMs: number; charset?: string }) => Promise<string | null>

export type RefreshPorts = {
  now: () => Date
  fetchText: FetchText
  store: RaceStore
  send: (text: string) => Promise<void>
}

export type RefreshResult = {
  ok: boolean
  error?: string
  raceCount: number
  detailFailures: number
  alertsSent: number
  alertFailures: number
}

const ROADRUN = 'http://www.roadrun.co.kr/schedule'
const CONCURRENCY = 6
const DETAIL_TIMEOUT_MS = 20_000
const HOMEPAGE_TIMEOUT_MS = 10_000
/** 함수 제한(5분)을 넘기지 않도록, 이 시간이 지나면 공식 홈페이지 읽기는 건너뛰고 직전 코스 링크를 유지한다. */
const HOMEPAGE_BUDGET_MS = 200_000
/** 상세 읽기도 이 시간을 넘기면 남은 대회는 건너뛴다(직전 정보 유지). 그래야 5분 제한에 잘려 실패 알림 없이 멈추지 않는다. */
const DETAIL_BUDGET_MS = 230_000

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

async function readEntries(ports: RefreshPorts, today: string): Promise<ListEntry[]> {
  const year = Number(today.slice(0, 4))
  const entries: ListEntry[] = []
  for (const y of [year, year + 1]) {
    const html = await ports.fetchText(`${ROADRUN}/list.php?syear_key=${y}`, { timeoutMs: DETAIL_TIMEOUT_MS, charset: 'euc-kr' })
    if (html === null) throw new Error(`마라톤온라인 ${y}년 대회 목록을 읽지 못했어요.`)
    const parsed = parseList(html, y)
    // 올해 목록은 지난 대회까지 수백 건이다. 하나도 없으면 페이지 형식이 바뀐 것이다.
    if (y === year && parsed.length === 0) throw new Error('마라톤온라인 목록에서 대회를 하나도 읽지 못했어요. 페이지 형식이 바뀌었을 수 있어요.')
    entries.push(...parsed.filter((e) => e.date >= today))
  }
  return entries
}

async function buildSnapshots(ports: RefreshPorts, entries: ListEntry[], previous: Map<number, RaceSnapshot>, startedAt: number) {
  let detailFailures = 0
  const built = await mapLimit(entries, CONCURRENCY, async (entry) => {
    const prev = previous.get(entry.no)
    const overBudget = ports.now().getTime() - startedAt > DETAIL_BUDGET_MS
    const html = overBudget
      ? null
      : await ports.fetchText(`${ROADRUN}/view.php?no=${entry.no}`, { timeoutMs: DETAIL_TIMEOUT_MS, charset: 'euc-kr' })
    const detail = html === null ? null : parseDetail(html)
    if (!detail) {
      detailFailures++
      return prev ?? null // 새 대회는 접수 정보를 모르니 다음 갱신까지 두지 않는다.
    }
    return {
      no: entry.no,
      name: detail.name,
      date: detail.date ?? entry.date,
      region: detail.region,
      place: detail.place,
      kinds: detail.kinds,
      registrationRaw: normalizeRaw(detail.registrationRaw),
      homepage: detail.homepage,
      courseUrl: prev?.courseUrl ?? null,
    } satisfies RaceSnapshot
  })

  const snapshots = built.filter((r): r is RaceSnapshot => r !== null)
  await mapLimit(snapshots, CONCURRENCY, async (race) => {
    if (!race.homepage) {
      race.courseUrl = null
      return
    }
    if (ports.now().getTime() - startedAt > HOMEPAGE_BUDGET_MS) return
    const html = await ports.fetchText(race.homepage, { timeoutMs: HOMEPAGE_TIMEOUT_MS })
    if (html !== null) race.courseUrl = findCourseLink(html, race.homepage)
  })
  return { snapshots, detailFailures }
}

export async function runRefresh(ports: RefreshPorts): Promise<RefreshResult> {
  const { store } = ports
  const startedAt = ports.now()
  const today = kstDate(startedAt)
  let runId: number | null = null
  try {
    runId = await store.startRun(startedAt)
    const entries = await readEntries(ports, today)
    const before = await store.listRaces()
    const previous = new Map(before.map((r) => [r.no, r]))
    const { snapshots, detailFailures } = await buildSnapshots(ports, entries, previous, startedAt.getTime())

    const favorites = await store.listFavorites()
    const alerts = planAlerts({ before, after: snapshots, favorites, today })

    let alertsSent = 0
    let alertFailures = 0
    const unsent = new Set<number>()
    for (const alert of alerts) {
      if (!(await store.claimAlert(alert.raceNo, alert.kind, alert.key))) continue
      try {
        await ports.send(alert.text)
        await store.markAlertSent(alert.raceNo, alert.kind, alert.key)
        alertsSent++
      } catch {
        await store.releaseAlert(alert.raceNo, alert.kind, alert.key)
        alertFailures++
        // 새 접수기간을 저장하면 다음 갱신에서 "바뀐 것"으로 보이지 않아 알림이 사라진다.
        if (alert.kind !== 'start') unsent.add(alert.raceNo)
      }
    }

    const toSave = snapshots.map((r) =>
      unsent.has(r.no) ? { ...r, registrationRaw: previous.get(r.no)?.registrationRaw ?? r.registrationRaw } : r,
    )
    await store.saveRaces(toSave, entries.map((e) => e.no))

    const result: RefreshResult = { ok: true, raceCount: snapshots.length, detailFailures, alertsSent, alertFailures }
    await store.finishRun(runId, ports.now(), result)
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const result: RefreshResult = { ok: false, error: message, raceCount: 0, detailFailures: 0, alertsSent: 0, alertFailures: 0 }
    await notifyFailure(ports, runId, today, message, result)
    return result
  }
}

async function notifyFailure(ports: RefreshPorts, runId: number | null, today: string, message: string, result: RefreshResult) {
  const { store } = ports
  let lastSuccess: string | null = null
  let shouldSend = true
  try {
    if (runId !== null) await store.finishRun(runId, ports.now(), result)
    const { lastOk } = await store.latestRuns()
    lastSuccess = lastOk?.finishedAt ? kstDateTime(lastOk.finishedAt) : null
    // 같은 날 실패가 반복돼도 한 번만 알린다.
    shouldSend = await store.claimAlert(0, 'refresh_failed', today)
  } catch {
    // 저장소가 죽어 있어도 실패는 알린다.
  }
  if (!shouldSend) return
  try {
    await ports.send(refreshFailedMessage(message, lastSuccess))
    await store.markAlertSent(0, 'refresh_failed', today)
  } catch {
    try {
      await store.releaseAlert(0, 'refresh_failed', today)
    } catch {}
  }
}
