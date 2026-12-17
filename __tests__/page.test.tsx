import { expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import Page from '@/app/page'

test('홈 화면에 서비스 이름과 두 기능 메뉴가 보인다', () => {
  render(<Page />)
  expect(screen.getByRole('heading', { level: 1, name: '러닝 매니저' })).toBeDefined()
  expect(screen.getByRole('link', { name: '대회' })).toBeDefined()
  expect(screen.getByRole('link', { name: '러너용 지도' })).toBeDefined()
})
