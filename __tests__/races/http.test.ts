import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { fetchText } from '@/lib/http'

const euckr = readFileSync(join(__dirname, '..', 'fixtures/roadrun/view-41942.euckr.html'))
const meta = Buffer.from('<meta http-equiv="Content-Type" content="text/html; charset=euc-kr">', 'latin1')

let server: Server
let base: string
beforeAll(async () => {
  server = createServer((req, res) => {
    switch (req.url) {
      case '/header':
        res.writeHead(200, { 'content-type': 'text/html; charset=EUC-KR' }).end(euckr)
        break
      case '/meta':
        res.writeHead(200, { 'content-type': 'text/html' }).end(Buffer.concat([meta, euckr]))
        break
      case '/plain':
        res.writeHead(200, { 'content-type': 'text/html' }).end(euckr)
        break
      case '/utf8':
        res.writeHead(200, { 'content-type': 'text/html' }).end('<p>한글 코스</p>')
        break
      case '/redirect':
        res.writeHead(302, { location: '/utf8' }).end()
        break
      case '/slow':
        setTimeout(() => res.writeHead(200).end('late'), 600)
        break
      default:
        res.writeHead(404).end('nope')
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('웹 페이지 읽기', () => {
  test('응답 헤더의 charset으로 해석한다', async () => {
    expect(await fetchText(`${base}/header`, { timeoutMs: 2000 })).toContain('2027 제11회 새해일출런')
  })

  test('헤더에 charset이 없으면 meta 태그의 charset으로 해석한다', async () => {
    expect(await fetchText(`${base}/meta`, { timeoutMs: 2000 })).toContain('2027 제11회 새해일출런')
  })

  test('charset을 지정하면 그것을 우선한다', async () => {
    expect(await fetchText(`${base}/plain`, { timeoutMs: 2000, charset: 'euc-kr' })).toContain('2027 제11회 새해일출런')
  })

  test('charset 표시가 없으면 UTF-8로 읽는다', async () => {
    expect(await fetchText(`${base}/utf8`, { timeoutMs: 2000 })).toBe('<p>한글 코스</p>')
  })

  test('리다이렉트를 따라간다', async () => {
    expect(await fetchText(`${base}/redirect`, { timeoutMs: 2000 })).toBe('<p>한글 코스</p>')
  })

  test('404와 시간 초과는 null이다', async () => {
    expect(await fetchText(`${base}/missing`, { timeoutMs: 2000 })).toBeNull()
    expect(await fetchText(`${base}/slow`, { timeoutMs: 100 })).toBeNull()
  })

  test('연결할 수 없는 주소는 null이다', async () => {
    expect(await fetchText('http://127.0.0.1:1/x', { timeoutMs: 1000 })).toBeNull()
  })
})
