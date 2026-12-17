import { createOsmRouter } from './routing'
import { createNaverSearch } from './search'

let router: ReturnType<typeof createOsmRouter> | undefined

/** OSM 경로 서버 호출은 이 프로세스에서 한 번에 하나씩, 최소 간격을 두고 보낸다. */
export function getOsmRouter() {
  return (router ??= createOsmRouter({
    fetchFn: fetch,
    userAgent: 'running-manager/0.1 (personal running route planner; contact via GitHub SeungwonWW/running-manager)',
  }))
}

export function getNaverSearch() {
  return createNaverSearch(
    {
      hubId: process.env.NAVER_HUB_SEARCH_CLIENT_ID,
      hubSecret: process.env.NAVER_HUB_SEARCH_CLIENT_SECRET,
      mapsId: process.env.NEXT_PUBLIC_NCP_MAPS_CLIENT_ID,
      mapsSecret: process.env.NCP_MAPS_CLIENT_SECRET,
    },
    fetch,
  )
}
