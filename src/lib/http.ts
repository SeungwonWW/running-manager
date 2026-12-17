const MAX_BYTES = 5 * 1024 * 1024

function labelFromHeader(contentType: string | null): string | null {
  const m = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType ?? '')
  return m ? m[1] : null
}

function labelFromMeta(bytes: Uint8Array): string | null {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096))
  const m = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)
  return m ? m[1] : null
}

function decode(bytes: Uint8Array, label: string | null): string {
  try {
    return new TextDecoder(label ?? 'utf-8').decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

/** 페이지를 읽어 글자로 돌려준다. 읽지 못하면(시간 초과, 연결 실패, 오류 응답) null. */
export async function fetchText(url: string, opts: { timeoutMs: number; charset?: string }): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(opts.timeoutMs),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; running-manager/1.0)', accept: 'text/html,*/*' },
    })
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length > MAX_BYTES) return null
    const label = opts.charset ?? labelFromHeader(res.headers.get('content-type')) ?? labelFromMeta(bytes)
    return decode(bytes, label)
  } catch {
    return null
  }
}
