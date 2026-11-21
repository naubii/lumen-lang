import { describe, expect, it } from 'vitest'
import { LumenError } from './errors'
import { tokenize } from './lexer'

const types = (src: string) => tokenize(src).map((t) => `${t.type}:${t.value}`)

describe('lexer', () => {
  it('rozpozná čísla, identifikátory, klíčová slova a operátory', () => {
    expect(types('let x2 = 3.14 >= 10;')).toEqual([
      'keyword:let', 'ident:x2', 'op:=', 'number:3.14', 'op:>=', 'number:10', 'punct:;', 'eof:',
    ])
  })

  it('delší operátor má přednost (== není dvakrát =)', () => {
    expect(types('a == b != c && d || !e += 1')).toContain('op:==')
    expect(types('a += 1')).toEqual(['ident:a', 'op:+=', 'number:1', 'eof:'])
  })

  it('řetězce s escape sekvencemi', () => {
    expect(tokenize('"a\\n\\"b\\""')[0]).toMatchObject({ type: 'string', value: 'a\n"b"' })
  })

  it('komentáře přeskočí, s keepComments je vrátí', () => {
    expect(types('1 // komentář\n2')).toEqual(['number:1', 'number:2', 'eof:'])
    expect(tokenize('// pozn', { keepComments: true })[0]).toMatchObject({ type: 'comment', value: '// pozn' })
  })

  it('pamatuje si řádek a sloupec každého tokenu', () => {
    const tokens = tokenize('let a = 1;\n  print(a);')
    expect(tokens.find((t) => t.value === 'print')?.pos).toEqual({ line: 2, col: 3 })
  })

  it('3.foo není desetinné číslo', () => {
    expect(() => tokenize('3.foo')).toThrow("neočekávaný znak '.'")
  })

  it.each([
    ['"bez konce', 'neukončený řetězec', 1, 1],
    ['let x = "a\\q";', 'neznámá escape sekvence', 1, 11],
    ['\n  x = 1 @ 2;', "neočekávaný znak '@'", 2, 9],
  ])('chyba v %j: %s na %i:%i', (src, message, line, col) => {
    try {
      tokenize(src)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(LumenError)
      expect((e as LumenError).message).toContain(message)
      expect((e as LumenError).pos).toEqual({ line, col })
    }
  })

  it('tolerantní režim pro editor vrátí tokeny až do chyby', () => {
    const tokens = tokenize('let x = "rozepsan', { tolerant: true })
    expect(tokens.map((t) => t.value)).toEqual(['let', 'x', '=', ''])
  })
})
