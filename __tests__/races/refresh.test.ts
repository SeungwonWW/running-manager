import { beforeEach, describe, expect, test } from 'vitest'
import { runRefresh, type FetchText } from '@/lib/races/refresh'
import { createStore, type RaceStore } from '@/lib/races/store'
import { createTestDb } from '../helpers/testdb'

type Entry = { no: number; m: number; d: number }
type Detail = {
  name: string
  date: string // YYYY년M월D일
  kinds?: string
  region?: string
  place?: string
  reg?: string
  home?: string | null
}

const listHtml = (rows: Entry[]) =>
  '<!--리스트 시작-->' +
  rows
    .map(
      (r) =>
        `<tr><td><div><b><font size="4" face="Arial, Helvetica, sans-serif">${r.m}/${r.d}</font></b></div></td>` +
        `<td><a href="javascript:open_window('win', 'view.php?no=${r.no}', 0)">대회${r.no}</a></td></tr><tr><td><hr></td></tr>`,
    )
    .join('') +
  '<!--리스트 끝-->'

const row = (label: string, value: string) =>
  `<tr><td><p align="center">${label}</p>\n</td>\n<td width="430">${value}</td></tr>`

const detailHtml = (d: Detail) =>
  '<table>' +
  row('대회명', `<p><B>${d.name}</B></p>`) +
  row('대회일시', `<p>${d.date} 출발시간:08:00</p>`) +
  row('대회종목', d.kinds ?? '하프,10km') +
  row('대회지역', d.region ?? '서울') +
  row('대회장소', `<p>${d.place ?? '여의도'}</p>`) +
  row('접수기간', d.reg ?? '') +
  row('홈페이지', d.home === null ? '<p></p>' : `<p>http://<a href="${d.home ?? 'http://race1.kr'}" target="_new">x</a></p>`) +
  '</table>'

class World {
  lists = new Map<number, Entry[] | 'fail'>()
  details = new Map<number, Detail | 'fail'>()
  homepages = new Map<string, string | 'fail'>()
  sent: string[] = []
  sendFails = false
  requested: string[] = []

  fetchText: FetchText = async (url) => {
    this.requested.push(url)
    const list = /list\.php\?syear_key=(\d{4})/.exec(url)
    if (list) {
      const v = this.lists.get(Number(list[1])) ?? []
      return v === 'fail' ? null : listHtml(v)
    }
    const view = /view\.php\?no=(\d+)/.exec(url)
    if (view) {
      const v = this.details.get(Number(view[1]))
      return !v || v === 'fail' ? null : detailHtml(v)
    }
    const v = this.homepages.get(url)
    return v === undefined || v === 'fail' ? null : v
  }

  send = async (text: string) => {
    if (this.sendFails) throw new Error('telegram down')
    this.sent.push(text)
  }
}

const at = (iso: string) => () => new Date(iso)
// 한국시간 2026-12-18 00:10
const DAY1 = '2026-12-17T15:10:00Z'
const DAY2 = '2026-12-18T15:10:00Z'
const PERIOD = '2027년1월18일~2027년2월22일'

let world: World
let store: RaceStore
const run = (iso: string) => runRefresh({ now: at(iso), fetchText: world.fetchText, store, send: world.send })

beforeEach(async () => {
  world = new World()
  store = createStore(await createTestDb())
  world.lists.set(2026, [
    { no: 9, m: 12, d: 5 }, // 이미 지난 대회
    { no: 1, m: 12, d: 28 },
  ])
  world.lists.set(2027, [{ no: 2, m: 3, d: 7 }])
  world.details.set(9, { name: '지난 대회', date: '2026년12월5일' })
  world.details.set(1, { name: '연말 대회', date: '2026년12월28일', reg: PERIOD })
  world.details.set(2, { name: '봄 대회', date: '2027년3월7일', kinds: '풀,하프', region: '부산', place: '광안리' })
  world.homepages.set('http://race1.kr', '<a href="/course">코스안내</a>')
})

describe('갱신: 대회 정보 읽기', () => {
  test('오늘 이후 대회만 올해와 다음 해 목록에서 읽어 저장한다', async () => {
    const result = await run(DAY1)
    expect(result).toMatchObject({ ok: true, raceCount: 2, detailFailures: 0 })
    const races = (await store.listRaces()).sort((a, b) => a.no - b.no)
    expect(races.map((r) => [r.no, r.name, r.date])).toEqual([
      [1, '연말 대회', '2026-12-28'],
      [2, '봄 대회', '2027-03-07'],
    ])
    expect(races[1]).toMatchObject({ kinds: ['풀', '하프'], region: '부산', place: '광안리', registrationRaw: '' })
    expect(world.requested.some((u) => u.includes('no=9'))).toBe(false)
  })

  test('공식 홈페이지의 코스 링크를 대회에 연결한다', async () => {
    await run(DAY1)
    const race = (await store.listRaces()).find((r) => r.no === 1)
    expect(race?.courseUrl).toBe('http://race1.kr/course')
  })

  test('한국시간 날짜로 오늘을 정한다 (UTC로는 전날이어도 한국은 대회 당일)', async () => {
    world.lists.set(2026, [
      { no: 9, m: 12, d: 17 }, // UTC 기준으로는 오늘이지만 한국시간으로는 어제
      { no: 1, m: 12, d: 18 },
    ])
    world.details.set(1, { name: '당일 대회', date: '2026년12월18일' })
    await run(DAY1) // 한국시간 12/18 00:10
    expect((await store.listRaces()).map((r) => r.no).sort()).toEqual([1, 2])
  })

  test('목록에서 사라진 대회는 저장소에서 빠지고 알림도 멈춘다', async () => {
    await store.addFavorite(1, '2026-12-17')
    await run(DAY1)
    world.lists.set(2026, [{ no: 9, m: 12, d: 5 }])
    await run(DAY2)
    expect((await store.listRaces()).map((r) => r.no)).toEqual([2])
  })
})

describe('갱신: 일부 읽기 실패', () => {
  test('상세를 읽지 못한 대회는 직전 정보를 유지하고 나머지는 계속 갱신한다', async () => {
    await run(DAY1)
    world.details.set(1, 'fail')
    world.details.set(2, { name: '봄 대회(수정)', date: '2027년3월7일' })
    const result = await run(DAY2)
    expect(result).toMatchObject({ ok: true, detailFailures: 1 })
    const races = await store.listRaces()
    expect(races.find((r) => r.no === 1)?.name).toBe('연말 대회')
    expect(races.find((r) => r.no === 2)?.name).toBe('봄 대회(수정)')
  })

  test('새 대회의 상세를 읽지 못하면 접수 정보를 모르므로 다음 갱신까지 저장하지 않는다', async () => {
    world.details.set(2, 'fail')
    const result = await run(DAY1)
    expect(result.detailFailures).toBe(1)
    expect((await store.listRaces()).map((r) => r.no)).toEqual([1])
  })

  test('공식 홈페이지를 그날 읽지 못하면 직전 코스 링크를 유지한다', async () => {
    await run(DAY1)
    world.homepages.set('http://race1.kr', 'fail')
    await run(DAY2)
    expect((await store.listRaces()).find((r) => r.no === 1)?.courseUrl).toBe('http://race1.kr/course')
  })

  test('공식 홈페이지를 읽었는데 코스 링크가 사라졌으면 코스 보기도 없앤다', async () => {
    await run(DAY1)
    world.homepages.set('http://race1.kr', '<a href="/intro">소개</a>')
    await run(DAY2)
    expect((await store.listRaces()).find((r) => r.no === 1)?.courseUrl).toBeNull()
  })

  test('공식 홈페이지를 읽지 못해도 접수 정보 알림 판단은 계속한다', async () => {
    await store.addFavorite(2, '2026-12-17')
    await run(DAY1)
    world.homepages.set('http://race1.kr', 'fail')
    world.details.set(2, { name: '봄 대회', date: '2027년3월7일', reg: PERIOD, home: 'http://race2.kr' })
    await run(DAY2)
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]).toContain('접수 정보 공개')
  })
})

describe('갱신: 시간 예산', () => {
  test('상세 읽기가 시간 예산을 넘기면 남은 대회는 건너뛰고(직전 정보 유지) 갱신은 끝까지 마친다', async () => {
    world.lists.set(2027, [
      { no: 2, m: 3, d: 7 },
      { no: 3, m: 3, d: 8 },
      { no: 4, m: 3, d: 9 },
    ])
    world.details.set(3, { name: '셋째', date: '2027년3월8일' })
    world.details.set(4, { name: '넷째', date: '2027년3월9일' })
    let t = Date.parse(DAY1)
    // now()를 부를 때마다 100초가 지난다. 예산(230초)을 넘긴 뒤의 상세는 읽지 않아야 한다.
    const now = () => new Date((t += 100_000))
    const result = await runRefresh({ now, fetchText: world.fetchText, store, send: world.send })
    expect(result.ok).toBe(true)
    expect(result.detailFailures).toBeGreaterThan(0)
    const detailUrls = world.requested.filter((u) => u.includes('view.php'))
    expect(detailUrls.length).toBeLessThan(4)
  })
})

describe('갱신: 알림', () => {
  test('접수 정보 공개 알림은 갱신이 다시 실행돼도 한 번만 보낸다', async () => {
    await run(DAY1)
    await store.addFavorite(2, '2026-12-18')
    world.details.set(2, { name: '봄 대회', date: '2027년3월7일', reg: PERIOD })
    const first = await run(DAY2)
    const again = await run(DAY2)
    expect(first.alertsSent).toBe(1)
    expect(again.alertsSent).toBe(0)
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]).toContain('<b>봄 대회</b>')
  })

  test('관심 대회가 아니거나 해제한 대회에는 알림이 없다', async () => {
    await run(DAY1)
    world.details.set(2, { name: '봄 대회', date: '2027년3월7일', reg: PERIOD })
    await run(DAY2)
    expect(world.sent).toEqual([])
    await store.addFavorite(1, '2026-12-17')
    await store.removeFavorite(1)
    world.details.set(1, { name: '연말 대회', date: '2026년12월28일', reg: '2027년1월20일~2027년2월1일' })
    await run('2026-12-19T15:10:00Z')
    expect(world.sent).toEqual([])
  })

  test('채워진 접수기간이 바뀌면 변경 알림을 보낸다', async () => {
    await store.addFavorite(1, '2026-12-17')
    await run(DAY1)
    world.details.set(1, { name: '연말 대회', date: '2026년12월28일', reg: '2027년1월25일~2027년2월28일' })
    await run(DAY2)
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]).toContain('접수 정보 변경')
    expect(world.sent[0]).toContain('2027-01-18 ~ 2027-02-22 → <b>2027-01-25 ~ 2027-02-28</b>')
  })

  test('접수 시작일 자정 갱신에서 오늘 접수 시작 알림을 한 번 보낸다', async () => {
    world.details.set(2, { name: '봄 대회', date: '2027년3월7일', reg: PERIOD })
    await store.addFavorite(2, '2026-12-17')
    await run(DAY1)
    // 한국시간 2027-01-18 00:10
    const start = '2027-01-17T15:10:00Z'
    await run(start)
    await run(start)
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]).toContain('오늘 접수 시작')
  })

  test('텔레그램 발송에 실패하면 기록을 돌려놓아 다음 갱신에서 다시 보낸다', async () => {
    await run(DAY1)
    await store.addFavorite(2, '2026-12-18')
    world.details.set(2, { name: '봄 대회', date: '2027년3월7일', reg: PERIOD })
    world.sendFails = true
    const failed = await run(DAY2)
    expect(failed).toMatchObject({ ok: true, alertsSent: 0, alertFailures: 1 })
    world.sendFails = false
    // 대회 정보는 이미 새 값으로 저장됐지만 알림은 보내지 못했으므로 다시 시도해야 한다
    const retry = await run('2026-12-19T15:10:00Z')
    expect(retry.alertsSent).toBe(1)
    expect(world.sent[0]).toContain('접수 정보 공개')
  })
})

describe('갱신: 실패', () => {
  test('올해 목록에서 대회를 하나도 읽지 못하면 형식이 바뀐 것으로 보고 실패 처리한다', async () => {
    await run(DAY1)
    world.lists.set(2026, [])
    const result = await run(DAY2)
    expect(result.ok).toBe(false)
    expect((await store.listRaces()).map((r) => r.no).sort()).toEqual([1, 2])
  })

  test('목록을 읽지 못하면 실패로 기록하고 저장된 대회는 그대로 둔다', async () => {
    await run(DAY1)
    world.lists.set(2027, 'fail')
    const result = await run(DAY2)
    expect(result.ok).toBe(false)
    expect((await store.listRaces()).map((r) => r.no).sort()).toEqual([1, 2])
    const { latest, lastOk } = await store.latestRuns()
    expect(latest?.ok).toBe(false)
    expect(lastOk?.ok).toBe(true)
  })

  test('갱신이 실패하면 텔레그램으로 실패 사실을 같은 날 한 번만 알린다', async () => {
    world.lists.set(2026, 'fail')
    await run(DAY1)
    await run('2026-12-17T16:10:00Z') // 같은 한국 날짜에 다시 실패
    expect(world.sent).toHaveLength(1)
    expect(world.sent[0]).toContain('대회 정보 갱신 실패')
    await run(DAY2) // 다음 날은 다시 알린다
    expect(world.sent).toHaveLength(2)
  })

  test('성공한 갱신은 실행 기록을 남긴다', async () => {
    await run(DAY1)
    const { latest } = await store.latestRuns()
    expect(latest).toMatchObject({ ok: true })
    expect(latest?.finishedAt).toBeInstanceOf(Date)
  })
})
