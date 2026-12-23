// Build an integration preview from a local Git ref, without changing either
// checkout. Nothing is fetched, merged or published by this command.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const ref = process.argv[2] || 'origin/claude/graphics'
const sha = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], {
  encoding: 'utf8',
}).trim()
execFileSync('git', ['cat-file', '-e', sha + ':src/graphics/index.js'])
const root = mkdtempSync(resolve('.apex-integration-'))
try {
  for (const name of ['src', 'public', 'index.html', 'package.json']) {
    cpSync(name, join(root, name), {
      recursive: true,
      filter: (path) => resolve(path) !== resolve('src/graphics'),
    })
  }
  const archive = join(root, 'art.tar')
  execFileSync('git', ['archive', '--format=tar', '--output=' + archive, sha, 'src/graphics'])
  execFileSync('tar', ['-xf', archive, '-C', root])
  console.log('APEX graphics commit', sha)
  await build({
    root,
    configFile: resolve('vite.config.js'),
    build: { outDir: resolve('dist'), emptyOutDir: true },
  })
} finally {
  rmSync(root, { recursive: true, force: true })
}
