import Link from 'next/link'

const ITEMS = [
  { key: 'races', label: '대회', href: '/races' },
  { key: 'map', label: '러너용 지도', href: '/map' },
] as const

/** 상단 메뉴 "대회 / 러너용 지도". 러너용 지도가 배포되기 전에는 보이지 않는다. */
export function AppNav({ current, mapEnabled }: { current: 'races' | 'map'; mapEnabled: boolean }) {
  if (!mapEnabled) return null
  return (
    <nav aria-label="기능" className="mx-auto mb-2.5 flex w-full max-w-4xl gap-1 border-b border-line px-4">
      {ITEMS.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={item.key === current ? 'page' : undefined}
          className={`-mb-px border-b-2 px-3.5 py-2.5 text-sm no-underline ${item.key === current ? 'border-foreground font-semibold text-foreground' : 'border-transparent text-muted'}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
