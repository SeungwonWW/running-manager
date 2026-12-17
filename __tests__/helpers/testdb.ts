import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { join } from 'node:path'
import * as schema from '@/lib/db/schema'

/** 마이그레이션을 실제로 적용한 메모리 Postgres. */
export async function createTestDb() {
  const db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: join(process.cwd(), 'drizzle') })
  return db
}
