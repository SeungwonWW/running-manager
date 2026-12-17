import { describe, expect, it } from 'vitest'
import { distanceM, formatKm, lineLengthM, type LngLat } from '@/lib/map/geo'

describe('거리 계산', () => {
  it('위도 0.01도는 약 1,112m다 (알려진 지구 둘레 값)', () => {
    expect(distanceM([127, 37], [127, 37.01])).toBeCloseTo(1111.95, 0)
  })

  it('같은 점 사이 거리는 0이다', () => {
    expect(distanceM([127, 37], [127, 37])).toBe(0)
  })

  it('경로선 전체 길이는 구간 길이의 합이다', () => {
    const pts: LngLat[] = [[127, 37], [127, 37.01], [127, 37.02]]
    expect(lineLengthM(pts)).toBeCloseTo(2223.9, 0)
  })

  it('점이 하나이거나 없으면 길이는 0이다', () => {
    expect(lineLengthM([])).toBe(0)
    expect(lineLengthM([[127, 37]])).toBe(0)
  })

  it('km는 소수 둘째 자리까지 보여 준다', () => {
    expect(formatKm(0)).toBe('0.00')
    expect(formatKm(7234)).toBe('7.23')
    expect(formatKm(7236)).toBe('7.24')
    expect(formatKm(12000)).toBe('12.00')
  })
})
