import { Builtin, LumenArray, LumenMap, show, truthy, typeOf, type Value } from './values'

function array(v: Value): LumenArray {
  if (!(v instanceof LumenArray)) throw new Error(`čeká pole, dostala ${typeOf(v)}`)
  return v
}

function num(v: Value): number {
  if (typeof v !== 'number') throw new Error(`čeká číslo, dostala ${typeOf(v)}`)
  return v
}

function compare(a: Value, b: Value): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0
  throw new Error(`nelze porovnat ${typeOf(a)} a ${typeOf(b)}`)
}

/** Vestavěné funkce. `call` umožní zavolat uživatelskou funkci (map, filter, sort…). */
export function builtins(print: (line: string) => void): Builtin[] {
  return [
    new Builtin('print', [0, Infinity], (args) => {
      print(args.map((a) => show(a)).join(' '))
      return null
    }),
    new Builtin('len', 1, ([v]) => {
      if (typeof v === 'string') return v.length
      if (v instanceof LumenArray) return v.items.length
      if (v instanceof LumenMap) return v.entries.size
      throw new Error(`${typeOf(v)} nemá délku`)
    }),
    new Builtin('type', 1, ([v]) => typeOf(v)),
    new Builtin('str', 1, ([v]) => show(v)),
    new Builtin('num', 1, ([v]) => {
      if (typeof v === 'number') return v
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
      return Number.isNaN(n) ? null : n
    }),
    new Builtin('push', 2, ([arr, v]) => {
      array(arr).items.push(v)
      return arr
    }),
    new Builtin('pop', 1, ([arr]) => array(arr).items.pop() ?? null),
    new Builtin('range', [1, 3], (args) => {
      const [start, end, step] = args.length === 1 ? [0, num(args[0]), 1] : [num(args[0]), num(args[1]), args[2] === undefined ? 1 : num(args[2])]
      if (step === 0) throw new Error('krok nesmí být 0')
      const out: Value[] = []
      for (let i = start; step > 0 ? i < end : i > end; i += step) {
        out.push(i)
        if (out.length > 1_000_000) throw new Error('rozsah je příliš velký')
      }
      return new LumenArray(out)
    }),
    new Builtin('keys', 1, ([m]) => {
      if (!(m instanceof LumenMap)) throw new Error(`čeká mapu, dostala ${typeOf(m)}`)
      return new LumenArray([...m.entries.keys()])
    }),
    new Builtin('has', 2, ([m, k]) => {
      if (!(m instanceof LumenMap)) throw new Error(`čeká mapu, dostala ${typeOf(m)}`)
      return m.entries.has(show(k))
    }),
    new Builtin('map', 2, ([arr, f], call) => new LumenArray(array(arr).items.map((x) => call(f, [x])))),
    new Builtin('filter', 2, ([arr, f], call) =>
      new LumenArray(array(arr).items.filter((x) => truthy(call(f, [x]))))),
    new Builtin('reduce', 3, ([arr, f, init], call) => array(arr).items.reduce((acc, x) => call(f, [acc, x]), init)),
    new Builtin('sort', [1, 2], ([arr, f], call) => {
      const items = [...array(arr).items]
      // stabilní řazení; s vlastní funkcí porovnání (a, b) → záporné / 0 / kladné
      return new LumenArray(items.sort(f === undefined ? compare : (a, b) => num(call(f, [a, b]))))
    }),
    new Builtin('join', 2, ([arr, sep]) => {
      if (typeof sep !== 'string') throw new Error('oddělovač musí být řetězec')
      return array(arr).items.map((x) => show(x)).join(sep)
    }),
    new Builtin('split', 2, ([s, sep]) => {
      if (typeof s !== 'string' || typeof sep !== 'string') throw new Error('čeká dva řetězce')
      return new LumenArray(s.split(sep))
    }),
    new Builtin('upper', 1, ([s]) => {
      if (typeof s !== 'string') throw new Error(`čeká řetězec, dostala ${typeOf(s)}`)
      return s.toUpperCase()
    }),
    new Builtin('abs', 1, ([n]) => Math.abs(num(n))),
    new Builtin('floor', 1, ([n]) => Math.floor(num(n))),
    new Builtin('sqrt', 1, ([n]) => {
      if (num(n) < 0) throw new Error('odmocnina ze záporného čísla')
      return Math.sqrt(num(n))
    }),
    new Builtin('min', [1, Infinity], (args) => Math.min(...args.map(num))),
    new Builtin('max', [1, Infinity], (args) => Math.max(...args.map(num))),
  ]
}
