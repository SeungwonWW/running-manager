import { expect, test } from 'vitest'
import nextConfig from '../next.config'

test('홈(/)은 대회 목록 첫 화면(/races)으로 보낸다', async () => {
  const redirects = (await nextConfig.redirects?.()) ?? []
  expect(redirects).toContainEqual({ source: '/', destination: '/races', permanent: false })
})
