import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { decodeHtml, parseDetail, parseList } from '@/lib/races/roadrun'

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures/roadrun', name))

describe('마라톤온라인 목록', () => {
  test('연도 목록에서 대회 번호와 대회일을 읽는다', () => {
    const html = fixture('list-2027-excerpt.html').toString('utf-8')
    expect(parseList(html, 2027)).toEqual([
      { no: 41942, date: '2027-01-01' },
      { no: 41940, date: '2027-01-03' },
      { no: 42027, date: '2027-01-04' },
    ])
  })

  test('대회가 없는 목록은 빈 배열이다', () => {
    expect(parseList('<html>없음</html>', 2028)).toEqual([])
  })
})

describe('마라톤온라인 상세', () => {
  const html = decodeHtml(fixture('view-41942.euckr.html'), 'euc-kr')

  test('EUC-KR 상세 페이지의 한글이 깨지지 않는다', () => {
    expect(html).toContain('대회명')
  })

  test('대회 정보 필드를 읽는다', () => {
    expect(parseDetail(html)).toEqual({
      name: '2027 제11회 새해일출런',
      date: '2027-01-01',
      kinds: ['하프', '10km', '5km'],
      region: '서울',
      place: '신정교하부육상트랙구장',
      registrationRaw: '2026년10월28일~2026년12월14일',
      homepage: 'http://www.xn--zl2bt5ndwfh3g20k.kr/',
    })
  })

  test('접수기간 칸이 비어 있으면 빈 문자열이다', () => {
    const empty = html.replace('2026년10월28일~2026년12월14일', '')
    expect(parseDetail(empty)?.registrationRaw).toBe('')
  })

  test('홈페이지 칸에 링크가 없으면 홈페이지는 null이다', () => {
    const noLink = html.replace(/<a href="http:\/\/www\.xn--zl2bt5ndwfh3g20k\.kr\/"[^>]*>[^<]*<\/a>/, '')
    expect(parseDetail(noLink)?.homepage).toBeNull()
  })

  test('홈페이지는 http(s) 주소만 받고, 스킴 없는 주소는 http://를 붙인다', () => {
    const withHome = (href: string) => parseDetail(html.replace('http://www.xn--zl2bt5ndwfh3g20k.kr/', href))?.homepage
    expect(withHome('javascript:alert(1)')).toBeNull()
    expect(withHome('data:text/html,hi')).toBeNull()
    expect(withHome('ftp://x.kr/a')).toBeNull()
    expect(withHome('www.example.com/run')).toBe('http://www.example.com/run')
    expect(withHome('HTTPS://Example.com/run')).toBe('HTTPS://Example.com/run')
  })

  test('상세 페이지가 아니면 null이다', () => {
    expect(parseDetail('<html>접속 오류</html>')).toBeNull()
  })
})
