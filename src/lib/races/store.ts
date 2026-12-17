import { and, count, desc, eq, gt, isNotNull, isNull, lt, notInArray } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { alertLog, favorites, passwordFailures, races, refreshRuns } from '@/lib/db/schema'
import type * as schema from '@/lib/db/schema'
import type { FavoriteRow, RaceSnapshot } from './alerts'

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

export type RunSummary = {
  id: number
  startedAt: Date
  finishedAt: Date | null
  ok: boolean | null
  error: string | null
}

export type RunResult = {
  ok: boolean
  error?: string
  raceCount?: number
  detailFailures?: number
  alertsSent?: number
  alertFailures?: number
}

export interface RaceStore {
  listRaces(): Promise<RaceSnapshot[]>
  listFavorites(): Promise<FavoriteRow[]>
  addFavorite(raceNo: number, addedOn: string): Promise<void>
  removeFavorite(raceNo: number): Promise<void>
  /** races를 저장하고, keepNos에 없는 대회는 지운다. */
  saveRaces(races: RaceSnapshot[], keepNos: number[]): Promise<void>
  /** 처음 차지하면 true. 이미 있으면 false. */
  claimAlert(raceNo: number, kind: string, key: string): Promise<boolean>
  markAlertSent(raceNo: number, kind: string, key: string): Promise<void>
  releaseAlert(raceNo: number, kind: string, key: string): Promise<void>
  startRun(now: Date): Promise<number>
  finishRun(id: number, now: Date, result: RunResult): Promise<void>
  latestRuns(): Promise<{ latest: RunSummary | null; lastOk: RunSummary | null }>
  recordPasswordFailure(at: Date): Promise<void>
  /** since 이후에 쌓인 비밀번호 실패 횟수. */
  countPasswordFailures(since: Date): Promise<number>
  clearPasswordFailures(): Promise<void>
}

const toSummary = (r: typeof refreshRuns.$inferSelect): RunSummary => ({
  id: r.id,
  startedAt: r.startedAt,
  finishedAt: r.finishedAt,
  ok: r.ok,
  error: r.error,
})

export function createStore(db: Db): RaceStore {
  return {
    async listRaces() {
      const rows = await db.select().from(races)
      return rows.map(({ updatedAt, ...r }) => {
        void updatedAt
        return r
      })
    },

    async listFavorites() {
      const rows = await db.select().from(favorites)
      return rows.map((f) => ({ raceNo: f.raceNo, addedOn: f.addedOn }))
    },

    async addFavorite(raceNo, addedOn) {
      await db.insert(favorites).values({ raceNo, addedOn }).onConflictDoNothing()
    },

    async removeFavorite(raceNo) {
      await db.delete(favorites).where(eq(favorites.raceNo, raceNo))
    },

    async saveRaces(list, keepNos) {
      for (const race of list) {
        await db
          .insert(races)
          .values(race)
          .onConflictDoUpdate({
            target: races.no,
            set: { ...race, updatedAt: new Date() },
          })
      }
      if (keepNos.length === 0) await db.delete(races)
      else await db.delete(races).where(notInArray(races.no, keepNos))
    },

    async claimAlert(raceNo, kind, key) {
      const rows = await db
        .insert(alertLog)
        .values({ raceNo, kind, key })
        .onConflictDoUpdate({
          target: [alertLog.raceNo, alertLog.kind, alertLog.key],
          set: { claimedAt: new Date() },
          // 차지만 하고 보내지 못한 채 10분 넘게 남은 기록만 다시 차지한다.
          setWhere: and(isNull(alertLog.sentAt), lt(alertLog.claimedAt, new Date(Date.now() - 10 * 60 * 1000))),
        })
        .returning({ id: alertLog.id })
      return rows.length > 0
    },

    async markAlertSent(raceNo, kind, key) {
      await db
        .update(alertLog)
        .set({ sentAt: new Date() })
        .where(and(eq(alertLog.raceNo, raceNo), eq(alertLog.kind, kind), eq(alertLog.key, key)))
    },

    async releaseAlert(raceNo, kind, key) {
      await db
        .delete(alertLog)
        .where(and(eq(alertLog.raceNo, raceNo), eq(alertLog.kind, kind), eq(alertLog.key, key)))
    },

    async startRun(now) {
      const [row] = await db.insert(refreshRuns).values({ startedAt: now }).returning({ id: refreshRuns.id })
      return row.id
    },

    async finishRun(id, now, result) {
      await db
        .update(refreshRuns)
        .set({
          finishedAt: now,
          ok: result.ok,
          error: result.error ?? null,
          raceCount: result.raceCount ?? null,
          detailFailures: result.detailFailures ?? null,
          alertsSent: result.alertsSent ?? null,
          alertFailures: result.alertFailures ?? null,
        })
        .where(eq(refreshRuns.id, id))
    },

    async latestRuns() {
      const [latest] = await db.select().from(refreshRuns).orderBy(desc(refreshRuns.startedAt), desc(refreshRuns.id)).limit(1)
      const [lastOk] = await db
        .select()
        .from(refreshRuns)
        .where(and(eq(refreshRuns.ok, true), isNotNull(refreshRuns.finishedAt)))
        .orderBy(desc(refreshRuns.finishedAt))
        .limit(1)
      return { latest: latest ? toSummary(latest) : null, lastOk: lastOk ? toSummary(lastOk) : null }
    },

    async recordPasswordFailure(at) {
      await db.insert(passwordFailures).values({ failedAt: at })
    },

    async countPasswordFailures(since) {
      const [row] = await db.select({ n: count() }).from(passwordFailures).where(gt(passwordFailures.failedAt, since))
      return row.n
    },

    async clearPasswordFailures() {
      await db.delete(passwordFailures)
    },
  }
}
