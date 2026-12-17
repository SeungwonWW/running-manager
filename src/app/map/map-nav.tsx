import Link from 'next/link'

/** 러너용 지도 안의 화면 전환: 경로 그리기 / 내 경로. */
export function MapNav({ current }: { current: 'draw' | 'routes' }) {
  const item = (key: 'draw' | 'routes', label: string, href: string) => (
    <Link
      href={href}
      aria-current={key === current ? 'page' : undefined}
      className={`rounded-full px-3.5 py-1.5 text-[13px] no-underline ${key === current ? 'bg-primary font-semibold text-white shadow-sm' : 'text-foreground hover:bg-primary-soft'}`}
    >
      {label}
    </Link>
  )
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-1.5">
      <div>
        <p className="m-0 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Route Builder</p>
        <h1 className="m-0 text-xl font-extrabold tracking-tight md:text-2xl">러너용 지도</h1>
      </div>
      <nav aria-label="러너용 지도" className="inline-flex gap-1 rounded-full border border-line bg-surface p-1 shadow-sm">
        {item('draw', '경로 그리기', '/map')}
        {item('routes', '내 경로', '/map/routes')}
      </nav>
    </div>
  )
}
