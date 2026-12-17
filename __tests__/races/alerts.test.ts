import { describe, expect, test } from 'vitest'
import { planAlerts, type RaceSnapshot } from '@/lib/races/alerts'

const race = (over: Partial<RaceSnapshot> = {}): RaceSnapshot => ({
  no: 1,
  name: '소아암환우돕기 제24회 서울시민마라톤',
  date: '2027-05-16',
  region: '서울',
  place: '잠실 평화의문 광장',
  kinds: ['풀', '하프', '10km', '5km'],
  registrationRaw: '',
  homepage: 'http://soaam.runningdr.co.kr',
  courseUrl: null,
  ...over,
})
const fav = (raceNo = 1, addedOn = '2026-12-01') => ({ raceNo, addedOn })
const PERIOD = '2027년1월18일~2027년2월22일'

function plan(before: RaceSnapshot, after: RaceSnapshot, opts: { today?: string; favorites?: ReturnType<typeof fav>[] } = {}) {
  return planAlerts({
    before: [before],
    after: [after],
    favorites: opts.favorites ?? [fav()],
    today: opts.today ?? '2026-12-17',
  })
}

describe('접수 정보 공개 알림', () => {
  test('관심 대회의 접수기간이 비어 있다가 채워지면 대회 정보와 함께 보낸다', () => {
    const [a, ...rest] = plan(race(), race({ registrationRaw: PERIOD }))
    expect(rest).toEqual([])
    expect(a.kind).toBe('reveal')
    expect(a.raceNo).toBe(1)
    expect(a.text).toContain('📢 <b>접수 정보 공개</b>')
    expect(a.text).toContain('<b>소아암환우돕기 제24회 서울시민마라톤</b>')
    expect(a.text).toContain('대회일 2027-05-16 (일) · 서울')
    expect(a.text).toContain('종목 풀, 하프, 10km, 5km')
    expect(a.text).toContain('접수기간 2027-01-18 ~ 2027-02-22')
    expect(a.text).toContain('접수 시작일 자정에 한 번 더 알려드릴게요.')
    expect(a.text).toContain('<a href="http://soaam.runningdr.co.kr">공식 홈페이지 열기</a>')
    expect(a.text).not.toContain('코스 보기')
  })

  test('코스 안내 링크가 있으면 함께 담는다', () => {
    const [a] = plan(race(), race({ registrationRaw: PERIOD, courseUrl: 'http://soaam.runningdr.co.kr/course' }))
    expect(a.text).toContain('<a href="http://soaam.runningdr.co.kr/course">코스 보기</a>')
  })

  test('이미 채워져 있던 접수기간은 공개 알림을 보내지 않는다', () => {
    expect(plan(race({ registrationRaw: PERIOD }), race({ registrationRaw: PERIOD }), { today: '2026-12-17' })).toEqual([])
  })

  test('관심 대회가 아니면 아무 알림도 보내지 않는다', () => {
    expect(plan(race(), race({ registrationRaw: PERIOD }), { favorites: [] })).toEqual([])
    expect(plan(race(), race({ registrationRaw: PERIOD }), { favorites: [fav(2)] })).toEqual([])
  })

  test('새로 공개된 접수기간이 날짜 확인 필요면 표시를 붙이고 시작일 알림을 못 보낸다고 알린다', () => {
    const raw = '2026년9월17일~2027년2월30일'
    const alerts = plan(race({ name: '제3회 영광광풍마라톤' }), race({ name: '제3회 영광광풍마라톤', registrationRaw: raw }))
    expect(alerts).toHaveLength(1)
    expect(alerts[0].kind).toBe('reveal')
    expect(alerts[0].text).toContain('📢 <b>접수 정보 공개</b> · ⚠️ 날짜 확인 필요')
    expect(alerts[0].text).toContain(`접수기간 ${raw}`)
    expect(alerts[0].text).toContain('날짜를 확인할 수 없어 접수 시작일 알림은 보내지 못해요. 공식 홈페이지에서 직접 확인해 주세요.')
    expect(alerts[0].text).not.toContain('한 번 더 알려드릴게요')
  })

  test('날짜 확인 필요 대회는 시작일 당일에도 오늘 접수 시작 알림이 없다', () => {
    const raw = '2026년12월17일~2027년2월30일'
    expect(plan(race({ registrationRaw: raw }), race({ registrationRaw: raw }), { today: '2026-12-17' })).toEqual([])
  })

  test('대회명의 HTML 특수문자는 이스케이프한다', () => {
    const [a] = plan(race({ name: 'A&B <런>' }), race({ name: 'A&B <런>', registrationRaw: PERIOD }))
    expect(a.text).toContain('<b>A&amp;B &lt;런&gt;</b>')
  })

  test('공식 홈페이지가 없으면 링크 없이 보낸다', () => {
    const [a] = plan(race({ homepage: null }), race({ homepage: null, registrationRaw: PERIOD }))
    expect(a.text).not.toContain('공식 홈페이지 열기')
  })
})

describe('접수 정보 변경 알림', () => {
  test('채워진 접수기간이 바뀌면 이전 값과 새 값을 담아 보낸다', () => {
    const [a, ...rest] = plan(
      race({ registrationRaw: PERIOD }),
      race({ registrationRaw: '2027년1월25일~2027년2월28일' }),
    )
    expect(rest).toEqual([])
    expect(a.kind).toBe('change')
    expect(a.text).toContain('🔁 <b>접수 정보 변경</b>')
    expect(a.text).toContain('접수기간 2027-01-18 ~ 2027-02-22 → <b>2027-01-25 ~ 2027-02-28</b>')
    expect(a.text).toContain('공식 홈페이지 열기')
  })

  test('공백만 다른 값은 변경으로 보지 않는다', () => {
    expect(
      plan(race({ registrationRaw: PERIOD }), race({ registrationRaw: ' 2027년1월18일 ~ 2027년2월22일 ' })),
    ).toEqual([])
  })

  test('같은 변경은 같은 key를 가져 중복 발송을 막을 수 있다', () => {
    const a = plan(race({ registrationRaw: PERIOD }), race({ registrationRaw: '2027년1월25일~2027년2월28일' }))[0]
    const b = plan(race({ registrationRaw: PERIOD }), race({ registrationRaw: '2027년1월25일~2027년2월28일' }))[0]
    const c = plan(race({ registrationRaw: PERIOD }), race({ registrationRaw: '2027년1월26일~2027년2월28일' }))[0]
    expect(a.key).toBe(b.key)
    expect(a.key).not.toBe(c.key)
  })
})

describe('오늘 접수 시작 알림', () => {
  const start = race({ registrationRaw: '2027년1월25일~2027년2월28일' })

  test('접수 시작일 당일에 보낸다. 접수 시각은 홈페이지에서 확인하라는 문구를 담는다', () => {
    const [a, ...rest] = plan(start, start, { today: '2027-01-25' })
    expect(rest).toEqual([])
    expect(a.kind).toBe('start')
    expect(a.key).toBe('2027-01-25')
    expect(a.text).toContain('⏰ <b>오늘 접수 시작</b>')
    expect(a.text).toContain('접수기간 2027-01-25 ~ 2027-02-28')
    expect(a.text).toContain('접수 시각은 공식 홈페이지에서 확인하세요.')
    expect(a.text).toContain('공식 홈페이지 열기')
  })

  test('시작일이 아닌 날에는 보내지 않는다', () => {
    expect(plan(start, start, { today: '2027-01-24' })).toEqual([])
    expect(plan(start, start, { today: '2027-01-26' })).toEqual([])
  })

  test('접수기간이 이미 알려져 있던 대회도 시작일이 아직 안 왔을 때 골랐다면 보낸다', () => {
    expect(plan(start, start, { today: '2027-01-25', favorites: [fav(1, '2026-12-17')] })).toHaveLength(1)
  })

  test('시작일 당일에 관심 대회로 골랐다면 보내지 않는다', () => {
    expect(plan(start, start, { today: '2027-01-25', favorites: [fav(1, '2027-01-25')] })).toEqual([])
  })

  test('관심 대회가 아니면 보내지 않는다', () => {
    expect(plan(start, start, { today: '2027-01-25', favorites: [] })).toEqual([])
  })

  test('갱신에서 접수기간이 막 공개된 날이 시작일이면 공개와 시작 알림을 둘 다 보낸다', () => {
    const kinds = plan(race(), start, { today: '2027-01-25' }).map((a) => a.kind).sort()
    expect(kinds).toEqual(['reveal', 'start'])
  })
})
