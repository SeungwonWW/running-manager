import Link from "next/link";

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-10">
      <h1 className="text-3xl font-bold tracking-tight text-emerald-700">러닝 매니저</h1>
      <nav className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/races"
          className="rounded-2xl border border-zinc-200 p-6 text-lg font-semibold shadow-sm hover:border-emerald-500"
        >
          대회
        </Link>
        <Link
          href="/map"
          className="rounded-2xl border border-zinc-200 p-6 text-lg font-semibold shadow-sm hover:border-emerald-500"
        >
          러너용 지도
        </Link>
      </nav>
    </main>
  );
}
