'use server'

import { cookies } from 'next/headers'
import { UNLOCK_COOKIE, unlockToken } from '@/lib/auth'
import { getStore } from '@/lib/db/client'
import { kstDate } from '@/lib/kst'
import { changeFavorite, type ChangeFavoriteResult } from '@/lib/races/favorites'

export async function setFavoriteAction(input: { raceNo: number; add: boolean; password?: string }): Promise<ChangeFavoriteResult> {
  // Server Action은 화면 밖에서도 POST로 부를 수 있으므로 입력을 직접 확인한다.
  if (
    !input ||
    !Number.isInteger(input.raceNo) ||
    typeof input.add !== 'boolean' ||
    (input.password !== undefined && (typeof input.password !== 'string' || input.password.length > 200))
  ) {
    return { ok: false, reason: 'not-found', message: '요청이 올바르지 않아요.' }
  }

  const expectedPassword = process.env.APP_PASSWORD
  const cookieStore = await cookies()
  const result = await changeFavorite({
    store: getStore(),
    expectedPassword,
    password: input.password,
    cookieToken: cookieStore.get(UNLOCK_COOKIE)?.value,
    raceNo: input.raceNo,
    add: input.add,
    today: kstDate(new Date()),
  })

  if (result.ok && expectedPassword) {
    // 세션 쿠키: 이 브라우저를 쓰는 동안 다시 묻지 않는다. 비밀번호가 아니라 그에 대한 서명 값만 담는다.
    cookieStore.set(UNLOCK_COOKIE, unlockToken(expectedPassword), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    })
  }
  return result
}
