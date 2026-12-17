import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { PasswordGate } from '@/app/map/routes/password-gate'
import { RouteList, type RouteCard } from '@/app/map/routes/route-list'

afterEach(() => {
  cleanup()
  refresh.mockClear()
})

const card = (over: Partial<RouteCard> = {}): RouteCard => ({
  id: 'A'.repeat(22),
  name: '여의도–반포 한강 루프',
  distanceM: 14230,
  loop: true,
  updatedAt: '2026-12-13T16:30:00.000Z', // 한국시간 2026-12-14
  thumb: 'M10 10L50 50',
  ...over,
})

describe('내 경로 목록', () => {
  it('경로마다 이름, 거리, 루프/편도, 저장일(한국시간)과 불러오기·공유·삭제가 보인다', () => {
    render(<RouteList routes={[card(), card({ id: 'B'.repeat(22), name: '솔내천 편도', loop: false, distanceM: 3000 })]} deleteRoute={vi.fn()} />)
    expect(screen.getByText('저장한 경로 2개')).toBeTruthy()
    expect(screen.getByText('14.23 km · 루프 · 2026-12-14 저장')).toBeTruthy()
    expect(screen.getByText('3.00 km · 편도 · 2026-12-14 저장')).toBeTruthy()
    const first = screen.getAllByRole('article')[0]
    expect(within(first).getByRole('link', { name: '불러오기' }).getAttribute('href')).toBe(`/map?load=${'A'.repeat(22)}`)
    expect(within(first).getByRole('button', { name: '공유 링크 복사' })).toBeTruthy()
  })

  it('경로가 없으면 그리기로 안내한다', () => {
    render(<RouteList routes={[]} deleteRoute={vi.fn()} />)
    expect(screen.getByText(/저장한 경로가 없어요/)).toBeTruthy()
    expect(screen.getByRole('link', { name: '경로 그리기' }).getAttribute('href')).toBe('/map')
  })

  it('공유 링크 복사는 이 경로 하나를 여는 주소를 클립보드에 넣는다', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<RouteList routes={[card()]} deleteRoute={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '공유 링크 복사' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${location.origin}/map/r/${'A'.repeat(22)}`))
    expect(await screen.findByText('공유 링크를 복사했어요.')).toBeTruthy()
  })

  it('삭제는 공유 링크도 닫힌다는 확인을 거친 뒤에만 지운다', async () => {
    const deleteRoute = vi.fn(async () => 'deleted' as const)
    render(<RouteList routes={[card()]} deleteRoute={deleteRoute} />)
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    expect(screen.getByText('“여의도–반포 한강 루프”을(를) 삭제할까요? 이 경로의 공유 링크도 더 이상 열리지 않아요.')).toBeTruthy()
    expect(deleteRoute).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }))
    expect(deleteRoute).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(deleteRoute).toHaveBeenCalledWith('A'.repeat(22)))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })
})

describe('내 경로 비밀번호 잠금', () => {
  it('비밀번호가 틀리면 이유를 보여 주고 화면을 새로 읽지 않는다', async () => {
    const unlock = vi.fn(async () => ({ ok: false as const, reason: 'password' as const, message: '비밀번호가 맞지 않아요.' }))
    render(<PasswordGate unlock={unlock} />)
    expect(screen.getByText('내 경로는 비밀번호로 잠겨 있어요')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    expect(await screen.findByText('비밀번호가 맞지 않아요.')).toBeTruthy()
    expect(unlock).toHaveBeenCalledWith('nope')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('맞으면 화면을 새로 읽어 목록을 연다', async () => {
    const unlock = vi.fn(async () => ({ ok: true as const }))
    render(<PasswordGate unlock={unlock} />)
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'right' } })
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('5번 틀려 잠겼다는 안내도 그대로 보여 준다', async () => {
    const unlock = vi.fn(async () => ({ ok: false as const, reason: 'locked' as const, message: '비밀번호를 5번 틀려 잠시 잠겼어요. 15분 뒤에 다시 시도해 주세요.' }))
    render(<PasswordGate unlock={unlock} />)
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    expect(await screen.findByText(/5번 틀려 잠시 잠겼어요/)).toBeTruthy()
  })
})
