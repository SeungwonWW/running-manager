This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## 대회 접수 알림 (docs/specs/race-registration-alert)

- 환경 변수(Vercel과 `.env.local`): `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `APP_PASSWORD`
- DB 스키마 적용: `npm run db:migrate` (스키마를 바꾸면 `npm run db:generate`로 마이그레이션을 만든 뒤 적용)
- 매일 갱신: Vercel Schedules `refresh-races` (한국시간 00:00~00:15). 지금 한 번 돌리려면 `vercel schedules invoke refresh-races`
- 배포 후 90일 점검: `docs/specs/race-registration-alert/check-alerts` (놓친 대회 목록과 PASS/FAIL)
- 러너용 지도를 배포하면 `src/lib/features.ts`의 `MAP_ENABLED`를 `true`로 바꿔 상단 메뉴를 보이게 한다.

## 러너용 지도 (docs/specs/runner-route-map)

- 환경 변수(Vercel과 `.env.local`): `NEXT_PUBLIC_NCP_MAPS_CLIENT_ID`, `NCP_MAPS_CLIENT_SECRET`, `NAVER_HUB_SEARCH_CLIENT_ID`, `NAVER_HUB_SEARCH_CLIENT_SECRET`
- NCP Maps Application 서비스 URL에 `http://localhost:3000`과 배포 도메인을 등록해야 지도가 뜬다. 개발 서버는 3000번 포트로 연다.
- DB 스키마 적용: `npm run db:migrate` (`routes` 테이블)
