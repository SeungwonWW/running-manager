import { boolean, doublePrecision, index, integer, jsonb, pgTable, serial, text, timestamp, unique } from 'drizzle-orm/pg-core'
import type { Route, Seg } from '@/lib/map/editor'

/** 마라톤온라인에서 읽은 오늘 이후 대회. 마지막 성공 갱신 기준. */
export const races = pgTable('races', {
  no: integer('no').primaryKey(),
  name: text('name').notNull(),
  date: text('date').notNull(), // YYYY-MM-DD, 한국시간 기준 대회일
  region: text('region').notNull(),
  place: text('place').notNull(),
  kinds: jsonb('kinds').$type<string[]>().notNull(),
  registrationRaw: text('registration_raw').notNull().default(''),
  homepage: text('homepage'),
  courseUrl: text('course_url'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** 관심 대회. addedOn은 고른 날(한국시간 YYYY-MM-DD). */
export const favorites = pgTable('favorites', {
  raceNo: integer('race_no').primaryKey(),
  addedOn: text('added_on').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** 알림 발송 기록. (race_no, kind, key)가 같으면 두 번 보내지 않는다. sent_at이 null이면 발송 전. */
export const alertLog = pgTable(
  'alert_log',
  {
    id: serial('id').primaryKey(),
    raceNo: integer('race_no').notNull(),
    kind: text('kind').notNull(), // reveal | change | start | refresh_failed
    key: text('key').notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [unique('alert_log_once').on(t.raceNo, t.kind, t.key)],
)

/** 갱신 실행 기록. ok가 null이면 끝나지 않은 실행이다. */
export const refreshRuns = pgTable(
  'refresh_runs',
  {
    id: serial('id').primaryKey(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    ok: boolean('ok'),
    error: text('error'),
    raceCount: integer('race_count'),
    detailFailures: integer('detail_failures'),
    alertsSent: integer('alerts_sent'),
    alertFailures: integer('alert_failures'),
  },
  (t) => [index('refresh_runs_started_idx').on(t.startedAt)],
)

/** 비밀번호를 틀린 시도. 일정 시간 안에 5번 쌓이면 잠근다. 맞게 넣으면 지운다. */
export const passwordFailures = pgTable('password_failures', {
  id: serial('id').primaryKey(),
  failedAt: timestamp('failed_at', { withTimezone: true }).notNull().defaultNow(),
})

/** 저장한 러닝 경로. id는 공유 링크에 그대로 쓰는 짐작할 수 없는 값이다. 경로선(segs)은 저장한 그대로 다시 쓴다. */
export const routes = pgTable('routes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  route: jsonb('route').$type<Route>().notNull(),
  segs: jsonb('segs').$type<Seg[]>().notNull(),
  distanceM: doublePrecision('distance_m').notNull(),
  loop: boolean('is_loop').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
