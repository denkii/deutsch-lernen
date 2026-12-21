import test from 'node:test'
import assert from 'node:assert/strict'
import { syncOnce } from '../js/sync-core.js'
import { emptyState } from '../js/state.js'

const st = steps => ({ ...emptyState(), steps })
function fakeDb(row, { raceOnce } = {}) {
  const db = {
    row, writes: 0,
    async pull() { return db.row && structuredClone(db.row) },
    async insert(state) { if (db.row) return false; db.row = { state, rev: 1 }; db.writes++; return true },
    async update(state, rev) {
      if (raceOnce) { db.row = { state: raceOnce, rev: db.row.rev + 1 }; raceOnce = null }
      if (db.row.rev !== rev) return false
      db.row = { state, rev: rev + 1 }; db.writes++; return true
    },
  }
  return db
}

test('first sync creates the row', async () => {
  const db = fakeDb(null)
  await syncOnce(db, st({ x: { s: 80, t: 1 } }))
  assert.equal(db.row.state.steps.x.s, 80)
})
test('nothing new means nothing written, even if the server reorders keys', async () => {
  const db = fakeDb({ rev: 3, state: { ...st({ x: { t: 1, s: 80 } }) } })
  await syncOnce(db, st({ x: { s: 80, t: 1 } }))
  assert.equal(db.writes, 0)
})
test('another device writing at the same moment loses nothing', async () => {
  const db = fakeDb({ rev: 1, state: st({}) }, { raceOnce: st({ phone: { s: 100, t: 5 } }) })
  const merged = await syncOnce(db, st({ laptop: { s: 90, t: 6 } }))
  assert.deepEqual(Object.keys(db.row.state.steps), ['laptop', 'phone'])
  assert.deepEqual(Object.keys(merged.steps), ['laptop', 'phone'])
})
test('gives up with an error instead of looping forever', async () => {
  const db = { pull: async () => ({ rev: 1, state: {} }), update: async () => false, insert: async () => false }
  await assert.rejects(syncOnce(db, st({ x: { s: 1, t: 1 } })))
})
