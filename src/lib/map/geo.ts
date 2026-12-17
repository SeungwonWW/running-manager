export type LngLat = [number, number]

const EARTH_RADIUS_M = 6371008.8

/** 두 지점 사이 거리(미터). 구면 위의 최단 거리(haversine). */
export function distanceM(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180
  const dLat = (b[1] - a[1]) * rad
  const dLng = (b[0] - a[0]) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function lineLengthM(pts: LngLat[]): number {
  let sum = 0
  for (let i = 1; i < pts.length; i++) sum += distanceM(pts[i - 1], pts[i])
  return sum
}

/** 미터를 km 소수 둘째 자리 문자열로. */
export function formatKm(m: number): string {
  return (m / 1000).toFixed(2)
}
