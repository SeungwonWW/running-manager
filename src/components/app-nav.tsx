import Link from 'next/link'

const ITEMS = [
  { key: 'races', label: '대회', href: '/races' },
  { key: 'map', label: '러너용 지도', href: '/map' },
] as const

/** 로고마크: 앞으로 기울어진 두 개의 스트라이드 쉐브론. */
function Mark() {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="size-8">
      <defs>
        <linearGradient id="pm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a45" />
          <stop offset="1" stopColor="#ff3d00" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#pm-g)" />
      <path d="M9 10.5 15.5 16 9 21.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.5 10.5 23 16l-6.5 5.5" fill="none" stroke="#c6f432" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 브랜드: PACEMATE — 매일 곁에서 페이스를 맞춰 주는 러닝 메이트. */
function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <Mark />
      <span className="flex flex-col leading-none">
        <span className="font-[family-name:var(--font-geist-sans)] text-[17px] font-black italic tracking-[-0.02em] text-white">
          PACE<span className="text-primary">MATE</span>
        </span>
        <span className="mt-1 text-[10px] font-medium tracking-[0.08em] text-white/45">러닝 대회 · 코스 플래너</span>
      </span>
    </span>
  )
}

/** 상단 바와 메뉴 "대회 / 러너용 지도". 러너용 지도가 배포되기 전에는 메뉴 없이 브랜드만 보인다. */
export function AppNav({ current, mapEnabled }: { current: 'races' | 'map'; mapEnabled: boolean }) {
  return (
    <header className="sticky top-0 z-40 mb-3 border-b border-white/[0.06] bg-ink/[0.97] backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Brand />
        {mapEnabled ? (
          <nav aria-label="기능" className="flex gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-1">
            {ITEMS.map((item) => {
              const active = item.key === current
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] no-underline ${active ? 'bg-white font-semibold text-ink shadow-sm' : 'text-white/60 hover:text-white'}`}
                >
                  {active ? <span aria-hidden className="size-1.5 rounded-full bg-primary" /> : null}
                  {item.label}
                </Link>
              )
            })}
          </nav>
        ) : null}
      </div>
      <div aria-hidden className="pace-line h-[2px]" />
    </header>
  )
}
