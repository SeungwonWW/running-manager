import { isUnlockToken, verifyPassword } from '@/lib/auth'

export const MAX_FAILURES = 5
export const LOCK_MS = 15 * 60 * 1000
export const LOCKED_MESSAGE = '비밀번호를 5번 틀려 잠시 잠겼어요. 15분 뒤에 다시 시도해 주세요.'

/** 비밀번호 실패 기록을 보관하는 곳. */
export interface FailureLog {
  recordPasswordFailure(at: Date): Promise<void>
  /** since 이후에 쌓인 비밀번호 실패 횟수. */
  countPasswordFailures(since: Date): Promise<number>
  clearPasswordFailures(): Promise<void>
}

export type AccessResult = { ok: true } | { ok: false; reason: 'password' | 'locked'; message: string }

/**
 * 비밀번호(또는 이 브라우저에서 이미 비밀번호를 넣었다는 표시)가 맞는지 확인한다.
 * 쿠키가 없을 때 틀린 시도가 15분 안에 5번 쌓이면 잠그고, 맞게 넣으면 실패 기록을 지운다.
 * 관심 대회와 러너용 지도가 같은 비밀번호와 같은 잠금을 쓴다.
 */
export async function checkAccess(input: {
  log: FailureLog
  expectedPassword: string | undefined
  password?: string
  cookieToken?: string
  now?: Date
}): Promise<AccessResult> {
  if (isUnlockToken(input.cookieToken, input.expectedPassword)) return { ok: true }
  const now = input.now ?? new Date()
  if ((await input.log.countPasswordFailures(new Date(now.getTime() - LOCK_MS))) >= MAX_FAILURES) {
    return { ok: false, reason: 'locked', message: LOCKED_MESSAGE }
  }
  if (input.password === undefined || !verifyPassword(input.password, input.expectedPassword)) {
    // 비밀번호를 아예 보내지 않은 요청은 추측이 아니므로 실패로 세지 않는다.
    if (input.password !== undefined) await input.log.recordPasswordFailure(now)
    return { ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' }
  }
  await input.log.clearPasswordFailures()
  return { ok: true }
}
