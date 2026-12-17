import { UNLOCK_COOKIE, unlockToken } from '@/lib/auth'

type CookieSetter = { set(name: string, value: string, options: Record<string, unknown>): unknown }

/**
 * 이 브라우저를 쓰는 동안 다시 묻지 않도록 세션 쿠키를 남긴다.
 * 비밀번호가 아니라 그에 대한 서명 값만 담고, 자바스크립트에서는 읽을 수 없다.
 */
export function setUnlocked(cookieStore: CookieSetter, password: string) {
  cookieStore.set(UNLOCK_COOKIE, unlockToken(password), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  })
}
