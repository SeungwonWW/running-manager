import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AppNav } from '@/components/app-nav'

afterEach(cleanup)

describe('상단 메뉴', () => {
  test('러너용 지도가 배포돼 있으면 대회 / 러너용 지도가 보이고 지금 기능이 선택돼 보인다', () => {
    render(<AppNav current="races" mapEnabled />)
    const races = screen.getByRole('link', { name: '대회' })
    const map = screen.getByRole('link', { name: '러너용 지도' })
    expect(races.getAttribute('href')).toBe('/races')
    expect(map.getAttribute('href')).toBe('/map')
    expect(races.getAttribute('aria-current')).toBe('page')
    expect(map.getAttribute('aria-current')).toBeNull()
  })

  test('러너용 지도 화면에서는 러너용 지도가 선택돼 보인다', () => {
    render(<AppNav current="map" mapEnabled />)
    expect(screen.getByRole('link', { name: '러너용 지도' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: '대회' }).getAttribute('aria-current')).toBeNull()
  })

  test('러너용 지도가 아직 배포되지 않았으면 메뉴를 보이지 않는다', () => {
    render(<AppNav current="races" mapEnabled={false} />)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
