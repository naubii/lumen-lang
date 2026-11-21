import { describe, expect, it } from 'vitest'
import { EXAMPLES } from './examples'
import { run } from './index'

const out = (src: string) => {
  const r = run(src)
  if (r.error) throw new Error(r.error.format(src))
  return r.output
}

const error = (src: string, opts = {}) => {
  const r = run(src, opts)
  expect(r.error).not.toBeNull()
  return r.error!
}

describe('hodnoty a operátory', () => {
  it.each([
    ['print(7 / 2, 7 % 3, -7 % 3, 2 * (3 + 4));', '3.5 1 2 14'],
    ['print(0.1 + 0.2);', '0.3'],
    ['print("a" + 1 + true + nil);', 'a1truenil'],
    ['print("ab" * 3);', 'ababab'],
    ['print([1, 2] + [3]);', '[1, 2, 3]'],
    ['print(1 < 2, "a" < "b", 2 >= 3, 1 == 1, "1" == 1, nil == nil);', 'true true false true false true'],
    ['print(!nil, !0, !"", !false);', 'true false false true'], // jen false a nil jsou nepravdivé
    ['print(nil || "výchozí", 0 && "nula je pravdivá");', 'výchozí nula je pravdivá'],
    ['print([1, [2, "x"], {"k": nil}]);', '[1, [2, "x"], {"k": nil}]'],
    ['print(type(1), type("s"), type([]), type({}), type(print), type(nil));', 'číslo řetězec pole mapa funkce nil'],
  ])('%s', (src, expected) => {
    expect(out(src)).toEqual([expected])
  })

  it('zkrácené vyhodnocení: pravá strana se nevolá, když není potřeba', () => {
    expect(out('fn boom() { print("volano"); return true; } let x = false && boom(); print(x);')).toEqual(['false'])
  })
})

describe('proměnné, bloky a funkce', () => {
  it('bloky mají vlastní scope, přiřazení mění vnější proměnnou', () => {
    expect(out('let x = 1; { let x = 2; print(x); } print(x); { x = 3; } print(x);')).toEqual(['2', '1', '3'])
  })

  it('closures si pamatují prostředí a každá má vlastní stav', () => {
    const src = `fn counter() { let n = 0; return fn() { n += 1; return n; }; }
      let a = counter(); let b = counter(); a(); a(); print(a(), b());`
    expect(out(src)).toEqual(['3 1'])
  })

  it('rekurze a funkce vyššího řádu', () => {
    expect(out('fn f(n) { if n <= 1 { return 1; } return n * f(n - 1); } print(f(10));')).toEqual(['3628800'])
    expect(out('print(reduce(map(filter(range(10), fn(x) { return x % 2 == 0; }), fn(x) { return x * x; }), fn(a, b) { return a + b; }, 0));'))
      .toEqual(['120'])
  })

  it('return vyskočí i z vnořených cyklů', () => {
    expect(out('fn find(xs, t) { for x in xs { for y in xs { if x + y == t { return [x, y]; } } } return nil; } print(find([1, 2, 3], 5));'))
      .toEqual(['[2, 3]'])
  })

  it('funkce bez return vrátí nil', () => {
    expect(out('fn f() {} print(f());')).toEqual(['nil'])
  })
})

describe('cykly a kolekce', () => {
  it('break a continue', () => {
    expect(out('for i in range(10) { if i == 2 { continue; } if i == 5 { break; } print(i); }')).toEqual(['0', '1', '3', '4'])
  })

  it('for přes mapu jde přes klíče, přes řetězec po znacích', () => {
    expect(out('for k in {"a": 1, "b": 2} { print(k); } for c in "hi" { print(c); }')).toEqual(['a', 'b', 'h', 'i'])
  })

  it('pole a mapy se předávají odkazem', () => {
    expect(out('let a = [1]; let b = a; push(b, 2); print(a); let m = {}; let n = m; n["x"] = 1; print(m);'))
      .toEqual(['[1, 2]', '{"x": 1}'])
  })

  it('záporný index počítá od konce, chybějící klíč mapy je nil', () => {
    expect(out('let a = [1, 2, 3]; print(a[-1], "ahoj"[1], {"a": 1}["b"]); a[-1] = 9; print(a);'))
      .toEqual(['3 h nil', '[1, 2, 9]'])
  })

  it('pole obsahující samo sebe se vypíše bez zacyklení', () => {
    expect(out('let a = [1]; push(a, a); print(a);')).toEqual(['[1, […]]'])
  })

  it('vestavěné funkce', () => {
    expect(out('print(len("abc"), len([1, 2]), range(2, 10, 3), sort([3, 1, 2]), sort([3, 1, 2], fn(a, b) { return b - a; }));'))
      .toEqual(['3 2 [2, 5, 8] [1, 2, 3] [3, 2, 1]'])
    expect(out('print(join(split("a,b,c", ","), "-"), num("42") + 1, num("x"), upper("ok"), max(3, 9, 4), sqrt(16), floor(2.7), abs(-3));'))
      .toEqual(['a-b-c 43 nil OK 9 4 2 3'])
  })
})

describe('chyby za běhu s pozicí', () => {
  it.each([
    ['print(y);', "proměnná 'y' není definovaná", 1, 7],
    ['let x = 1;\nx = x / 0;', 'dělení nulou', 2, 7],
    ['let a = [1];\nprint(a[3]);', 'index 3 je mimo rozsah (délka 1)', 2, 9],
    ['print(1 + true);', "operátor '+' nejde použít na číslo a bool", 1, 9],
    ['let f = 5; f();', 'číslo nejde zavolat', 1, 13],
    ['fn f(a) {} f(1, 2);', 'f() čeká 1 argumentů, dostala 2', 1, 13],
    ['len(1, 2);', 'len() čeká 1 argumentů', 1, 4],
    ['len(5);', 'číslo nemá délku', 1, 4],
    ['y = 1;', "použij 'let y", 1, 1],
    ['{ let a = 1; let a = 2; }', "'a' už je v tomto bloku definovaná", 1, 14],
    ['for x in 5 {}', 'přes číslo nelze iterovat', 1, 10],
    ['fn f() { break; } for i in [1] { f(); }', 'break/continue mimo cyklus', 1, 35],
  ])('%j → %s', (src, message, line, col) => {
    const e = error(src)
    expect(e.kind).toBe('runtime')
    expect(e.message).toContain(message)
    expect(e.pos).toEqual({ line, col })
  })

  it('výstup před chybou zůstane', () => {
    const r = run('print("před"); print(1 / 0); print("po");')
    expect(r.output).toEqual(['před'])
    expect(r.error?.message).toBe('dělení nulou')
  })

  it('nekonečná smyčka narazí na limit kroků', () => {
    const e = error('while true { }', { maxSteps: 10_000 })
    expect(e.message).toContain('limit 10')
  })

  it('nekonečná rekurze narazí na limit hloubky a interpret se zotaví', () => {
    expect(error('fn f(n) { return f(n + 1); } f(0);').message).toContain('příliš hluboká rekurze')
    expect(out('fn f(n) { if n == 0 { return 0; } return 1 + f(n - 1); } print(f(400));')).toEqual(['400'])
  })
})

describe('ukázkové programy z hřiště', () => {
  it.each(EXAMPLES.map((e) => [e.title, e] as const))('%s', (_, example) => {
    const r = run(example.code)
    expect(r.output).toEqual(example.expected)
    if (example.id === 'chyba') expect(r.error?.message).toContain('index 5 je mimo rozsah')
    else expect(r.error).toBeNull()
  })
})
