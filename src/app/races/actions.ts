'use server'

import { cookies } from 'next/headers'
import { UNLOCK_COOKIE } from '@/lib/auth'
import { getStore } from '@/lib/db/client'
import { kstDate } from '@/lib/kst'
import { setUnlocked } from '@/lib/unlock-cookie'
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

  if (result.ok && expectedPassword) setUnlocked(cookieStore, expectedPassword)

  return result
}
