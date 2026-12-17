'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import type { unlockAction } from '../actions'

/** 내 경로는 비밀번호로 잠겨 있다. 맞게 넣으면 이 브라우저를 쓰는 동안 다시 묻지 않는다. */
export function PasswordGate({ unlock }: { unlock: typeof unlockAction }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    try {
      const r = await unlock(password)
      if (r.ok) router.refresh()
      else setError(r.message)
    } catch {
      setError('확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto my-10 w-[min(360px,92%)] rounded-xl border border-line bg-surface p-5 text-center">
      <b>내 경로는 비밀번호로 잠겨 있어요</b>
      <input
        type="password"
        aria-label="비밀번호"
        placeholder="비밀번호"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mb-1.5 mt-3 w-full rounded-lg border border-line px-2.5 py-2.5 text-base"
      />
      {error && <p role="alert" className="text-xs text-[#c62828]">{error}</p>}
      <button type="submit" disabled={pending} className="mt-2 w-full rounded-lg border border-foreground bg-foreground px-2.5 py-2.5 text-[13px] text-white disabled:opacity-40">열기</button>
    </form>
  )
}
