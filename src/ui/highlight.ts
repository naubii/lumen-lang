import { tokenize } from '../lang/lexer'

const BUILTINS = new Set([
  'print', 'len', 'push', 'pop', 'range', 'keys', 'has', 'map', 'filter', 'reduce', 'sort', 'join', 'split',
  'str', 'num', 'type', 'upper', 'min', 'max', 'abs', 'floor', 'sqrt',
])

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Zvýraznění syntaxe přes vlastní lexer (tolerantní režim – rozepsaný kód editor nerozbije).
 * Text mezi tokeny (mezery) a nezpracovaný zbytek se doplní beze změny.
 */
export function highlight(source: string): string {
  const tokens = tokenize(source, { keepComments: true, tolerant: true })
  let html = ''
  let last = 0
  for (const t of tokens) {
    if (t.type === 'eof') break
    html += escape(source.slice(last, t.start))
    const text = escape(source.slice(t.start, t.end))
    const cls = t.type === 'ident' && BUILTINS.has(t.value) ? 'builtin' : t.type
    html += `<span class="t-${cls}">${text}</span>`
    last = t.end
  }
  // zbytek po chybě lexeru (např. neukončený řetězec) a koncový řádek, aby výška seděla s textarea
  return `${html + escape(source.slice(last))}\n`
}
