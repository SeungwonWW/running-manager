import { describe, expect, test } from 'vitest'
import { isUnlockToken, unlockToken, verifyPassword } from '@/lib/auth'

describe('비밀번호', () => {
  test('맞는 비밀번호만 통과한다', () => {
    expect(verifyPassword('correct horse', 'correct horse')).toBe(true)
    expect(verifyPassword('correct hors', 'correct horse')).toBe(false)
    expect(verifyPassword('', 'correct horse')).toBe(false)
  })

  test('서버에 비밀번호가 설정되지 않았으면 무엇도 통과하지 못한다', () => {
    expect(verifyPassword('', undefined)).toBe(false)
    expect(verifyPassword('anything', '')).toBe(false)
  })
})

describe('이 브라우저에서 비밀번호를 넣었다는 표시', () => {
  test('표시 값에 비밀번호가 들어 있지 않다', () => {
    expect(unlockToken('correct horse')).not.toContain('correct')
  })

  test('같은 비밀번호에서 만든 표시만 통과한다', () => {
    const token = unlockToken('pw-one')
    expect(isUnlockToken(token, 'pw-one')).toBe(true)
    expect(isUnlockToken(token, 'pw-two')).toBe(false)
    expect(isUnlockToken('garbage', 'pw-one')).toBe(false)
    expect(isUnlockToken(undefined, 'pw-one')).toBe(false)
  })

  test('비밀번호가 없으면 표시도 통과하지 못한다', () => {
    expect(isUnlockToken(unlockToken(''), '')).toBe(false)
    expect(isUnlockToken(unlockToken(''), undefined)).toBe(false)
  })
})
