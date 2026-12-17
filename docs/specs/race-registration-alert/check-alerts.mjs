// Post-release check (docs/specs/race-registration-alert/spec.md):
// 기간(배포 후 90일) 안에 접수 시작일이 지난 관심 대회 가운데, 시작일 당일 "오늘 접수 시작" 알림이
// 실제로 발송된 대회의 비율을 구한다. 통과 기준은 100%다. 날짜 확인 필요 대회는 접수 정보 공개
// 알림이 발송됐는지로 판단한다.
//
// 사용: ./check-alerts [--since YYYY-MM-DD]     (DATABASE_URL 필요. .env.local이 있으면 읽는다)
//   --since 를 주지 않으면 첫 성공 갱신 날짜를 배포일로 본다.
//
// 한계: 대회가 끝나 목록에서 빠지면 그 대회의 접수기간을 알 수 없어 판단하지 못한다("판단 못 한 대회"로 따로 나온다).
//       배포 후 90일 동안 주기적으로 실행해 그런 대회가 생기기 전에 판단해 두는 것이 좋다.
import { pathToFileURL } from 'node:url'
import { parsePeriod } from '../../../src/lib/races/period.ts'

const WINDOW_DAYS = 90
const addDays = (isoDate, days) => new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/**
 * @param {{ today: string, deployDate: string,
 *   favorites: { raceNo: number, addedOn: string }[],
 *   races: { no: number, name: string, registrationRaw: string }[],
 *   alerts: { raceNo: number, kind: string, key: string, sentAt: Date | null }[] }} input
 */
export function evaluate({ today, deployDate, favorites, races, alerts }) {
  const windowEnd = addDays(deployDate, WINDOW_DAYS)
  const racesByNo = new Map(races.map((r) => [r.no, r]))
  const delivered = (raceNo, kind, key) =>
    alerts.some((a) => a.raceNo === raceNo && a.kind === kind && a.sentAt && (key === undefined || a.key === key))

  let eligible = 0
  let deliveredCount = 0
  const missed = []
  const unknown = []

  for (const fav of favorites) {
    const race = racesByNo.get(fav.raceNo)
    if (!race) {
      unknown.push(fav.raceNo)
      continue
    }
    const period = parsePeriod(race.registrationRaw)
    if (period.kind === 'empty') continue

    if (period.kind === 'invalid') {
      eligible++
      if (delivered(race.no, 'reveal')) deliveredCount++
      else
        missed.push({
          raceNo: race.no,
          name: race.name,
          reason: '날짜 확인 필요 대회인데 접수 정보 공개 알림이 발송되지 않았어요. (고를 때 이미 날짜 확인 필요였다면 설계상 알림이 없으니 직접 확인하세요.)',
        })
      continue
    }

    const start = period.start
    if (start > today || start < deployDate || start > windowEnd) continue
    if (fav.addedOn >= start) continue // 시작일 당일이거나 그 뒤에 골랐다면 알림 대상이 아니다.
    eligible++
    if (delivered(race.no, 'start', start)) deliveredCount++
    else missed.push({ raceNo: race.no, name: race.name, reason: `접수 시작일(${start}) 알림이 발송되지 않았어요.` })
  }

  return {
    today,
    deployDate,
    windowEnd,
    eligible,
    delivered: deliveredCount,
    missed,
    unknown,
    rate: eligible === 0 ? null : deliveredCount / eligible,
    pass: missed.length === 0,
  }
}

export function formatReport(result) {
  const lines = [`기간: ${result.deployDate} ~ ${result.windowEnd} (오늘 ${result.today})`]
  lines.push(
    result.rate === null
      ? '대상 대회: 없음 (아직 접수 시작일이 지난 관심 대회가 없어요)'
      : `알림 발송 비율: ${result.delivered}/${result.eligible} (${Math.round(result.rate * 100)}%)`,
  )
  if (result.missed.length) {
    lines.push('놓친 대회:')
    for (const m of result.missed) lines.push(`  - #${m.raceNo} ${m.name}: ${m.reason}`)
  }
  if (result.unknown.length) lines.push(`판단 못 한 대회(목록에서 사라짐): ${result.unknown.map((n) => `#${n}`).join(', ')}`)
  lines.push(result.pass ? 'PASS' : 'FAIL')
  return lines.join('\n')
}

async function main() {
  const { neon } = await import('@neondatabase/serverless')
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL이 필요해요.')
    process.exit(2)
  }
  const sql = neon(process.env.DATABASE_URL)
  const kst = (d) => new Date(d.getTime() + 9 * 3_600_000).toISOString().slice(0, 10)

  const sinceIdx = process.argv.indexOf('--since')
  let deployDate = sinceIdx > -1 ? process.argv[sinceIdx + 1] : null
  if (!deployDate) {
    const [first] = await sql`select min(finished_at) as t from refresh_runs where ok = true`
    if (!first?.t) {
      console.error('성공한 갱신이 아직 없어요. --since YYYY-MM-DD 로 배포일을 알려 주세요.')
      process.exit(2)
    }
    deployDate = kst(new Date(first.t))
  }

  const favorites = (await sql`select race_no, added_on from favorites`).map((r) => ({ raceNo: r.race_no, addedOn: r.added_on }))
  const races = (await sql`select no, name, registration_raw from races`).map((r) => ({ no: r.no, name: r.name, registrationRaw: r.registration_raw }))
  const alerts = (await sql`select race_no, kind, key, sent_at from alert_log where race_no > 0`).map((r) => ({
    raceNo: r.race_no,
    kind: r.kind,
    key: r.key,
    sentAt: r.sent_at ? new Date(r.sent_at) : null,
  }))

  const result = evaluate({ today: kst(new Date()), deployDate, favorites, races, alerts })
  console.log(formatReport(result))
  process.exit(result.pass ? 0 : 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
