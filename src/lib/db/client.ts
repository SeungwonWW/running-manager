import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema'
import { createRouteStore, type RouteStore } from '@/lib/map/store'
import { createStore, type Db, type RaceStore } from '@/lib/races/store'

let db: Db | undefined
let store: RaceStore | undefined
let routeStore: RouteStore | undefined

/** 요청마다 새로 만들지 않도록 프로세스 안에서 한 번만 만든다. */
function getDb(): Db {
  if (!db) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL이 설정되지 않았어요.')
    db = drizzle(neon(url), { schema }) as unknown as Db
  }
  return db
}

export function getStore(): RaceStore {
  return (store ??= createStore(getDb()))
}

export function getRouteStore(): RouteStore {
  return (routeStore ??= createRouteStore(getDb()))
}
