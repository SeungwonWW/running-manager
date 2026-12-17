import { desc, eq } from 'drizzle-orm'
import { routes } from '@/lib/db/schema'
import type { Db } from '@/lib/races/store'
import type { Route, Seg } from './editor'

export type SavedRoute = {
  id: string
  name: string
  route: Route
  segs: Seg[]
  distanceM: number
  loop: boolean
  createdAt: Date
  updatedAt: Date
}
export type RouteFields = Pick<SavedRoute, 'name' | 'route' | 'segs' | 'distanceM' | 'loop'>

export interface RouteStore {
  createRoute(id: string, fields: RouteFields, now: Date): Promise<void>
  /** 있으면 고치고 true, 없으면 false. 번호(공유 링크)는 그대로다. */
  updateRoute(id: string, fields: RouteFields, now: Date): Promise<boolean>
  getRoute(id: string): Promise<SavedRoute | null>
  /** 최근에 저장한 순서. */
  listRoutes(): Promise<SavedRoute[]>
  deleteRoute(id: string): Promise<boolean>
}

export function createRouteStore(db: Db): RouteStore {
  return {
    async createRoute(id, fields, now) {
      await db.insert(routes).values({ id, ...fields, createdAt: now, updatedAt: now })
    },
    async updateRoute(id, fields, now) {
      const rows = await db.update(routes).set({ ...fields, updatedAt: now }).where(eq(routes.id, id)).returning({ id: routes.id })
      return rows.length > 0
    },
    async getRoute(id) {
      const [row] = await db.select().from(routes).where(eq(routes.id, id)).limit(1)
      return row ?? null
    },
    async listRoutes() {
      return db.select().from(routes).orderBy(desc(routes.updatedAt), desc(routes.createdAt))
    },
    async deleteRoute(id) {
      const rows = await db.delete(routes).where(eq(routes.id, id)).returning({ id: routes.id })
      return rows.length > 0
    },
  }
}
