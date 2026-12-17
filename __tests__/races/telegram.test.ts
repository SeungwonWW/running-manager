import { describe, expect, test, vi } from 'vitest'
import { createTelegramSender } from '@/lib/telegram'

const TOKEN = '123:SECRET-TOKEN'
const ok = () => new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 })

function sender(fetchImpl: typeof fetch) {
  return createTelegramSender({ token: TOKEN, chatId: '4242', fetchImpl, sleep: async () => {} })
}

describe('텔레그램 발송', () => {
  test('봇 API로 대화방에 HTML 메시지를 보낸다', async () => {
    const fetchImpl = vi.fn(async () => ok())
    await sender(fetchImpl as unknown as typeof fetch)('<b>안녕</b>')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`)
    expect(JSON.parse(init.body as string)).toEqual({
      chat_id: '4242',
      text: '<b>안녕</b>',
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    })
  })

  test('일시적으로 실패하면 다시 시도해 보낸다', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(new Response('{"ok":false}', { status: 502 }))
      .mockResolvedValueOnce(ok())
    await sender(fetchImpl as unknown as typeof fetch)('hi')
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  test('세 번 모두 실패하면 던진다', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"ok":false}', { status: 500 }))
    await expect(sender(fetchImpl as unknown as typeof fetch)('hi')).rejects.toThrow()
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  test('요청이 잘못된 경우(400)는 다시 시도하지 않는다', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ ok: false, description: 'chat not found' }), { status: 400 }),
    )
    await expect(sender(fetchImpl as unknown as typeof fetch)('hi')).rejects.toThrow('chat not found')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  test('오류 메시지에 봇 토큰이 드러나지 않는다', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error(`fetch failed https://api.telegram.org/bot${TOKEN}/sendMessage`))
    const error = await sender(fetchImpl as unknown as typeof fetch)('hi').catch((e: Error) => e)
    expect((error as Error).message).not.toContain('SECRET-TOKEN')
  })
})
