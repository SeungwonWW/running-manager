import { describe, expect, test } from 'vitest'
import { evaluate, formatReport } from '../docs/specs/race-registration-alert/check-alerts.mjs'

const base = { deployDate: '2026-12-18', today: '2027-02-01' }
const race = (no: number, registrationRaw: string, name = `대회${no}`) => ({ no, name, registrationRaw })
const fav = (raceNo: number, addedOn = '2026-12-20') => ({ raceNo, addedOn })
const sent = (raceNo: number, kind: string, key: string) => ({ raceNo, kind, key, sentAt: new Date('2027-01-10T15:10:00Z') })

describe('Post-release check: 접수 시작일 알림', () => {
  test('시작일이 지난 관심 대회에 시작일 알림이 발송됐으면 100%로 통과한다', () => {
    const r = evaluate({
      ...base,
      favorites: [fav(1)],
      races: [race(1, '2027년1월11일~2027년1월31일')],
      alerts: [sent(1, 'start', '2027-01-11')],
    })
    expect(r).toMatchObject({ eligible: 1, delivered: 1, missed: [], rate: 1, pass: true })
  })

  test('시작일 알림이 없으면 놓친 대회로 보고 실패한다', () => {
    const r = evaluate({ ...base, favorites: [fav(1)], races: [race(1, '2027년1월11일~2027년1월31일')], alerts: [] })
    expect(r.pass).toBe(false)
    expect(r.rate).toBe(0)
    expect(r.missed).toEqual([{ raceNo: 1, name: '대회1', reason: '접수 시작일(2027-01-11) 알림이 발송되지 않았어요.' }])
  })

  test('보내려다 실패해 발송 시각이 없는 기록은 발송으로 세지 않는다', () => {
    const r = evaluate({
      ...base,
      favorites: [fav(1)],
      races: [race(1, '2027년1월11일~2027년1월31일')],
      alerts: [{ raceNo: 1, kind: 'start', key: '2027-01-11', sentAt: null }],
    })
    expect(r.pass).toBe(false)
  })

  test('시작일이 아직 안 왔으면 대상이 아니다', () => {
    const r = evaluate({ ...base, favorites: [fav(1)], races: [race(1, '2027년2월10일~2027년3월1일')], alerts: [] })
    expect(r).toMatchObject({ eligible: 0, delivered: 0, rate: null, pass: true })
  })

  test('시작일이 배포일 전이거나 배포 후 90일 밖이면 대상이 아니다', () => {
    const r = evaluate({
      ...base,
      today: '2027-04-01',
      favorites: [fav(2), fav(3)],
      races: [
        race(2, '2026년12월1일~2026년12월30일', '배포 전'), // 시작일이 배포일(12-18) 전
        race(3, '2027년3월30일~2027년4월30일', '90일 밖'), // 배포일 + 90일 = 2027-03-18 이후
      ],
      alerts: [],
    })
    expect(r).toMatchObject({ eligible: 0, delivered: 0, rate: null, pass: true })
  })

  test('시작일 당일에 관심 대회로 골랐다면(알림 대상이 아니므로) 세지 않는다', () => {
    const r = evaluate({
      ...base,
      favorites: [fav(1, '2027-01-11')],
      races: [race(1, '2027년1월11일~2027년1월31일')],
      alerts: [],
    })
    expect(r).toMatchObject({ eligible: 0, pass: true })
  })

  test('접수기간이 비어 있는 관심 대회는 세지 않는다', () => {
    expect(evaluate({ ...base, favorites: [fav(1)], races: [race(1, '')], alerts: [] })).toMatchObject({ eligible: 0, pass: true })
  })

  test('비율은 대상 중 발송된 대회의 비율이다', () => {
    const r = evaluate({
      ...base,
      favorites: [fav(1), fav(2)],
      races: [race(1, '2027년1월11일~2027년1월31일'), race(2, '2027년1월12일~2027년1월31일')],
      alerts: [sent(1, 'start', '2027-01-11')],
    })
    expect(r).toMatchObject({ eligible: 2, delivered: 1, rate: 0.5, pass: false })
  })
})

describe('Post-release check: 날짜 확인 필요 대회', () => {
  const invalid = '2026년9월17일~2027년2월30일'

  test('접수 정보 공개 알림이 발송됐으면 통과한다', () => {
    const r = evaluate({ ...base, favorites: [fav(1)], races: [race(1, invalid)], alerts: [sent(1, 'reveal', invalid)] })
    expect(r).toMatchObject({ eligible: 1, delivered: 1, pass: true })
  })

  test('공개 알림이 없으면 놓친 대회로 보고한다', () => {
    const r = evaluate({ ...base, favorites: [fav(1)], races: [race(1, invalid)], alerts: [] })
    expect(r.pass).toBe(false)
    expect(r.missed[0].reason).toContain('접수 정보 공개 알림')
  })
})

describe('Post-release check: 목록에서 사라진 관심 대회', () => {
  test('대회 정보를 알 수 없는 관심 대회는 판단하지 않고 따로 알린다', () => {
    const r = evaluate({ ...base, favorites: [fav(1)], races: [], alerts: [] })
    expect(r).toMatchObject({ eligible: 0, unknown: [1], pass: true })
  })
})

describe('리포트', () => {
  test('놓친 대회 목록과 비율, PASS 또는 FAIL을 출력한다', () => {
    const fail = formatReport(
      evaluate({ ...base, favorites: [fav(1)], races: [race(1, '2027년1월11일~2027년1월31일')], alerts: [] }),
    )
    expect(fail).toContain('FAIL')
    expect(fail).toContain('0/1 (0%)')
    expect(fail).toContain('대회1')
    const pass = formatReport(
      evaluate({ ...base, favorites: [fav(1)], races: [race(1, '2027년1월11일~2027년1월31일')], alerts: [sent(1, 'start', '2027-01-11')] }),
    )
    expect(pass).toContain('PASS')
    expect(pass).toContain('1/1 (100%)')
  })
})
