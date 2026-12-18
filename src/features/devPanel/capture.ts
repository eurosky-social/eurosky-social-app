import {getEntries} from '#/logger/logDump'
import {LogContext, LogLevel} from '#/logger/types'
import {DUTCH_API_URL} from '#/features/news/dutch/config'
import {PUBLISHER_API_URL} from '#/features/news/outlets/config'

/**
 * What the dev panel's Console tab lists, gathered without touching the code
 * that makes it: the app's logger (its in-memory log), console errors and
 * warnings, uncaught errors, and every request to the news service and the
 * publisher API, read by wrapping `fetch`. Nothing is gathered until
 * `startCapture` runs, which the panel does as the app loads.
 */

export type DevEventKind = 'error' | 'news' | 'other'

export type DevEvent = {
  id: string
  /** When it happened, in ms since the epoch. */
  time: number
  kind: DevEventKind
  /** For logger and console events: error, warn, info, log or debug. */
  level?: string
  /** One line: the message, or the request and its outcome. */
  title: string
  /** More to read when the row is opened: a stack, metadata or the URL. */
  detail?: string
  /** A news request that failed or timed out also counts as an error. */
  failed?: boolean
  /** A news request still waiting for its answer. */
  pending?: boolean
  /** A news request's outcome: its HTTP status, timeout or failed. */
  status?: string
}

/** The newest this many are kept. */
const MAX_EVENTS = 500

let events: DevEvent[] = []
const listeners = new Set<() => void>()
let started = false
let counter = 0
/* Logger entries already listed, by their id. */
const seenLog = new Set<string>()

let emitScheduled = false

/*
 * Listeners hear later, at most ten times a second. A console call can come
 * in the middle of another component's render, and updating the panel there
 * would log a warning, which would update the panel again.
 */
function emit() {
  if (emitScheduled) return
  emitScheduled = true
  setTimeout(() => {
    emitScheduled = false
    for (const listener of listeners) listener()
  }, 100)
}

function nextId() {
  counter += 1
  return `dev-${counter}`
}

function add(event: Omit<DevEvent, 'id'> & {id?: string}) {
  events = [{...event, id: event.id ?? nextId()}, ...events].slice(
    0,
    MAX_EVENTS,
  )
  emit()
}

function change(id: string, patch: Partial<DevEvent>) {
  events = events.map(event => (event.id === id ? {...event, ...patch} : event))
  emit()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getEvents() {
  return events
}

export function clearEvents() {
  events = []
  emit()
}

/** Text for anything a console or logger call was given. */
function describe(value: unknown): string {
  if (value instanceof Error) return value.message || value.name
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/**
 * The text a console call prints: a first string's %s, %d, %i, %f, %o and
 * %O take the values after it, as the browser does, and %c takes a style
 * that is dropped.
 */
function format(values: unknown[]) {
  const [first, ...rest] = values
  if (typeof first !== 'string' || !first.includes('%')) {
    return values.map(describe).join(' ')
  }
  let next = 0
  const text = first.replace(/%([sdifoOc%])/g, (match, code: string) => {
    if (code === '%') return '%'
    if (next >= rest.length) return match
    const value = rest[next++]
    if (code === 'c') return ''
    return describe(value)
  })
  return [text, ...rest.slice(next).map(describe)].join(' ')
}

function stackOf(values: unknown[]) {
  const error = values.find((v): v is Error => v instanceof Error)
  return error?.stack
}

/**
 * Lists the logger's entries not listed yet. The logger keeps its last 500
 * whatever the log level, so this also picks up what came before the panel
 * started. Analytics (`metric`) entries are left out: there are too many.
 */
export function syncLogger() {
  const fresh = getEntries().filter(
    entry => !seenLog.has(entry.id) && entry.context !== LogContext.Metric,
  )
  if (fresh.length === 0) return
  const added: DevEvent[] = fresh.map(entry => {
    seenLog.add(entry.id)
    const {__metadata__, ...metadata} = entry.metadata as Record<
      string,
      unknown
    >
    const stack =
      entry.message instanceof Error ? entry.message.stack : undefined
    const meta = Object.keys(metadata).length
      ? JSON.stringify(metadata, null, 2)
      : undefined
    return {
      id: `log-${entry.id}`,
      time: entry.timestamp,
      kind: entry.level === LogLevel.Error ? 'error' : 'other',
      level: entry.level,
      title: `${entry.context ? `(${entry.context}) ` : ''}${describe(entry.message)}`,
      detail: [meta, stack].filter(Boolean).join('\n\n') || undefined,
    }
  })
  events = [...added, ...events]
    .sort((x, y) => y.time - x.time)
    .slice(0, MAX_EVENTS)
  emit()
}

const SERVICES: readonly (readonly [string, string])[] = [
  ['News', String(DUTCH_API_URL)],
  ['Publisher', String(PUBLISHER_API_URL)],
]

/** The news service or the publisher API, by the start of the URL. */
function newsService(url: string) {
  for (const [name, base] of SERVICES) {
    if (base && url.startsWith(base)) {
      return {name, path: url.slice(base.length)}
    }
  }
  return undefined
}

function urlOf(input: unknown) {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  if (input && typeof input === 'object' && 'url' in input) {
    return String(input.url)
  }
  return ''
}

function seconds(ms: number) {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`
}

function wrapFetch() {
  const original = globalThis.fetch
  if (typeof original !== 'function') return
  globalThis.fetch = function devPanelFetch(input, init) {
    const url = urlOf(input)
    const service = newsService(url)
    if (!service) return original.call(globalThis, input, init)
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = decodeURIComponent(service.path)
    const started = Date.now()
    const id = nextId()
    const request = `${service.name} ${method} ${path}`
    add({
      id,
      time: started,
      kind: 'news',
      status: '…',
      title: request,
      detail: url,
      pending: true,
    })
    return original.call(globalThis, input, init).then(
      response => {
        const took = seconds(Date.now() - started)
        const redirect = response.type === 'opaqueredirect'
        change(id, {
          pending: false,
          failed: redirect || !response.ok,
          status: redirect ? 'redirect' : String(response.status),
          title: `${took} ${request}`,
        })
        return response
      },
      (error: unknown) => {
        const took = seconds(Date.now() - started)
        const aborted = error instanceof Error && error.name === 'AbortError'
        change(id, {
          pending: false,
          failed: true,
          status: aborted ? 'timeout' : 'failed',
          title: `${took} ${request}`,
          detail: `${url}\n\n${
            aborted
              ? 'Cancelled: it timed out, or the page no longer needed it.'
              : describe(error)
          }`,
        })
        throw error
      },
    )
  }
}

/*
 * The logger prints its own entries to the console in development, styled
 * with %c, and prints an Error again for its stack. Those are listed from the
 * logger already, so they are skipped here.
 */
function fromLogger(values: unknown[]) {
  if (inLoggerGroup) return true
  const first = values[0]
  if (typeof first === 'string' && first.startsWith('%c')) return true
  const latest = getEntries()[0]
  return first instanceof Error && latest?.message === first
}

/* Inside the group the logger opens for an entry's metadata. */
let inLoggerGroup = false

function wrapConsole() {
  const {groupCollapsed, groupEnd} = console
  console.groupCollapsed = (...values: unknown[]) => {
    const first = values[0]
    if (typeof first === 'string' && first.startsWith('%c')) {
      inLoggerGroup = true
    }
    groupCollapsed.apply(console, values)
  }
  console.groupEnd = () => {
    inLoggerGroup = false
    groupEnd.apply(console)
  }
  const levels = ['error', 'warn', 'info', 'log'] as const
  for (const level of levels) {
    const original = console[level]
    console[level] = (...values: unknown[]) => {
      original.apply(console, values)
      if (fromLogger(values)) return
      add({
        time: Date.now(),
        kind: level === 'error' ? 'error' : 'other',
        level,
        title: format(values).slice(0, 500),
        detail: stackOf(values),
      })
    }
  }
}

function listenForUncaught() {
  if (typeof window === 'undefined' || !window.addEventListener) return
  window.addEventListener('error', event => {
    add({
      time: Date.now(),
      kind: 'error',
      level: 'error',
      title: `Uncaught: ${event.message}`,
      detail: event.error instanceof Error ? event.error.stack : undefined,
    })
  })
  window.addEventListener('unhandledrejection', event => {
    const reason: unknown = event.reason
    add({
      time: Date.now(),
      kind: 'error',
      level: 'error',
      title: `Unhandled rejection: ${describe(reason)}`,
      detail: reason instanceof Error ? reason.stack : undefined,
    })
  })
}

/** Starts gathering, once. Safe to call on every render. */
export function startCapture() {
  if (started) return
  started = true
  wrapFetch()
  wrapConsole()
  listenForUncaught()
  syncLogger()
}

/** Everything listed, oldest first, as plain text to paste somewhere. */
export function eventsAsText(list: readonly DevEvent[]) {
  return [...list]
    .reverse()
    .map(event =>
      [
        `${clock(event.time)} [${event.kind}/${event.status ?? event.level ?? '-'}] ${event.title}`,
        event.detail ? indent(event.detail) : undefined,
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n')
}

function indent(text: string) {
  return text
    .split('\n')
    .map(line => `    ${line}`)
    .join('\n')
}

/** HH:MM:SS in the device's time. */
export function clock(time: number) {
  const d = new Date(time)
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map(n => String(n).padStart(2, '0'))
    .join(':')
}
