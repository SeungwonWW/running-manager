import { describe, expect, it } from 'vitest'
import { isShareId, newShareId, parseSavePayload, thumbPath } from '@/lib/map/route-data'

const seg = (a: [number, number], b: [number, number], mode: 'path' | 'line' = 'path') => ({ mode, pts: [a, b] })
const valid = () => ({
  name: '여의도–반포',
  route: { start: [127, 37.5], mids: [], end: { p: [127, 37.51], mode: 'path' } },
  segs: [seg([127, 37.5], [127, 37.51])],
})

describe('저장 요청 검증', () => {
  it('올바른 경로는 받고, 거리는 경로선에서 서버가 계산한다', () => {
    const r = parseSavePayload({ ...valid(), distanceM: 1 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.distanceM).toBeCloseTo(1111.95, 0)
      expect(r.loop).toBe(false)
      expect(r.value.name).toBe('여의도–반포')
    }
  })

  it('출발과 도착이 같은 곳이면 루프다', () => {
    const p = valid()
    p.route.end = { p: [127, 37.5], mode: 'line' }
    p.segs = [seg([127, 37.5], [127, 37.5], 'line')]
    const r = parseSavePayload(p)
    expect(r.ok && r.loop).toBe(true)
  })

  it('이름은 필수이고 최대 40자다', () => {
    expect(parseSavePayload({ ...valid(), name: '   ' })).toEqual({ ok: false, message: '경로 이름을 입력하세요.' })
    expect(parseSavePayload({ ...valid(), name: 'a'.repeat(41) }).ok).toBe(false)
    expect(parseSavePayload({ ...valid(), name: 'a'.repeat(40) }).ok).toBe(true)
  })

  it('경로선이 한 구간도 없으면 저장할 수 없다', () => {
    const r = parseSavePayload({ name: 'x', route: { start: [127, 37.5], mids: [], end: null }, segs: [] })
    expect(r.ok).toBe(false)
  })

  it('구간 수가 핀 수와 맞지 않거나 좌표·방식이 잘못되면 거부한다', () => {
    expect(parseSavePayload({ ...valid(), segs: [] }).ok).toBe(false)
    expect(parseSavePayload({ ...valid(), segs: [seg([127, 37.5], [200, 37.51])] }).ok).toBe(false)
    expect(parseSavePayload({ ...valid(), segs: [{ mode: 'fly', pts: [[127, 37.5], [127, 37.51]] }] }).ok).toBe(false)
    expect(parseSavePayload({ ...valid(), segs: [{ mode: 'path', pts: [[127, 37.5]] }] }).ok).toBe(false)
    expect(parseSavePayload(null).ok).toBe(false)
    expect(parseSavePayload('x').ok).toBe(false)
  })

  it('점이 너무 많은 요청은 거부한다', () => {
    const pts = Array.from({ length: 20001 }, (_, i) => [127 + i * 1e-6, 37.5])
    expect(parseSavePayload({ ...valid(), segs: [{ mode: 'path', pts }] }).ok).toBe(false)
  })

  it('덮어쓸 경로 번호는 공유 번호 형식이어야 한다', () => {
    const id = newShareId()
    expect(parseSavePayload({ ...valid(), overwriteId: id }).ok).toBe(true)
    expect(parseSavePayload({ ...valid(), overwriteId: 'abc' }).ok).toBe(false)
  })
})

describe('공유 번호', () => {
  it('짐작할 수 없는 긴 무작위 값이고 매번 다르다', () => {
    const a = newShareId(), b = newShareId()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(isShareId(a)).toBe(true)
  })

  it('몇 글자를 바꾼 값이나 이상한 값은 형식 검사에서 걸러진다', () => {
    expect(isShareId('short')).toBe(false)
    expect(isShareId('a'.repeat(21) + '/')).toBe(false)
    expect(isShareId(undefined)).toBe(false)
  })
})

describe('썸네일', () => {
  it('경로선을 정해진 크기 안에 맞춘 SVG 경로로 만든다', () => {
    const d = thumbPath([seg([127, 37.5], [127.01, 37.51])], 100, 80)
    expect(d).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/)
    const nums = d.match(/[\d.]+/g)!.map(Number)
    expect(Math.max(...nums)).toBeLessThanOrEqual(100)
  })
  it('경로선이 없으면 빈 문자열이다', () => {
    expect(thumbPath([], 100, 80)).toBe('')
  })
})
