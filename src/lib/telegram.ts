const ATTEMPTS = 3

/** 텔레그램 봇으로 본인 대화방에 HTML 메시지를 보낸다. 실패하면 던지며, 오류에는 토큰을 싣지 않는다. */
export function createTelegramSender(opts: {
  token: string
  chatId: string
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}): (text: string) => Promise<void> {
  const doFetch = opts.fetchImpl ?? fetch
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const url = `https://api.telegram.org/bot${opts.token}/sendMessage`

  return async (text) => {
    let lastError = '알 수 없는 오류'
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      let retryable = true
      try {
        const res = await doFetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: opts.chatId,
            text,
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
          }),
          signal: AbortSignal.timeout(15_000),
        })
        if (res.ok) return
        const body = (await res.json().catch(() => ({}))) as { description?: string }
        lastError = `텔레그램 응답 ${res.status}${body.description ? `: ${body.description}` : ''}`
        retryable = res.status >= 500 || res.status === 429
      } catch (error) {
        lastError = `텔레그램 연결 실패: ${(error instanceof Error ? error.message : String(error)).split(opts.token).join('***')}`
      }
      if (!retryable || attempt === ATTEMPTS) break
      await sleep(attempt * 1000)
    }
    throw new Error(lastError)
  }
}
