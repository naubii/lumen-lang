import type { Expr, Program, Stmt } from './ast'
import { LumenError } from './errors'
import { type Token, tokenize } from './lexer'

/**
 * Síla vazby binárních operátorů (Prattův parser). Čím vyšší číslo, tím silněji operátor váže:
 * `1 + 2 * 3` → `1 + (2 * 3)`, protože `*` (60) > `+` (50).
 */
const BINDING: Record<string, number> = {
  '||': 10,
  '&&': 20,
  '==': 30, '!=': 30,
  '<': 40, '<=': 40, '>': 40, '>=': 40,
  '+': 50, '-': 50,
  '*': 60, '/': 60, '%': 60,
}
// Unární operátory (-x, !x) vážou silněji než všechny binární; volání f(x) a indexování a[i]
// vážou nejsilněji – proto -f(x) znamená -(f(x)).

export function parse(source: string): Program {
  return new Parser(tokenize(source)).program()
}

class Parser {
  private i = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  // --- pomocné metody ---------------------------------------------------------------------------

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.i + offset, this.tokens.length - 1)]
  }

  private next(): Token {
    const t = this.peek()
    if (t.type !== 'eof') this.i++
    return t
  }

  private is(value: string, type?: Token['type']): boolean {
    const t = this.peek()
    return t.value === value && (type === undefined || t.type === type) && t.type !== 'string'
  }

  private accept(value: string): boolean {
    if (!this.is(value)) return false
    this.next()
    return true
  }

  private expect(value: string, what = `'${value}'`): Token {
    if (this.is(value)) return this.next()
    throw this.error(`očekávám ${what}, ale je tu ${describe(this.peek())}`)
  }

  private ident(what: string): string {
    const t = this.peek()
    if (t.type !== 'ident') throw this.error(`očekávám ${what}, ale je tu ${describe(t)}`)
    this.next()
    return t.value
  }

  private error(message: string, token = this.peek()): LumenError {
    return new LumenError('syntax', message, token.pos)
  }

  // --- příkazy ----------------------------------------------------------------------------------

  program(): Program {
    const body: Stmt[] = []
    while (this.peek().type !== 'eof') body.push(this.statement())
    return body
  }

  private block(): Stmt[] {
    this.expect('{')
    const body: Stmt[] = []
    while (!this.is('}', 'punct')) {
      if (this.peek().type === 'eof') throw this.error("očekávám '}' – blok není uzavřený")
      body.push(this.statement())
    }
    this.next()
    return body
  }

  private statement(): Stmt {
    const t = this.peek()
    const pos = t.pos
    if (t.type === 'keyword') {
      switch (t.value) {
        case 'let': {
          this.next()
          const name = this.ident('název proměnné')
          this.expect('=')
          const value = this.expression()
          this.expect(';', "';' na konci příkazu")
          return { kind: 'let', name, value, pos }
        }
        case 'fn':
          // `fn jmeno(…) {…}` je zkratka za `let jmeno = fn(…) {…};`
          if (this.peek(1).type === 'ident') {
            this.next()
            const name = this.ident('název funkce')
            const fn = this.functionRest(name, pos)
            return { kind: 'let', name, value: fn, pos }
          }
          break
        case 'return': {
          this.next()
          const value = this.is(';') ? null : this.expression()
          this.expect(';', "';' za return")
          return { kind: 'return', value, pos }
        }
        case 'if':
          return this.ifStatement()
        case 'while': {
          this.next()
          const cond = this.expression()
          return { kind: 'while', cond, body: this.block(), pos }
        }
        case 'for': {
          this.next()
          const name = this.ident('název proměnné cyklu')
          this.expect('in', "'in'")
          const iterable = this.expression()
          return { kind: 'for', name, iterable, body: this.block(), pos }
        }
        case 'break':
        case 'continue':
          this.next()
          this.expect(';', `';' za ${t.value}`)
          return { kind: t.value, pos }
      }
    }
    if (this.is('{', 'punct')) return { kind: 'block', body: this.block(), pos }
    const expr = this.expression()
    this.expect(';', "';' na konci příkazu")
    return { kind: 'expr', expr, pos }
  }

  private ifStatement(): Stmt {
    const pos = this.next().pos
    const cond = this.expression()
    const consequent = this.block()
    let alternate: Stmt[] | null = null
    if (this.accept('else')) alternate = this.is('if') ? [this.ifStatement()] : this.block()
    return { kind: 'if', cond, consequent, alternate, pos }
  }

  private functionRest(name: string | null, pos: Expr['pos']): Expr {
    this.expect('(')
    const params: string[] = []
    if (!this.is(')')) {
      do {
        const param = this.ident('název parametru')
        if (params.includes(param)) throw this.error(`parametr '${param}' je uvedený dvakrát`, this.tokens[this.i - 1])
        params.push(param)
      } while (this.accept(','))
    }
    this.expect(')', "')' za parametry")
    return { kind: 'fn', name, params, body: this.block(), pos }
  }

  // --- výrazy (Pratt) ---------------------------------------------------------------------------

  expression(): Expr {
    return this.assignment()
  }

  /** Přiřazení je pravě asociativní a má nejnižší prioritu: `a = b = 1` → `a = (b = 1)`. */
  private assignment(): Expr {
    const target = this.binary(0)
    const t = this.peek()
    if (t.type === 'op' && (t.value === '=' || t.value === '+=' || t.value === '-=')) {
      if (target.kind !== 'ident' && target.kind !== 'index') throw this.error('do tohoto výrazu nelze přiřadit', t)
      this.next()
      const rhs = this.assignment()
      // `x += 1` je zkratka za `x = x + 1`
      const value: Expr = t.value === '=' ? rhs : { kind: 'binary', op: t.value[0], left: target, right: rhs, pos: t.pos }
      return { kind: 'assign', target, value, pos: t.pos }
    }
    return target
  }

  private binary(minBinding: number): Expr {
    let left = this.unary()
    for (;;) {
      const t = this.peek()
      const binding = t.type === 'op' ? BINDING[t.value] : undefined
      if (binding === undefined || binding <= minBinding) return left
      this.next()
      const right = this.binary(binding) // stejná síla vpravo → levá asociativita
      left = t.value === '&&' || t.value === '||'
        ? { kind: 'logical', op: t.value, left, right, pos: t.pos }
        : { kind: 'binary', op: t.value, left, right, pos: t.pos }
    }
  }

  private unary(): Expr {
    const t = this.peek()
    if (t.type === 'op' && (t.value === '-' || t.value === '!')) {
      this.next()
      return { kind: 'unary', op: t.value, operand: this.unary(), pos: t.pos }
    }
    return this.postfix(this.primary())
  }

  private postfix(expr: Expr): Expr {
    for (;;) {
      const t = this.peek()
      if (this.is('(', 'punct')) {
        this.next()
        const args: Expr[] = []
        if (!this.is(')')) {
          do args.push(this.expression())
          while (this.accept(','))
        }
        this.expect(')', "')' za argumenty")
        expr = { kind: 'call', callee: expr, args, pos: t.pos }
      } else if (this.is('[', 'punct')) {
        this.next()
        const index = this.expression()
        this.expect(']')
        expr = { kind: 'index', object: expr, index, pos: t.pos }
      } else {
        return expr
      }
    }
  }

  private primary(): Expr {
    const t = this.next()
    const pos = t.pos
    switch (t.type) {
      case 'number':
        return { kind: 'number', value: Number(t.value), pos }
      case 'string':
        return { kind: 'string', value: t.value, pos }
      case 'ident':
        return { kind: 'ident', name: t.value, pos }
      case 'keyword':
        if (t.value === 'true' || t.value === 'false') return { kind: 'bool', value: t.value === 'true', pos }
        if (t.value === 'nil') return { kind: 'nil', pos }
        if (t.value === 'fn') return this.functionRest(null, pos)
        break
      case 'punct':
        if (t.value === '(') {
          const inner = this.expression()
          this.expect(')', "')'")
          return inner
        }
        if (t.value === '[') {
          const items: Expr[] = []
          if (!this.is(']')) {
            do {
              if (this.is(']')) break // povolená čárka na konci
              items.push(this.expression())
            } while (this.accept(','))
          }
          this.expect(']', "']' na konci pole")
          return { kind: 'array', items, pos }
        }
        if (t.value === '{') {
          const entries: [Expr, Expr][] = []
          if (!this.is('}')) {
            do {
              if (this.is('}')) break
              const key = this.expression()
              this.expect(':', "':' mezi klíčem a hodnotou")
              entries.push([key, this.expression()])
            } while (this.accept(','))
          }
          this.expect('}', "'}' na konci mapy")
          return { kind: 'map', entries, pos }
        }
        break
    }
    throw this.error(`neočekávaný ${describe(t)}`, t)
  }
}

function describe(t: Token): string {
  if (t.type === 'eof') return 'konec souboru'
  if (t.type === 'string') return `řetězec "${t.value}"`
  if (t.type === 'number') return `číslo ${t.value}`
  return `'${t.value}'`
}
