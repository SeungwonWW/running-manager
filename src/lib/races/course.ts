import { decodeEntities, stripTags } from '@/lib/html'

const ANCHOR = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi
const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i

function hrefOf(attrs: string): string | null {
  const m = HREF.exec(attrs)
  const value = m ? (m[1] ?? m[2] ?? m[3]) : null
  return value === null ? null : decodeEntities(value).trim()
}

/** 공식 홈페이지 첫 화면에서 링크 글자에 "코스"가 들어간 첫 링크를 찾는다. */
export function findCourseLink(html: string, baseUrl: string): string | null {
  const baseTag = /<base\b([^>]*)>/i.exec(html)
  let base = baseUrl
  if (baseTag) {
    const href = hrefOf(baseTag[1])
    if (href) {
      try {
        base = new URL(href, baseUrl).href
      } catch {}
    }
  }
  for (const m of html.matchAll(ANCHOR)) {
    if (!stripTags(m[2]).includes('코스')) continue
    const href = hrefOf(m[1])
    if (!href || href.startsWith('#')) continue
    try {
      const url = new URL(href, base)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href
    } catch {}
  }
  return null
}
