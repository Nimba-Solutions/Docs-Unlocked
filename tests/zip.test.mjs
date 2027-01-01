import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import JSZip from 'jszip'

function zip(...options) {
  const cli = process.env.NIMBA_CLI
  return execFileSync(cli ? process.execPath : 'nimba', [
    ...(cli ? [cli] : []), 'task', 'run', 'zip', '--no-prompt',
    ...options.flatMap(value => ['-o', value])
  ], { stdio: 'pipe', encoding: 'utf8' })
}

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'docs zip '))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('a single file gets a sibling ZIP and cannot overwrite itself', async t => {
  const dir = await fixture(t)
  const file = join(dir, 'note.md')
  await writeFile(file, 'example')
  zip('path=' + file)
  const archive = await JSZip.loadAsync(await readFile(join(dir, 'note.zip')))
  assert.equal(await archive.file('note.md').async('string'), 'example')
  await assert.rejects(readFile(join(dir, 'note.resource-meta.xml')), { code: 'ENOENT' })
  assert.throws(() => zip('path=' + file, 'output=' + file))
  assert.equal(await readFile(file, 'utf8'), 'example')
})

test('repeat builds preserve paths, apply exclusions and omit generated files', async t => {
  const dir = await fixture(t)
  await mkdir(join(dir, 'content'))
  await writeFile(join(dir, 'content', 'page.md'), 'page')
  await writeFile(join(dir, 'content', 'temp.tmp'), 'skip')
  await writeFile(join(dir, 'private.txt'), 'skip')
  const output = join(dir, 'out', 'docs.zip')
  for (let i = 0; i < 2; i++) {
    zip('path=' + dir, 'output=' + output, 'exclude=*.tmp,private.txt', 'include_meta=true')
  }
  const archive = await JSZip.loadAsync(await readFile(output))
  assert.deepEqual(Object.keys(archive.files), ['content/page.md'])
  assert.match(await readFile(join(dir, 'out', 'docs.resource-meta.xml'), 'utf8'), /<contentType>application\/zip<\/contentType>/)
})
