import Link from 'next/link'

/** 러너용 지도 안의 화면 전환: 경로 그리기 / 내 경로. */
export function MapNav({ current }: { current: 'draw' | 'routes' }) {
  const item = (key: 'draw' | 'routes', label: string, href: string) => (
    <Link
      href={href}
      aria-current={key === current ? 'page' : undefined}
      className={`px-3.5 py-1.5 text-[13px] no-underline ${key === current ? 'bg-foreground text-white' : 'text-foreground'}`}
    >
      {label}
    </Link>
  )
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-2.5 pt-1.5">
      <h1 className="m-0 text-lg font-bold md:text-xl">러너용 지도</h1>
      <nav aria-label="러너용 지도" className="inline-flex overflow-hidden rounded-full border border-line bg-surface">
        {item('draw', '경로 그리기', '/map')}
        {item('routes', '내 경로', '/map/routes')}
      </nav>
    </div>
  )
}
