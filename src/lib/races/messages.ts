import { formatPeriod, parsePeriod } from './period'
import type { RaceSnapshot } from './alerts'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function weekdayOf(isoDate: string): string {
  return WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()]
}

function links(race: RaceSnapshot, withCourse: boolean): string {
  const parts: string[] = []
  if (race.homepage) parts.push(`<a href="${esc(race.homepage).replace(/"/g, '&quot;')}">공식 홈페이지 열기</a>`)
  if (withCourse && race.courseUrl) parts.push(`<a href="${esc(race.courseUrl).replace(/"/g, '&quot;')}">코스 보기</a>`)
  return parts.join(' · ')
}

function join(lines: (string | null)[]): string {
  return lines.filter((l): l is string => !!l).join('\n')
}

export function revealMessage(race: RaceSnapshot): string {
  const period = parsePeriod(race.registrationRaw)
  const check = period.kind !== 'valid'
  return join([
    `📢 <b>접수 정보 공개</b>${check ? ' · ⚠️ 날짜 확인 필요' : ''}`,
    `<b>${esc(race.name)}</b>`,
    `대회일 ${race.date} (${weekdayOf(race.date)}) · ${esc(race.region)}`,
    race.kinds.length ? `종목 ${esc(race.kinds.join(', '))}` : null,
    `접수기간 ${esc(formatPeriod(period))}`,
    check
      ? '날짜를 확인할 수 없어 접수 시작일 알림은 보내지 못해요. 공식 홈페이지에서 직접 확인해 주세요.'
      : '접수 시작일 자정에 한 번 더 알려드릴게요.',
    links(race, true),
  ])
}

export function changeMessage(race: RaceSnapshot, previousRaw: string): string {
  return join([
    '🔁 <b>접수 정보 변경</b>',
    `<b>${esc(race.name)}</b>`,
    `접수기간 ${esc(formatPeriod(parsePeriod(previousRaw)))} → <b>${esc(formatPeriod(parsePeriod(race.registrationRaw)))}</b>`,
    links(race, false),
  ])
}

export function startMessage(race: RaceSnapshot): string {
  return join([
    '⏰ <b>오늘 접수 시작</b>',
    `<b>${esc(race.name)}</b>`,
    `접수기간 ${esc(formatPeriod(parsePeriod(race.registrationRaw)))}`,
    '접수 시각은 공식 홈페이지에서 확인하세요.',
    links(race, false),
  ])
}

export function refreshFailedMessage(reason: string, lastSuccess: string | null): string {
  return join([
    '🚨 <b>대회 정보 갱신 실패</b>',
    esc(reason),
    lastSuccess ? `마지막으로 성공한 갱신: ${lastSuccess}` : '아직 성공한 갱신이 없어요.',
    '접수 정보는 공식 홈페이지에서 한 번 더 확인해 주세요.',
  ])
}
