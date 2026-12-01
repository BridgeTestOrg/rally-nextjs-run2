// Empties one e2e app server's SQLite database before it starts.
//
// Reads DATABASE_PATH and refuses (exit 1, nothing deleted) unless it resolves
// inside <repo>/test-results/e2e/ with no symlinked directory on the way, so it
// can never touch data/rally.db or anything else. Then deletes the file and its
// -wal and -shm siblings (missing ones are fine) and creates the parent folder.
import { lstatSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'

function fail(message) {
  console.error(`reset-db: ${message}`)
  process.exit(1)
}

const root = process.cwd()
const base = path.join(root, 'test-results', 'e2e')
const raw = process.env.DATABASE_PATH

if (raw === undefined || raw.trim() === '') {
  fail('DATABASE_PATH is not set; refusing to delete anything.')
}

const target = path.resolve(root, raw)
const relative = path.relative(base, target)
if (
  relative === '' ||
  relative.startsWith('..') ||
  path.isAbsolute(relative)
) {
  fail('DATABASE_PATH must point to a file inside test-results/e2e/; refusing to delete anything.')
}

// Reject any existing symlinked component between the repo root and the file's
// parent folder, so the resolved location really is inside test-results/e2e/.
const parent = path.dirname(target)
let current = root
for (const part of path.relative(root, parent).split(path.sep)) {
  current = path.join(current, part)
  let stat
  try {
    stat = lstatSync(current)
  } catch (error) {
    if (error.code === 'ENOENT') break
    throw error
  }
  if (stat.isSymbolicLink()) {
    fail(`${path.relative(root, current)} is a symlink; refusing to delete anything.`)
  }
  if (!stat.isDirectory()) {
    fail(`${path.relative(root, current)} is not a directory; refusing to delete anything.`)
  }
}

mkdirSync(parent, { recursive: true })
for (const file of [target, `${target}-wal`, `${target}-shm`]) {
  rmSync(file, { force: true })
}
console.log(`reset-db: emptied ${path.relative(root, target)}`)
