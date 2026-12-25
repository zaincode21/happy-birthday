// Fails if the repository contains signs of injected malware.
// Reads files as text only and never executes them. No dependencies.
// Usage: node scripts/security-check.mjs [folder]
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(process.argv[2] ?? join(here, '..'))
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist'])
const SKIP_FILES = /\.(jpe?g|png|webp|gif|ico|woff2?|mp3|mp4|md)$|(^|[\\/])package-lock\.json$/i

const RULES = [
  [/\beval\s*\(/, 'runs text as code (eval)'],
  [/\bnew\s+Function\b/, 'runs text as code (Function constructor)'],
  [/\batob\s*\(/, 'decodes hidden base64 text'],
  [/\bchild_process\b(?!\\)/, 'can start other programs'],
  [/\bcreateRequire\b(?!\\)/, 'loads modules indirectly'],
  [/aHR0c[\w+/]/, 'contains a base64-encoded web address'],
  [/[ \t]{120,}\S/, 'code pushed off-screen with spaces'],
  [/.{1000,}/, 'extremely long line (possibly obfuscated)'],
]

// Any change to these commands must be made here too, on purpose.
const ALLOWED_SCRIPTS = {
  dev: 'vite',
  build: 'tsc -b && vite build',
  lint: 'oxlint',
  preview: 'vite preview',
}

const problems = []

function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) scan(path)
      continue
    }
    if (!entry.isFile() || SKIP_FILES.test(path)) continue
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        for (const [pattern, reason] of RULES) {
          if (pattern.test(line)) {
            problems.push(`${relative(root, path)}:${i + 1} ${reason}`)
          }
        }
      })
  }
}

scan(root)

const pkg = JSON.parse(readFileSync(join(root, 'frontend/package.json'), 'utf8'))
for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
  if (ALLOWED_SCRIPTS[name] !== command) {
    problems.push(`frontend/package.json unexpected script "${name}": ${command}`)
  }
}

const lockPath = join(root, 'frontend/package-lock.json')
if (existsSync(lockPath)) {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  for (const [name, info] of Object.entries(lock.packages ?? {})) {
    if (info.resolved && !info.resolved.startsWith('https://registry.npmjs.org/')) {
      problems.push(`frontend/package-lock.json ${name} is not from the npm registry`)
    }
  }
} else {
  problems.push('frontend/package-lock.json is missing')
}

if (problems.length > 0) {
  console.error(`Security check FAILED (${problems.length}):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}
console.log('Security check passed.')
