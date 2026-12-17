import type { ReactNode } from 'react'
import type { Route, Seg } from '@/lib/map/editor'
import type { LngLat } from '@/lib/map/geo'

export type SearchMark = { p: LngLat; name: string }
/** 지도를 가운데로 옮기라는 요청. n이 바뀔 때마다 한 번씩 옮긴다. */
export type MapFocus = { p: LngLat; zoom: number; n: number }

export type MapViewProps = {
  route: Route
  segs: Seg[]
  searchMark?: SearchMark | null
  /** 자전거도로 레이어를 켤지. */
  bike?: boolean
  /** 지도를 살짝 눌렀을 때(끄는 동안은 아님). 없으면 보기 전용이다. */
  onTap?: (p: LngLat) => void
  focus?: MapFocus | null
  /** 경로 전체가 보이도록 맞춘다(공유받은 경로 화면). */
  fit?: boolean
  /** 지도 위에 겹쳐 올릴 버튼들. */
  children?: ReactNode
}
