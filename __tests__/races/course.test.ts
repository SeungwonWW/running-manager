import { describe, expect, test } from 'vitest'
import { findCourseLink } from '@/lib/races/course'

const base = 'http://soaam.example.kr/index.html'

describe('코스 안내 링크 찾기', () => {
  test('링크 글자에 코스가 들어간 첫 링크를 돌려준다', () => {
    const html = `<a href="/intro">대회소개</a><a href="/course.php">코스안내</a><a href="/course2">코스 변경 공지</a>`
    expect(findCourseLink(html, base)).toBe('http://soaam.example.kr/course.php')
  })

  test('링크 안의 태그를 벗기고 글자를 본다', () => {
    expect(findCourseLink(`<a href="c.html"><span>대회 <b>코스</b></span></a>`, base)).toBe(
      'http://soaam.example.kr/c.html',
    )
  })

  test('절대 주소는 그대로 쓴다', () => {
    expect(findCourseLink(`<a href="https://other.kr/course">코스</a>`, base)).toBe('https://other.kr/course')
  })

  test('코스 링크가 없으면 null이다', () => {
    expect(findCourseLink(`<a href="/a">소개</a><a href="/b">접수</a>`, base)).toBeNull()
  })

  test('이동할 수 없는 링크(# 또는 javascript)는 건너뛰고 다음 코스 링크를 쓴다', () => {
    const html = `<a href="#">코스</a><a href="javascript:go()">코스</a><a href="/real">코스 안내</a>`
    expect(findCourseLink(html, base)).toBe('http://soaam.example.kr/real')
  })

  test('링크가 아닌 본문 글자의 코스는 무시한다', () => {
    expect(findCourseLink(`<p>코스는 아래 참고</p><a href="/x">접수</a>`, base)).toBeNull()
  })

  test('base 태그가 있으면 그 주소를 기준으로 풀어 쓴다', () => {
    expect(findCourseLink(`<base href="http://cdn.kr/app/"><a href="course">코스</a>`, base)).toBe(
      'http://cdn.kr/app/course',
    )
  })
})
