import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RaceBoard, type SetFavorite } from '@/app/races/race-board'
import type { ViewRace } from '@/lib/races/view'

afterEach(cleanup)

const race = (no: number, over: Partial<ViewRace>): ViewRace => ({
  no,
  name: `대회${no}`,
  date: '2027-03-01',
  region: '서울',
  place: '여의도',
  kinds: ['하프', '10km'],
  registrationRaw: '',
  homepage: null,
  courseUrl: null,
  favorite: false,
  ...over,
})

const TODAY = '2026-12-17'
const races: ViewRace[] = [
  race(1, { name: '금산 송년 마라톤', date: '2026-12-19', region: '충남', place: '금산', registrationRaw: '2026년11월1일~2026년12월10일' }),
  race(2, { name: '경주 통포트레일', date: '2026-12-27', region: '경북', place: '경주남산', kinds: ['18km'] }),
  race(3, { name: '삼일절 마라톤', date: '2027-03-01', registrationRaw: '2026년10월6일~2027년3월1일' }),
  race(4, {
    name: '서울마라톤', date: '2027-03-21', homepage: 'http://seoul-marathon.com', courseUrl: 'http://seoul-marathon.com/course',
    registrationRaw: '2027년2월2일~2027년3월20일', favorite: true,
  }),
  race(5, { name: '영광광풍마라톤', date: '2027-03-28', region: '전남', registrationRaw: '2026년9월17일~2027년2월30일' }),
  race(6, { name: '기장바다마라톤', date: '2027-04-18', homepage: 'http://badarun.co.kr', registrationRaw: '2027년2월2일~2027년3월20일', favorite: true }),
]

const setup = (over: Partial<React.ComponentProps<typeof RaceBoard>> = {}) => {
  const setFavorite = vi.fn<SetFavorite>(async ({ add }) => ({ ok: true, favorite: add, notice: '추가했어요. 테스트 안내' }))
  render(<RaceBoard races={races} today={TODAY} updatedAt="2026-12-17 00:23" banner={null} unlocked={false} setFavorite={setFavorite} {...over} />)
  return { setFavorite }
}
const card = (name: string) => screen.getByRole('article', { name })

describe('대회 목록', () => {
  test('출처와 마지막 갱신 시각이 위에 보인다', () => {
    setup()
    expect(screen.getByText(/출처: 마라톤온라인/).textContent).toContain('마지막 갱신 2026-12-17 00:23')
  })

  test('날짜순으로 월 제목 아래 묶여 보인다', () => {
    setup()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['2026년 12월', '2027년 3월', '2027년 4월'])
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(
      races.map((r) => r.name),
    )
  })

  test('대회 카드에 날짜·요일, 지역·장소, 종목, 접수기간이 보인다', () => {
    setup()
    const c = within(card('금산 송년 마라톤'))
    expect(c.getByText('12.19')).toBeDefined()
    expect(c.getByText('토')).toBeDefined()
    expect(c.getByText('충남 · 금산')).toBeDefined()
    expect(c.getByText('하프')).toBeDefined()
    expect(c.getByText('접수 2026-11-01 ~ 2026-12-10')).toBeDefined()
  })

  test('접수 상태 배지가 오늘 날짜 기준으로 보인다', () => {
    setup()
    expect(within(card('경주 통포트레일')).getByText('접수 정보 없음')).toBeDefined()
    expect(within(card('경주 통포트레일')).getByText('접수 아직 공개되지 않음')).toBeDefined()
    expect(within(card('금산 송년 마라톤')).getByText('접수 마감')).toBeDefined()
    expect(within(card('삼일절 마라톤')).getByText('접수중')).toBeDefined()
    expect(within(card('서울마라톤')).getByText('접수 전')).toBeDefined()
    expect(within(card('영광광풍마라톤')).getByText('날짜 확인 필요')).toBeDefined()
  })

  test('날짜 확인 필요인 대회는 접수기간 원문을 그대로 보여준다', () => {
    setup()
    expect(within(card('영광광풍마라톤')).getByText('접수 2026년9월17일~2027년2월30일')).toBeDefined()
  })

  test('공식 홈페이지와 코스 보기 링크는 새 창으로 열린다. 코스가 없으면 코스 보기가 없다', () => {
    setup()
    const seoul = within(card('서울마라톤'))
    const home = seoul.getByRole('link', { name: '공식 홈페이지 ↗' })
    expect(home.getAttribute('href')).toBe('http://seoul-marathon.com')
    expect(home.getAttribute('target')).toBe('_blank')
    expect(home.getAttribute('rel')).toContain('noopener')
    const course = seoul.getByRole('link', { name: '코스 보기 ↗' })
    expect(course.getAttribute('href')).toBe('http://seoul-marathon.com/course')
    expect(course.getAttribute('target')).toBe('_blank')

    const bada = within(card('기장바다마라톤'))
    expect(bada.getByRole('link', { name: '공식 홈페이지 ↗' })).toBeDefined()
    expect(bada.queryByText(/코스/)).toBeNull()
  })

  test('대회일이 오늘(한국시간)보다 앞선 대회는 갱신이 늦어져도 보이지 않는다', () => {
    setup({ races: [...races, race(7, { name: '어제 끝난 대회', date: '2026-12-16' }), race(8, { name: '오늘 대회', date: TODAY })] })
    expect(screen.queryByRole('article', { name: '어제 끝난 대회' })).toBeNull()
    expect(screen.getByRole('article', { name: '오늘 대회' })).toBeDefined()
    expect(screen.getByText('오늘 이후 대회 7개')).toBeDefined()
  })

  test('갱신 실패 배너가 있으면 보이고, 없으면 보이지 않는다', () => {
    setup({ banner: '오늘 자정 갱신에 실패했습니다. 기준 안내' })
    expect(screen.getByRole('alert').textContent).toContain('오늘 자정 갱신에 실패했습니다.')
    cleanup()
    setup()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('탭, 월별 필터, 검색', () => {
  test('전체 탭에는 전체 월과 달마다 대회 수가 보이고, 달을 고르면 그달만 남는다', () => {
    setup()
    const months = screen.getByRole('group', { name: '월별 필터' })
    expect(within(months).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '전체 월', '2026년 12월2', '2027년 3월3', '2027년 4월1',
    ])
    expect(screen.getByText('오늘 이후 대회 6개')).toBeDefined()
    fireEvent.click(within(months).getByRole('button', { name: /2027년 3월/ }))
    expect(screen.getByText('2027년 3월 대회 3개')).toBeDefined()
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  test('관심 대회 탭에서는 월 버튼이 사라지고 관심 대회가 날짜순으로 보인다', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: /관심 대회 2/ }))
    expect(screen.queryByRole('group', { name: '월별 필터' })).toBeNull()
    expect(screen.getByText('관심 대회 2개')).toBeDefined()
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['서울마라톤', '기장바다마라톤'])
  })

  test('검색어로 대회명·지역·장소를 거르고, 결과가 없으면 안내한다', () => {
    setup()
    const box = screen.getByPlaceholderText('대회명·지역 검색')
    fireEvent.change(box, { target: { value: '전남' } })
    expect(screen.getAllByRole('article')).toHaveLength(1)
    fireEvent.change(box, { target: { value: '없는검색어' } })
    expect(screen.getByText('검색 결과가 없어요.')).toBeDefined()
  })

  test('관심 대회가 하나도 없으면 추가 방법을 안내한다', () => {
    setup({ races: races.map((r) => ({ ...r, favorite: false })) })
    fireEvent.click(screen.getByRole('button', { name: /관심 대회 0/ }))
    expect(screen.getByText('아직 관심 대회가 없어요. 목록에서 ☆ 관심을 눌러 추가하세요.')).toBeDefined()
  })
})

describe('관심 대회 변경', () => {
  const star = (name: string) => within(card(name)).getByRole('button', { name: /관심/ })

  test('이 브라우저에서 비밀번호를 아직 안 넣었으면 비밀번호 창이 뜨고, 맞으면 저장된다', async () => {
    const { setFavorite } = setup()
    fireEvent.click(star('경주 통포트레일'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('관심 대회로 추가')).toBeDefined()
    fireEvent.change(within(dialog).getByPlaceholderText('비밀번호'), { target: { value: 'pw' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '확인' }))
    await waitFor(() => expect(setFavorite).toHaveBeenCalledWith({ raceNo: 2, add: true, password: 'pw' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(star('경주 통포트레일').textContent).toBe('★ 관심 대회')
    expect(screen.getByRole('status').textContent).toContain('추가했어요. 테스트 안내')
  })

  test('비밀번호가 틀리면 이유가 보이고 아무것도 바뀌지 않는다', async () => {
    const setFavorite = vi.fn<SetFavorite>(async () => ({ ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' }))
    setup({ setFavorite })
    fireEvent.click(star('경주 통포트레일'))
    fireEvent.change(screen.getByPlaceholderText('비밀번호'), { target: { value: 'bad' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(await screen.findByText('비밀번호가 맞지 않아요.')).toBeDefined()
    expect(screen.getByRole('dialog')).toBeDefined()
    expect(star('경주 통포트레일').textContent).toBe('☆ 관심')
  })

  test('잠겼다는 응답이면 안내 문구를 창 안에 보여주고 창을 유지한다', async () => {
    const setFavorite = vi.fn<SetFavorite>(async () => ({ ok: false, reason: 'locked', message: '비밀번호를 5번 틀려 잠시 잠겼어요. 15분 뒤에 다시 시도해 주세요.' }))
    setup({ setFavorite })
    fireEvent.click(star('경주 통포트레일'))
    fireEvent.change(screen.getByPlaceholderText('비밀번호'), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(await screen.findByText(/5번 틀려 잠시 잠겼어요/)).toBeDefined()
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  test('한 번 맞게 넣은 뒤에는 다시 묻지 않고 바로 바뀐다', async () => {
    const { setFavorite } = setup()
    fireEvent.click(star('경주 통포트레일'))
    fireEvent.change(screen.getByPlaceholderText('비밀번호'), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(star('삼일절 마라톤'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(setFavorite).toHaveBeenLastCalledWith({ raceNo: 3, add: true }))
  })

  test('서버가 이미 비밀번호를 넣은 브라우저라고 알려주면 처음부터 묻지 않는다', async () => {
    const { setFavorite } = setup({ unlocked: true })
    fireEvent.click(star('서울마라톤'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(setFavorite).toHaveBeenCalledWith({ raceNo: 4, add: false }))
    await waitFor(() => expect(star('서울마라톤').textContent).toBe('☆ 관심'))
  })

  test('취소하면 아무것도 바뀌지 않는다', () => {
    const { setFavorite } = setup()
    fireEvent.click(star('경주 통포트레일'))
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(setFavorite).not.toHaveBeenCalled()
  })

  test('관심 대회 해제는 해제 제목으로 비밀번호를 받는다', () => {
    setup()
    fireEvent.click(star('서울마라톤'))
    expect(within(screen.getByRole('dialog')).getByText('관심 대회에서 해제')).toBeDefined()
  })
})
