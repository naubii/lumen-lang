import { describe, expect, it } from 'vitest'
import type { Expr, Stmt } from './ast'
import { LumenError } from './errors'
import { parse } from './parser'

/** S-výraz z AST – stručný a čitelný zápis struktury pro testy. */
function sexpr(e: Expr): string {
  switch (e.kind) {
    case 'number':
      return String(e.value)
    case 'string':
      return JSON.stringify(e.value)
    case 'bool':
      return String(e.value)
    case 'nil':
      return 'nil'
    case 'ident':
      return e.name
    case 'unary':
      return `(${e.op} ${sexpr(e.operand)})`
    case 'binary':
    case 'logical':
      return `(${e.op} ${sexpr(e.left)} ${sexpr(e.right)})`
    case 'assign':
      return `(= ${sexpr(e.target)} ${sexpr(e.value)})`
    case 'call':
      return `(call ${sexpr(e.callee)}${e.args.map((a) => ` ${sexpr(a)}`).join('')})`
    case 'index':
      return `(index ${sexpr(e.object)} ${sexpr(e.index)})`
    case 'array':
      return `[${e.items.map(sexpr).join(' ')}]`
    case 'map':
      return `{${e.entries.map(([k, v]) => `${sexpr(k)}:${sexpr(v)}`).join(' ')}}`
    case 'fn':
      return `(fn ${e.params.join(' ')})`
  }
}

const expr = (src: string) => sexpr((parse(`${src};`)[0] as Extract<Stmt, { kind: 'expr' }>).expr)

describe('priorita a asociativita operátorů', () => {
  it.each([
    ['1 + 2 * 3', '(+ 1 (* 2 3))'],
    ['(1 + 2) * 3', '(* (+ 1 2) 3)'],
    ['1 - 2 - 3', '(- (- 1 2) 3)'], // levá asociativita
    ['8 / 4 / 2', '(/ (/ 8 4) 2)'],
    ['a = b = 1', '(= a (= b 1))'], // přiřazení zprava
    ['-a * b', '(* (- a) b)'],
    ['-f(x)', '(- (call f x))'],
    ['!a == b', '(== (! a) b)'],
    ['a < b == c > d', '(== (< a b) (> c d))'],
    ['a || b && c', '(|| a (&& b c))'],
    ['1 + 2 < 3 + 4 && x', '(&& (< (+ 1 2) (+ 3 4)) x)'],
    ['f(1)(2)[0]', '(index (call (call f 1) 2) 0)'],
    ['x += 2 * 3', '(= x (+ x (* 2 3)))'],
  ])('%s → %s', (src, expected) => {
    expect(expr(src)).toBe(expected)
  })
})

describe('literály', () => {
  it('pole a mapy, včetně čárky na konci', () => {
    expect(expr('[1, "a", [true, nil],]')).toBe('[1 "a" [true nil]]')
    // `{` na začátku příkazu je blok (jako v JS) – mapa musí být ve výrazu
    expect(expr('({"a": 1, "b": [2],})')).toBe('{"a":1 "b":[2]}')
    expect(expr('fn(a, b) { return a; }')).toBe('(fn a b)')
  })
})

describe('příkazy', () => {
  it('fn jmeno() je zkratka za let jmeno = fn()', () => {
    const [stmt] = parse('fn add(a, b) { return a + b; }')
    expect(stmt).toMatchObject({ kind: 'let', name: 'add', value: { kind: 'fn', name: 'add', params: ['a', 'b'] } })
  })

  it('else if řetěz', () => {
    const [stmt] = parse('if a { } else if b { } else { x; }')
    expect(stmt).toMatchObject({ kind: 'if', alternate: [{ kind: 'if', alternate: [{ kind: 'expr' }] }] })
  })

  it('for, while, break, continue, return bez hodnoty', () => {
    const program = parse('for x in xs { break; } while true { continue; } fn f() { return; }')
    expect(program.map((s) => s.kind)).toEqual(['for', 'while', 'let'])
  })
})

describe('syntaktické chyby s pozicí', () => {
  it.each([
    ['let x = 1', "';' na konci příkazu", 1, 10],
    ['print(1, 2;', "')' za argumenty", 1, 11],
    ['let = 5;', 'název proměnné', 1, 5],
    ['if x {\n  print(1);\n', "'}'", 3, 1],
    ['1 + ;', "neočekávaný ';'", 1, 5],
    ['5 = x;', 'nelze přiřadit', 1, 3],
    ['fn f(a, a) {}', "parametr 'a' je uvedený dvakrát", 1, 9],
    ['for x of xs {}', "očekávám 'in'", 1, 7],
    ['let m = {"a" 1};', "':' mezi klíčem a hodnotou", 1, 14],
  ])('%j → %s (%i:%i)', (src, message, line, col) => {
    try {
      parse(src)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(LumenError)
      expect((e as LumenError).message).toContain(message)
      expect((e as LumenError).pos).toEqual({ line, col })
    }
  })

  it('formátovaná hláška ukáže řádek a stříšku pod chybou', () => {
    try {
      parse('let a = 1;\nlet b = (2 + ;')
    } catch (e) {
      expect((e as LumenError).format('let a = 1;\nlet b = (2 + ;')).toBe(
        "Syntaktická chyba na řádku 2, sloupci 14: neočekávaný ';'\n2 | let b = (2 + ;\n                 ^",
      )
    }
  })
})
