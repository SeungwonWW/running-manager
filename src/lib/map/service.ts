import { checkAccess, type AccessResult, type FailureLog } from '@/lib/access'
import { isUnlockToken } from '@/lib/auth'
import { isShareId, newShareId, parseSavePayload, thumbPath } from './route-data'
import type { RouteStore, SavedRoute } from './store'

/** 비밀번호 확인에 쓰는 값. cookieToken은 이 브라우저가 이미 비밀번호를 넣었다는 표시다. */
export type Gate = { expectedPassword: string | undefined; cookieToken?: string; now?: Date }

export type SaveResult =
  | { ok: true; id: string; overwritten: boolean; notice?: string }
  | { ok: false; reason: 'invalid' | 'password' | 'locked'; message: string }

export type RouteSummary = { id: string; name: string; distanceM: number; loop: boolean; updatedAt: Date; thumb: string }

const THUMB_W = 192
const THUMB_H = 144

const unlocked = (g: Gate) => isUnlockToken(g.cookieToken, g.expectedPassword)

/** 이름 등 입력을 먼저 확인하고(틀려도 비밀번호 실패로 세지 않는다), 비밀번호가 맞을 때만 저장한다. */
export async function saveRouteFor(input: Gate & {
  routes: RouteStore
  log: FailureLog
  password?: string
  payload: unknown
  newId?: () => string
}): Promise<SaveResult> {
  const parsed = parseSavePayload(input.payload)
  if (!parsed.ok) return { ok: false, reason: 'invalid', message: parsed.message }

  const access = await checkAccess({
    log: input.log,
    expectedPassword: input.expectedPassword,
    password: input.password,
    cookieToken: input.cookieToken,
    now: input.now,
  })
  if (!access.ok) return access

  const { name, route, segs, overwriteId } = parsed.value
  const fields = { name, route, segs, distanceM: parsed.distanceM, loop: parsed.loop }
  const now = input.now ?? new Date()
  if (overwriteId && (await input.routes.updateRoute(overwriteId, fields, now))) {
    return { ok: true, id: overwriteId, overwritten: true }
  }
  const id = (input.newId ?? newShareId)()
  await input.routes.createRoute(id, fields, now)
  return overwriteId
    ? { ok: true, id, overwritten: false, notice: '불러온 경로가 삭제돼 새 경로로 저장했어요.' }
    : { ok: true, id, overwritten: false }
}

/** 내 경로 화면용 비밀번호 확인. */
export async function unlockFor(input: Gate & { log: FailureLog; password?: string }): Promise<AccessResult> {
  return checkAccess({ log: input.log, expectedPassword: input.expectedPassword, password: input.password, cookieToken: input.cookieToken, now: input.now })
}

/** 비밀번호를 넣은 브라우저에게만 목록을 준다. 아니면 null. */
export async function listRoutesFor(input: Gate & { routes: RouteStore }): Promise<RouteSummary[] | null> {
  if (!unlocked(input)) return null
  return (await input.routes.listRoutes()).map((r) => ({
    id: r.id,
    name: r.name,
    distanceM: r.distanceM,
    loop: r.loop,
    updatedAt: r.updatedAt,
    thumb: thumbPath(r.segs, THUMB_W, THUMB_H),
  }))
}

/** 불러오기. 저장한 경로선을 그대로 돌려준다. */
export async function getRouteFor(input: Gate & { routes: RouteStore; id: unknown }): Promise<SavedRoute | null | 'locked'> {
  if (!unlocked(input)) return 'locked'
  return isShareId(input.id) ? input.routes.getRoute(input.id) : null
}

export async function deleteRouteFor(input: Gate & { routes: RouteStore; id: unknown }): Promise<'deleted' | 'locked' | 'not-found'> {
  if (!unlocked(input)) return 'locked'
  if (!isShareId(input.id)) return 'not-found'
  return (await input.routes.deleteRoute(input.id)) ? 'deleted' : 'not-found'
}

/** 공유 링크로 여는 경로. 비밀번호가 필요 없다. 번호 형식이 다르거나 지워졌으면 null. */
export async function sharedRoute(routes: RouteStore, id: unknown): Promise<SavedRoute | null> {
  return isShareId(id) ? routes.getRoute(id) : null
}
