import { isUnlockToken, verifyPassword } from '@/lib/auth'
import { parsePeriod, registrationStatus } from './period'
import type { RaceStore } from './store'

export type ChangeFavoriteResult =
  | { ok: true; favorite: boolean; notice: string }
  | { ok: false; reason: 'password' | 'locked' | 'not-found'; message: string }

const MAX_FAILURES = 5
const LOCK_MS = 15 * 60 * 1000
const LOCKED_MESSAGE = '비밀번호를 5번 틀려 잠시 잠겼어요. 15분 뒤에 다시 시도해 주세요.'

function addedNotice(raw: string, today: string): string {
  const period = parsePeriod(raw)
  switch (registrationStatus(period, today)) {
    case 'none':
      return '추가했어요. 접수 정보가 공개되면 텔레그램으로 알려드릴게요.'
    case 'check':
      return '추가했어요. 날짜를 확인할 수 없어 접수 시작일 알림은 보낼 수 없어요.'
    case 'before':
      return `추가했어요. 접수 시작일(${period.start}) 자정에 알려드릴게요.`
    default:
      return '추가했어요. 이미 접수가 시작됐거나 끝나서 보낼 알림이 없어요.'
  }
}

/**
 * 관심 대회를 추가하거나 해제한다. 비밀번호(또는 이 브라우저에서 이미 비밀번호를 넣었다는 표시)가
 * 맞아야만 저장소를 바꾼다.
 */
export async function changeFavorite(input: {
  store: RaceStore
  expectedPassword: string | undefined
  password?: string
  cookieToken?: string
  raceNo: number
  add: boolean
  today: string
  /** 잠금 시간 판단에 쓰는 지금 시각. 기본은 실제 현재 시각. */
  now?: Date
}): Promise<ChangeFavoriteResult> {
  const { store, expectedPassword } = input
  if (!isUnlockToken(input.cookieToken, expectedPassword)) {
    // 이미 비밀번호를 넣은 브라우저(쿠키)가 아니면 비밀번호로 확인한다. 틀린 시도가 5번 쌓이면 15분 동안 잠근다.
    const now = input.now ?? new Date()
    if ((await store.countPasswordFailures(new Date(now.getTime() - LOCK_MS))) >= MAX_FAILURES) {
      return { ok: false, reason: 'locked', message: LOCKED_MESSAGE }
    }
    if (input.password === undefined || !verifyPassword(input.password, expectedPassword)) {
      // 비밀번호를 아예 보내지 않은 요청은 추측이 아니므로 실패로 세지 않는다.
      if (input.password !== undefined) await store.recordPasswordFailure(now)
      return { ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' }
    }
    await store.clearPasswordFailures()
  }

  if (!input.add) {
    await store.removeFavorite(input.raceNo)
    return { ok: true, favorite: false, notice: '관심 대회에서 해제했어요. 더 이상 알림을 보내지 않아요.' }
  }

  const race = (await store.listRaces()).find((r) => r.no === input.raceNo)
  if (!race) return { ok: false, reason: 'not-found', message: '목록에 없는 대회예요.' }
  await store.addFavorite(race.no, input.today)
  return { ok: true, favorite: true, notice: addedNotice(race.registrationRaw, input.today) }
}
