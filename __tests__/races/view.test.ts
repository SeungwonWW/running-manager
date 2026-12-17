import { describe, expect, test } from 'vitest'
import { countText, emptyMessage, filterRaces, groupByMonth, monthButtons, type ViewRace } from '@/lib/races/view'

const r = (no: number, date: string, over: Partial<ViewRace> = {}): ViewRace => ({
  no,
  name: `대회${no}`,
  date,
  region: '서울',
  place: '여의도',
  kinds: ['10km'],
  registrationRaw: '',
  homepage: null,
  courseUrl: null,
  favorite: false,
  ...over,
})

const races = [
  r(1, '2026-12-19', { name: '금산 송년 마라톤', region: '충남', place: '금산인삼엑스포' }),
  r(2, '2027-03-01', { name: '삼일절 마라톤', favorite: true }),
  r(3, '2027-03-21', { name: '서울마라톤', favorite: true }),
  r(4, '2027-05-16', { name: '시민마라톤', region: '부산', place: '광안리' }),
]

describe('월별 필터', () => {
  test('대회가 있는 달마다 버튼과 대회 수가 나온다', () => {
    expect(monthButtons(races)).toEqual([
      { key: '2026-12', label: '2026년 12월', count: 1 },
      { key: '2027-03', label: '2027년 3월', count: 2 },
      { key: '2027-05', label: '2027년 5월', count: 1 },
    ])
  })

  test('달을 고르면 그달 대회만 남는다', () => {
    const rows = filterRaces({ races, tab: 'all', month: '2027-03', query: '' })
    expect(rows.map((x) => x.no)).toEqual([2, 3])
  })

  test('관심 대회 탭에서는 월 선택이 적용되지 않는다', () => {
    const rows = filterRaces({ races, tab: 'fav', month: '2027-05', query: '' })
    expect(rows.map((x) => x.no)).toEqual([2, 3])
  })
})

describe('검색', () => {
  test('대회명, 지역, 장소에 포함되는지로 거른다', () => {
    const q = (query: string) => filterRaces({ races, tab: 'all', month: '', query }).map((x) => x.no)
    expect(q('송년')).toEqual([1])
    expect(q('부산')).toEqual([4])
    expect(q('광안리')).toEqual([4])
    expect(q('없는대회')).toEqual([])
  })

  test('검색어 앞뒤 공백은 무시한다', () => {
    expect(filterRaces({ races, tab: 'all', month: '', query: ' 부산 ' }).map((x) => x.no)).toEqual([4])
  })

  test('날짜순으로 정렬해 돌려준다', () => {
    const shuffled = [races[3], races[0], races[2], races[1]]
    expect(filterRaces({ races: shuffled, tab: 'all', month: '', query: '' }).map((x) => x.no)).toEqual([1, 2, 3, 4])
  })
})

describe('월별 묶음과 문구', () => {
  test('월 제목 아래로 묶는다', () => {
    expect(groupByMonth(races).map((g) => [g.label, g.races.map((x) => x.no)])).toEqual([
      ['2026년 12월', [1]],
      ['2027년 3월', [2, 3]],
      ['2027년 5월', [4]],
    ])
  })

  test('개수 문구', () => {
    expect(countText({ tab: 'all', month: '', n: 4 })).toBe('오늘 이후 대회 4개')
    expect(countText({ tab: 'all', month: '2027-03', n: 2 })).toBe('2027년 3월 대회 2개')
    expect(countText({ tab: 'fav', month: '2027-03', n: 2 })).toBe('관심 대회 2개')
  })

  test('빈 결과 문구', () => {
    expect(emptyMessage({ tab: 'all', query: '' })).toBe('검색 결과가 없어요.')
    expect(emptyMessage({ tab: 'all', query: '가' })).toBe('검색 결과가 없어요.')
    expect(emptyMessage({ tab: 'fav', query: '가' })).toBe('검색 결과가 없어요.')
    expect(emptyMessage({ tab: 'fav', query: '' })).toBe('아직 관심 대회가 없어요. 목록에서 ☆ 관심을 눌러 추가하세요.')
  })
})
