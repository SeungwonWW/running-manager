import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema'
import { createStore, type Db, type RaceStore } from '@/lib/races/store'

let store: RaceStore | undefined

/** 요청마다 새로 만들지 않도록 프로세스 안에서 한 번만 만든다. */
export function getStore(): RaceStore {
  if (!store) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL이 설정되지 않았어요.')
    store = createStore(drizzle(neon(url), { schema }) as unknown as Db)
  }
  return store
}
