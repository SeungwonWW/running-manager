import type { RaceSnapshot } from './alerts'

export type ViewRace = RaceSnapshot & { favorite: boolean }
export type Tab = 'all' | 'fav'

const monthKey = (date: string) => date.slice(0, 7)
const monthLabel = (key: string) => `${key.slice(0, 4)}년 ${Number(key.slice(5, 7))}월`
const byDate = (a: ViewRace, b: ViewRace) => (a.date === b.date ? a.no - b.no : a.date < b.date ? -1 : 1)

export function monthButtons(races: ViewRace[]): { key: string; label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const race of [...races].sort(byDate)) counts.set(monthKey(race.date), (counts.get(monthKey(race.date)) ?? 0) + 1)
  return [...counts].map(([key, count]) => ({ key, label: monthLabel(key), count }))
}

export function filterRaces(input: { races: ViewRace[]; tab: Tab; month: string; query: string }): ViewRace[] {
  const q = input.query.trim()
  return input.races
    .filter((r) => input.tab === 'all' || r.favorite)
    .filter((r) => input.tab !== 'all' || !input.month || monthKey(r.date) === input.month)
    .filter((r) => !q || `${r.name}${r.region}${r.place}`.includes(q))
    .sort(byDate)
}

export function groupByMonth(races: ViewRace[]): { key: string; label: string; races: ViewRace[] }[] {
  const groups: { key: string; label: string; races: ViewRace[] }[] = []
  for (const race of races) {
    const key = monthKey(race.date)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.races.push(race)
    else groups.push({ key, label: monthLabel(key), races: [race] })
  }
  return groups
}

export function countText(input: { tab: Tab; month: string; n: number }): string {
  if (input.tab === 'fav') return `관심 대회 ${input.n}개`
  if (input.month) return `${monthLabel(input.month)} 대회 ${input.n}개`
  return `오늘 이후 대회 ${input.n}개`
}

export function emptyMessage(input: { tab: Tab; query: string }): string {
  return input.tab === 'fav' && !input.query.trim()
    ? '아직 관심 대회가 없어요. 목록에서 ☆ 관심을 눌러 추가하세요.'
    : '검색 결과가 없어요.'
}
