import { handleSchedule } from '@vercel/schedules'
import { runScheduledRefresh } from '@/lib/races/scheduled'

// Hobby 플랜 한 번 실행의 최대 시간(5분).
export const maxDuration = 300

/** Vercel Schedules(refresh-races)가 매일 한국시간 00:00~00:15에 부른다. 공개 URL이 없는 private function이다. */
export const POST = handleSchedule(async (metadata) => {
  const result = await runScheduledRefresh()
  console.log(`refresh ${metadata.executionId}`, JSON.stringify(result))
  // 실패는 Vercel 실행 기록에도 남도록 오류로 알린다. 텔레그램 실패 알림은 갱신 안에서 이미 보냈다.
  if (!result.ok) throw new Error(result.error ?? '갱신에 실패했어요.')
  if (result.alertFailures > 0) throw new Error(`알림 ${result.alertFailures}건을 보내지 못했어요.`)
})
