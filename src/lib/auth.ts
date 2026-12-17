import { createHmac, timingSafeEqual } from 'node:crypto'

/** 이 브라우저에서 비밀번호를 한 번 맞게 넣었다는 표시를 담는 쿠키 이름. */
export const UNLOCK_COOKIE = 'rm_unlock'

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function verifyPassword(input: string, expected: string | undefined): boolean {
  if (!expected) return false
  return safeEqual(input, expected)
}

/** 비밀번호에서 만든 표시 값. 비밀번호 자체는 들어 있지 않고, 비밀번호가 바뀌면 이전 표시는 무효가 된다. */
export function unlockToken(password: string): string {
  return createHmac('sha256', password).update('running-manager:unlock:v1').digest('hex')
}

export function isUnlockToken(token: string | undefined, password: string | undefined): boolean {
  if (!token || !password) return false
  return safeEqual(token, unlockToken(password))
}
