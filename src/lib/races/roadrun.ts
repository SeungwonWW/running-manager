import { decodeEntities, stripTags } from '@/lib/html'

export type ListEntry = { no: number; date: string }
export type RaceDetail = {
  name: string
  date: string | null
  kinds: string[]
  region: string
  place: string
  /** 접수기간 원문. 비어 있으면 빈 문자열. */
  registrationRaw: string
  homepage: string | null
}

export function decodeHtml(bytes: Uint8Array, label: string): string {
  return new TextDecoder(label).decode(bytes)
}

const pad = (n: number | string) => String(n).padStart(2, '0')

export function parseList(html: string, year: number): ListEntry[] {
  const seen = new Set<number>()
  const out: ListEntry[] = []
  const row = /<font size="4" face="Arial, Helvetica, sans-serif">(\d{1,2})\/(\d{1,2})<\/font>[\s\S]*?view\.php\?no=(\d+)/g
  for (const m of html.matchAll(row)) {
    const no = Number(m[3])
    if (seen.has(no)) continue
    seen.add(no)
    out.push({ no, date: `${year}-${pad(m[1])}-${pad(m[2])}` })
  }
  return out
}

function cell(html: string, label: string): string | null {
  const m = new RegExp(`<p align="center">${label}</p>\\s*</td>\\s*<td[^>]*>([\\s\\S]*?)</td>`).exec(html)
  return m ? m[1] : null
}

export function parseDetail(html: string): RaceDetail | null {
  const nameCell = cell(html, '대회명')
  if (nameCell === null) return null
  const text = (label: string) => stripTags(cell(html, label) ?? '').trim()

  const dateMatch = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(text('대회일시'))
  const home = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/i.exec(cell(html, '홈페이지') ?? '')

  return {
    name: stripTags(nameCell).trim(),
    date: dateMatch ? `${dateMatch[1]}-${pad(dateMatch[2])}-${pad(dateMatch[3])}` : null,
    kinds: text('대회종목').split(',').map((k) => k.trim()).filter(Boolean),
    region: text('대회지역'),
    place: text('대회장소'),
    registrationRaw: text('접수기간'),
    homepage: home ? decodeEntities(home[1]).trim() : null,
  }
}
