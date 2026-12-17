import { describe, expect, test } from 'vitest'
import { formatPeriod, parsePeriod, registrationStatus } from '@/lib/races/period'

const status = (raw: string, today: string) => registrationStatus(parsePeriod(raw), today)

describe('접수 상태', () => {
  test('접수기간이 비어 있으면 접수 정보 없음이다', () => {
    expect(status('', '2026-12-17')).toBe('none')
    expect(status('   ', '2026-12-17')).toBe('none')
  })

  test('오늘이 시작일보다 앞서면 접수 전이다', () => {
    expect(status('2027년1월18일~2027년2월22일', '2027-01-17')).toBe('before')
  })

  test('시작일과 종료일 당일을 포함해 그 사이는 접수중이다', () => {
    const raw = '2027년1월18일~2027년2월22일'
    expect(status(raw, '2027-01-18')).toBe('open')
    expect(status(raw, '2027-02-01')).toBe('open')
    expect(status(raw, '2027-02-22')).toBe('open')
  })

  test('오늘이 종료일보다 뒤면 접수 마감이다', () => {
    expect(status('2027년1월18일~2027년2월22일', '2027-02-23')).toBe('closed')
  })

  test('존재하지 않는 날짜가 있으면 날짜 확인 필요다', () => {
    expect(status('2026년9월17일~2027년2월30일', '2026-12-17')).toBe('check')
    expect(status('2027년4월31일~2027년5월3일', '2026-12-17')).toBe('check')
  })

  test('시작일이 종료일보다 늦으면 날짜 확인 필요다', () => {
    expect(status('2027년3월10일~2027년3월1일', '2026-12-17')).toBe('check')
  })

  test('읽을 수 없는 값은 날짜 확인 필요로 보고 원문을 유지한다', () => {
    const p = parsePeriod('추후 공지')
    expect(registrationStatus(p, '2026-12-17')).toBe('check')
    expect(formatPeriod(p)).toBe('추후 공지')
  })

  test('윤년 2월 29일은 존재하는 날짜로 읽는다', () => {
    expect(status('2028년2월1일~2028년2월29일', '2028-02-10')).toBe('open')
    expect(status('2027년2월1일~2027년2월29일', '2027-02-10')).toBe('check')
  })
})

describe('접수기간 표시', () => {
  test('올바른 기간은 YYYY-MM-DD ~ YYYY-MM-DD로 보인다', () => {
    expect(formatPeriod(parsePeriod('2027년1월8일~2027년2월22일'))).toBe('2027-01-08 ~ 2027-02-22')
  })

  test('날짜 확인 필요인 기간은 마라톤온라인 원문을 그대로 보인다', () => {
    expect(formatPeriod(parsePeriod('2026년9월17일~2027년2월30일'))).toBe('2026년9월17일~2027년2월30일')
  })

  test('원문의 앞뒤 공백과 줄바꿈은 같은 값으로 취급한다', () => {
    expect(parsePeriod(' 2027년1월8일~2027년2월22일\n').raw).toBe(parsePeriod('2027년1월8일~2027년2월22일').raw)
  })
})
