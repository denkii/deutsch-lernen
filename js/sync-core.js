// Pull, merge, push. "rev" makes a push fail if another device wrote in between; then we merge again.
import { mergeState, stable } from './state.js'

export async function syncOnce(db, local, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const row = await db.pull()
    const merged = mergeState(local, row?.state)
    if (row && stable(merged) === stable(row.state)) return merged
    if (row ? await db.update(merged, row.rev) : await db.insert(merged)) return merged
    local = merged
  }
  throw new Error('Another device keeps saving at the same time.')
}
