const KST_OFFSET_MS = 9 * 60 * 60 * 1000

/** 한국시간 기준 YYYY-MM-DD. */
export function kstDate(now: Date): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10)
}

/** 한국시간 기준 YYYY-MM-DD HH:mm. */
export function kstDateTime(date: Date): string {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ')
}
