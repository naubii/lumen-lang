import type { Stmt } from './ast'
import type { Environment } from './interpreter'

export type Value = number | string | boolean | null | LumenArray | LumenMap | LumenFunction | Builtin

/** Pole a mapa jsou objekty s identitou – předávají se odkazem jako v JS nebo Pythonu. */
export class LumenArray {
  readonly items: Value[]
  constructor(items: Value[]) {
    this.items = items
  }
}

export class LumenMap {
  readonly entries: Map<string, Value>
  constructor(entries: Map<string, Value>) {
    this.entries = entries
  }
}

/** Uživatelská funkce = parametry + tělo + prostředí, ve kterém vznikla (closure). */
export class LumenFunction {
  readonly name: string
  readonly params: string[]
  readonly body: Stmt[]
  readonly closure: Environment
  constructor(name: string, params: string[], body: Stmt[], closure: Environment) {
    this.name = name
    this.params = params
    this.body = body
    this.closure = closure
  }
}

export class Builtin {
  readonly name: string
  /** Počet parametrů, nebo [min, max]; Infinity = libovolně. */
  readonly arity: number | [number, number]
  readonly fn: (args: Value[], call: (f: Value, args: Value[]) => Value) => Value
  constructor(name: string, arity: Builtin['arity'], fn: Builtin['fn']) {
    this.name = name
    this.arity = arity
    this.fn = fn
  }
}

export function typeOf(v: Value): string {
  if (v === null) return 'nil'
  if (typeof v === 'number') return 'číslo'
  if (typeof v === 'string') return 'řetězec'
  if (typeof v === 'boolean') return 'bool'
  if (v instanceof LumenArray) return 'pole'
  if (v instanceof LumenMap) return 'mapa'
  return 'funkce'
}

/** Jen `false` a `nil` jsou nepravdivé – 0 i prázdný řetězec jsou pravdivé (jako v Ruby nebo Lue). */
export const truthy = (v: Value) => v !== false && v !== null

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return String(n)
  return String(Math.round(n * 1e10) / 1e10) // 0.1 + 0.2 → 0.3 místo 0.30000000000000004
}

/** Text hodnoty. Řetězce uvnitř polí a map jsou v uvozovkách, na nejvyšší úrovni ne. */
export function show(v: Value, nested = false, seen = new Set<object>()): string {
  if (v === null) return 'nil'
  if (typeof v === 'number') return formatNumber(v)
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v
  if (typeof v === 'boolean') return String(v)
  if (v instanceof LumenArray || v instanceof LumenMap) {
    if (seen.has(v)) return v instanceof LumenArray ? '[…]' : '{…}' // pole obsahující samo sebe
    seen.add(v)
    const out = v instanceof LumenArray
      ? `[${v.items.map((x) => show(x, true, seen)).join(', ')}]`
      : `{${[...v.entries].map(([k, x]) => `${JSON.stringify(k)}: ${show(x, true, seen)}`).join(', ')}}`
    seen.delete(v)
    return out
  }
  return `<fn ${v.name}>`
}

export function equals(a: Value, b: Value): boolean {
  return a === b // primitivní hodnoty podle hodnoty, pole/mapy/funkce podle identity
}
