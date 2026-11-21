import './style.css'
import { EXAMPLES } from './lang/examples'
import { highlight } from './ui/highlight'
import { decode, encode } from './ui/share'
import type { WorkerResult } from './ui/worker'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const code = $<HTMLTextAreaElement>('code')
const highlighted = $('highlight')
const gutter = $('gutter')
const output = $('output')
const status = $('status')
const examples = $<HTMLSelectElement>('examples')

/** Když program běží déle, worker se natvrdo ukončí (pojistka nad limitem kroků interpretu). */
const TIMEOUT_MS = 8000

let errorLine: number | null = null

function render(): void {
  highlighted.innerHTML = highlight(code.value)
  const lines = code.value.split('\n').length
  gutter.innerHTML = Array.from({ length: lines }, (_, i) =>
    `<span${i + 1 === errorLine ? ' class="error-line"' : ''}>${i + 1}</span>`).join('')
  syncScroll()
}

function syncScroll(): void {
  highlighted.parentElement!.scrollTop = code.scrollTop
  highlighted.parentElement!.scrollLeft = code.scrollLeft
  gutter.scrollTop = code.scrollTop
}

let worker: Worker | null = null

function runProgram(): void {
  worker?.terminate()
  worker = new Worker(new URL('./ui/worker.ts', import.meta.url), { type: 'module' })
  const current = worker
  output.className = 'output'
  output.textContent = ''
  status.textContent = 'Běží…'
  $('run').setAttribute('aria-busy', 'true')

  const timer = window.setTimeout(() => {
    current.terminate()
    finish({ output: [], error: { message: 'timeout', formatted: `Program běžel déle než ${TIMEOUT_MS / 1000} s a byl ukončen.`, line: 0 }, steps: 0, ms: TIMEOUT_MS })
  }, TIMEOUT_MS)

  current.onmessage = (e: MessageEvent<WorkerResult>) => {
    window.clearTimeout(timer)
    current.terminate()
    finish(e.data)
  }
  current.postMessage(code.value)
}

function finish(result: WorkerResult): void {
  $('run').removeAttribute('aria-busy')
  output.replaceChildren()
  for (const line of result.output) output.append(`${line}\n`)
  if (result.error) {
    // 1. řádek = hláška (zalamuje se), zbytek = výřez kódu se stříškou (musí zůstat zarovnaný)
    const [headline, ...snippet] = result.error.formatted.split('\n')
    const err = document.createElement('div')
    err.className = 'error'
    err.append(Object.assign(document.createElement('div'), { className: 'error-msg', textContent: headline }))
    if (snippet.length) err.append(Object.assign(document.createElement('div'), { className: 'error-snippet', textContent: snippet.join('\n') }))
    output.append(err)
    errorLine = result.error.line || null
  } else {
    errorLine = null
    if (result.output.length === 0) output.append(Object.assign(document.createElement('span'), { className: 'muted', textContent: '(program nic nevypsal)' }))
  }
  status.textContent = result.error
    ? 'Chyba'
    : `Hotovo · ${result.steps.toLocaleString('cs-CZ')} kroků · ${result.ms.toFixed(1).replace('.', ',')} ms`
  render()
}

function load(source: string): void {
  code.value = source
  errorLine = null
  output.textContent = ''
  status.textContent = ''
  render()
}

// --- ukázky a sdílení --------------------------------------------------------------------------

for (const ex of EXAMPLES) examples.add(new Option(ex.title, ex.id))
examples.addEventListener('change', () => {
  const ex = EXAMPLES.find((e) => e.id === examples.value)
  if (ex) {
    load(ex.code)
    history.replaceState(null, '', location.pathname)
  }
})

$('share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#code=${encode(code.value)}`
  history.replaceState(null, '', url)
  try {
    await navigator.clipboard.writeText(url)
    status.textContent = 'Odkaz zkopírován do schránky'
  } catch {
    status.textContent = 'Odkaz je v adresním řádku'
  }
})

// --- editor ------------------------------------------------------------------------------------

code.addEventListener('input', () => {
  errorLine = null
  render()
})
code.addEventListener('scroll', syncScroll)
code.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    runProgram()
  } else if (e.key === 'Tab' && !e.shiftKey) {
    // Tab vloží dvě mezery místo přeskočení na další prvek (Esc + Tab z editoru odejde)
    e.preventDefault()
    code.setRangeText('  ', code.selectionStart, code.selectionEnd, 'end')
    render()
  }
})
$('run').addEventListener('click', runProgram)

/** Kód ze sdíleného odkazu (#code=…), nebo null. */
function fromHash(): string | null {
  return location.hash.startsWith('#code=') ? decode(location.hash.slice(6)) : null
}

// vložení sdíleného odkazu do adresního řádku na už otevřené stránce
window.addEventListener('hashchange', () => {
  const shared = fromHash()
  if (shared !== null && shared !== code.value) {
    load(shared)
    examples.value = ''
  }
})

const shared = fromHash()
if (shared !== null) {
  load(shared)
  examples.value = ''
} else {
  load(EXAMPLES[0].code)
}
