'use server'

import { cookies } from 'next/headers'
import { UNLOCK_COOKIE } from '@/lib/auth'
import { getRouteStore, getStore } from '@/lib/db/client'
import { deleteRouteFor, saveRouteFor, unlockFor, type SaveResult } from '@/lib/map/service'
import { setUnlocked } from '@/lib/unlock-cookie'

const MAX_PASSWORD = 200
const badPassword = (p: unknown) => p !== undefined && (typeof p !== 'string' || p.length > MAX_PASSWORD)

/** 비밀번호를 넣어 이 브라우저의 내 경로를 연다. */
export async function unlockAction(password: string): Promise<{ ok: true } | { ok: false; reason: 'password' | 'locked'; message: string }> {
  if (badPassword(password)) return { ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' }
  const expectedPassword = process.env.APP_PASSWORD
  const cookieStore = await cookies()
  const r = await unlockFor({ log: getStore(), expectedPassword, password, cookieToken: cookieStore.get(UNLOCK_COOKIE)?.value })
  if (r.ok && expectedPassword) setUnlocked(cookieStore, expectedPassword)
  return r
}

/** 경로를 저장한다. 요청 내용은 서버에서 다시 확인한다. */
export async function saveRouteAction(input: { payload: unknown; password?: string }): Promise<SaveResult> {
  if (!input || badPassword(input.password)) return { ok: false, reason: 'invalid', message: '요청이 올바르지 않아요.' }
  const expectedPassword = process.env.APP_PASSWORD
  const cookieStore = await cookies()
  const r = await saveRouteFor({
    routes: getRouteStore(),
    log: getStore(),
    expectedPassword,
    password: input.password,
    cookieToken: cookieStore.get(UNLOCK_COOKIE)?.value,
    payload: input.payload,
  })
  if (r.ok && expectedPassword) setUnlocked(cookieStore, expectedPassword)
  return r
}

export async function deleteRouteAction(id: string): Promise<'deleted' | 'locked' | 'not-found'> {
  const cookieStore = await cookies()
  return deleteRouteFor({
    routes: getRouteStore(),
    expectedPassword: process.env.APP_PASSWORD,
    cookieToken: cookieStore.get(UNLOCK_COOKIE)?.value,
    id,
  })
}
