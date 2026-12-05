const MAX_CACHE_ENTRIES = 6
const formattedHtmlCache = new Map<string, string>()
const formattingTasks = new Map<string, Promise<string>>()
const failedFormats = new Set<string>()

let formatterModules: Promise<
  readonly [
    typeof import('prettier/standalone'),
    typeof import('prettier/plugins/html'),
    typeof import('prettier/plugins/babel'),
    typeof import('prettier/plugins/estree'),
    typeof import('prettier/plugins/postcss'),
  ]
> | null = null

function loadFormatter() {
  formatterModules ??= Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/html'),
    import('prettier/plugins/babel'),
    import('prettier/plugins/estree'),
    import('prettier/plugins/postcss'),
  ] as const)
  return formatterModules
}

function unwrapPlugin(module: unknown) {
  return ((module as { default?: Plugin }).default ?? module) as Plugin
}

function rememberFormattedHtml(source: string, formatted: string) {
  formattedHtmlCache.delete(source)
  formattedHtmlCache.set(source, formatted)
  if (formattedHtmlCache.size <= MAX_CACHE_ENTRIES) return
  const oldestKey = formattedHtmlCache.keys().next().value
  if (oldestKey) formattedHtmlCache.delete(oldestKey)
}

export function getCachedFormattedHtml(source: string) {
  const cached = formattedHtmlCache.get(source)
  if (!cached) return null
  formattedHtmlCache.delete(source)
  formattedHtmlCache.set(source, cached)
  return cached
}

export function hasFormatFailure(source: string) {
  return failedFormats.has(source)
}

export function formatHtmlForDisplay(source: string) {
  const cached = getCachedFormattedHtml(source)
  if (cached) return Promise.resolve(cached)

  const existingTask = formattingTasks.get(source)
  if (existingTask) return existingTask

  const task = loadFormatter()
    .then(async ([prettier, htmlPlugin, babelPlugin, estreePlugin, postcssPlugin]) => {
      const formatted = await prettier.format(source, {
        parser: 'html',
        plugins: [htmlPlugin, babelPlugin, estreePlugin, postcssPlugin].map(unwrapPlugin),
        printWidth: 100,
        tabWidth: 2,
        useTabs: false,
        htmlWhitespaceSensitivity: 'css',
      })
      const result = formatted.trimEnd()
      rememberFormattedHtml(source, result)
      failedFormats.delete(source)
      return result
    })
    .catch((error: unknown) => {
      failedFormats.add(source)
      throw error
    })
    .finally(() => formattingTasks.delete(source))

  formattingTasks.set(source, task)
  return task
}

export function prewarmHtmlFormat(source: string) {
  void formatHtmlForDisplay(source).catch(() => {
    // The code viewer will render the original source with an explicit fallback state.
  })
}
import type { Plugin } from 'prettier'

