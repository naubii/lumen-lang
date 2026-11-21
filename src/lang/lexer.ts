import { LumenError, type Pos } from './errors'

export type TokenType =
  | 'number' | 'string' | 'ident' | 'keyword' | 'op' | 'punct' | 'comment' | 'eof'

export interface Token {
  type: TokenType
  value: string
  pos: Pos
  /** Index začátku a konce ve zdroji – pro zvýrazňování syntaxe. */
  start: number
  end: number
}

export const KEYWORDS = new Set([
  'let', 'fn', 'return', 'if', 'else', 'while', 'for', 'in', 'break', 'continue', 'true', 'false', 'nil',
])

// delší operátory musí být první, aby `==` nevyhrálo jako dvě `=`
const OPERATORS = ['==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '+', '-', '*', '/', '%', '<', '>', '=', '!']
const PUNCT = new Set(['(', ')', '{', '}', '[', ']', ',', ';', ':'])
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\' }

/**
 * Rozdělí zdrojový kód na tokeny. S `keepComments` vrací i komentáře (pro zvýrazňování),
 * s `tolerant` se při chybě zastaví a vrátí, co stihl (editor nesmí spadnout uprostřed psaní).
 */
export function tokenize(source: string, opts: { keepComments?: boolean; tolerant?: boolean } = {}): Token[] {
  const tokens: Token[] = []
  let i = 0
  let line = 1
  let lineStart = 0

  const pos = (at: number): Pos => ({ line, col: at - lineStart + 1 })
  const push = (type: TokenType, value: string, start: number, p: Pos) =>
    tokens.push({ type, value, pos: p, start, end: i })

  try {
    while (i < source.length) {
      const c = source[i]
      const start = i
      const p = pos(i)

      if (c === '\n') {
        i++
        line++
        lineStart = i
      } else if (c === ' ' || c === '\t' || c === '\r') {
        i++
      } else if (c === '/' && source[i + 1] === '/') {
        while (i < source.length && source[i] !== '\n') i++
        if (opts.keepComments) push('comment', source.slice(start, i), start, p)
      } else if (/[0-9]/.test(c)) {
        while (/[0-9]/.test(source[i] ?? '')) i++
        if (source[i] === '.' && /[0-9]/.test(source[i + 1] ?? '')) {
          i++
          while (/[0-9]/.test(source[i] ?? '')) i++
        }
        push('number', source.slice(start, i), start, p)
      } else if (/[A-Za-z_]/.test(c)) {
        while (/[A-Za-z0-9_]/.test(source[i] ?? '')) i++
        const word = source.slice(start, i)
        push(KEYWORDS.has(word) ? 'keyword' : 'ident', word, start, p)
      } else if (c === '"') {
        i++
        let value = ''
        while (source[i] !== '"') {
          if (i >= source.length || source[i] === '\n') throw new LumenError('syntax', 'neukončený řetězec', p)
          if (source[i] === '\\') {
            const esc = ESCAPES[source[i + 1]]
            if (esc === undefined) throw new LumenError('syntax', `neznámá escape sekvence \\${source[i + 1] ?? ''}`, pos(i))
            value += esc
            i += 2
          } else {
            value += source[i++]
          }
        }
        i++
        push('string', value, start, p)
      } else {
        const op = OPERATORS.find((o) => source.startsWith(o, i))
        if (op) {
          i += op.length
          push('op', op, start, p)
        } else if (PUNCT.has(c)) {
          i++
          push('punct', c, start, p)
        } else {
          throw new LumenError('syntax', `neočekávaný znak '${c}'`, p)
        }
      }
    }
  } catch (e) {
    if (!opts.tolerant) throw e
  }
  tokens.push({ type: 'eof', value: '', pos: pos(i), start: i, end: i })
  return tokens
}
