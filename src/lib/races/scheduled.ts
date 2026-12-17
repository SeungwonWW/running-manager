import { getStore } from '@/lib/db/client'
import { fetchText } from '@/lib/http'
import { createTelegramSender } from '@/lib/telegram'
import { runRefresh, type RefreshResult } from './refresh'

/** 실제 접점(마라톤온라인, Neon, 텔레그램)으로 매일 갱신을 한 번 돌린다. */
export async function runScheduledRefresh(): Promise<RefreshResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!token || !chatId) throw new Error('TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID 환경 변수가 필요해요.')
  return runRefresh({
    now: () => new Date(),
    fetchText,
    store: getStore(),
    send: createTelegramSender({ token, chatId }),
  })
}
