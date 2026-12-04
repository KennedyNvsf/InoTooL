#!/usr/bin/env node
/**
 * `pnpm check:release`: the strict pre-launch guard (ticket #8). Fails on untranslated or
 * empty messages, pseudo-localised text, placeholder copy, TODO/FIXME/XXX markers, spacing
 * off the Figma scale and removed Tailwind defaults. Rules and their tests live in
 * `scripts/release-guard/`. Node runs this TypeScript file directly (type stripping).
 */
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'

import {
  checkMarkers,
  checkMessages,
  checkPlaceholders,
  checkPseudoMessages,
  checkRemovedUtilities,
  checkSpacing,
  type Finding,
  type SourceFile,
} from './release-guard/rules.ts'

const root = join(import.meta.dirname, '..')

const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'test-results',
  'playwright-report',
  'coverage',
])
/** Generated, never hand-edited (CLAUDE.md). */
const SKIP_FILES = new Set(['packages/db-types/src/database.ts'])
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.mjs', '.cjs', '.css'])
/** Where class names live: spacing and removed-utility checks look only here. */
const UI_DIRS = ['apps/web/app', 'apps/web/components', 'apps/web/features']

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(join(dir, entry.name))
    } else {
      yield join(dir, entry.name)
    }
  }
}

function toRepoPath(path: string): string {
  return relative(root, path).split(sep).join('/')
}

async function load(paths: string[]): Promise<SourceFile[]> {
  return Promise.all(
    paths.map(async (path) => ({ path: toRepoPath(path), content: await readFile(path, 'utf8') })),
  )
}

async function sourceFiles(dirs: string[]): Promise<SourceFile[]> {
  const paths: string[] = []
  for (const dir of dirs) {
    for await (const path of walk(join(root, dir))) {
      if (SOURCE_EXTENSIONS.has(extname(path)) && !SKIP_FILES.has(toRepoPath(path)))
        paths.push(path)
    }
  }
  return load(paths)
}

const messages = await load(
  ['pt.json', 'en.json'].map((name) => join(root, 'apps/web/messages', name)),
)
const source = await sourceFiles(['apps', 'packages'])
const ui = source.filter((file) => UI_DIRS.some((dir) => file.path.startsWith(`${dir}/`)))

const findings: Finding[] = [
  ...checkMessages(messages),
  ...checkPseudoMessages(messages),
  ...messages.flatMap(checkPlaceholders),
  ...ui.flatMap(checkPlaceholders),
  ...source.flatMap(checkMarkers),
  ...ui.flatMap(checkSpacing),
  ...ui.flatMap(checkRemovedUtilities),
]

if (findings.length === 0) {
  console.log(
    `Release guard passed: ${messages.length} message files, ${source.length} source files checked.`,
  )
} else {
  for (const finding of findings) {
    const where = finding.line ? `${finding.file}:${finding.line}` : finding.file
    console.error(`${where}  [${finding.rule}]  ${finding.message}`)
  }
  console.error(`\nRelease guard failed: ${findings.length} problem(s). See docs/guides/ci.md.`)
  process.exitCode = 1
}
