import { changeMessage, revealMessage, startMessage } from './messages'
import { parsePeriod } from './period'

/** 비교와 중복 방지 key에 쓰는 값. 공백 차이는 같은 값으로 본다. */
const canon = (raw: string) => raw.replace(/\s+/g, '')

export type RaceSnapshot = {
  no: number
  name: string
  date: string
  region: string
  place: string
  kinds: string[]
  registrationRaw: string
  homepage: string | null
  courseUrl: string | null
}
export type FavoriteRow = { raceNo: number; addedOn: string }
export type AlertKind = 'reveal' | 'change' | 'start'
export type PlannedAlert = { raceNo: number; kind: AlertKind; key: string; text: string }

/**
 * 갱신 전후의 대회 정보와 관심 대회로 이번 갱신에서 보낼 알림을 정한다.
 * 같은 알림이 다시 계획돼도 (raceNo, kind, key)로 중복을 막는다.
 */
export function planAlerts(input: {
  before: RaceSnapshot[]
  after: RaceSnapshot[]
  favorites: FavoriteRow[]
  today: string
}): PlannedAlert[] {
  const before = new Map(input.before.map((r) => [r.no, r]))
  const favorites = new Map(input.favorites.map((f) => [f.raceNo, f]))
  const alerts: PlannedAlert[] = []

  for (const race of input.after) {
    const favorite = favorites.get(race.no)
    if (!favorite) continue
    const previous = before.get(race.no)
    const now = canon(race.registrationRaw)

    if (previous) {
      const was = canon(previous.registrationRaw)
      if (!was && now) {
        alerts.push({ raceNo: race.no, kind: 'reveal', key: now, text: revealMessage(race) })
      } else if (was && now && was !== now) {
        alerts.push({ raceNo: race.no, kind: 'change', key: `${was} -> ${now}`, text: changeMessage(race, previous.registrationRaw) })
      }
    }

    const period = parsePeriod(race.registrationRaw)
    if (period.kind === 'valid' && period.start === input.today && favorite.addedOn < period.start) {
      alerts.push({ raceNo: race.no, kind: 'start', key: period.start, text: startMessage(race) })
    }
  }
  return alerts
}
