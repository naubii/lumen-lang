import type { Expr, Program, Stmt } from './ast'
import { builtins } from './builtins'
import { LumenError, type Pos } from './errors'
import { Builtin, equals, LumenArray, LumenFunction, LumenMap, show, truthy, typeOf, type Value } from './values'

/** Proměnné jednoho rozsahu platnosti; hledání pokračuje do nadřazeného (lexikální scope). */
export class Environment {
  private readonly vars = new Map<string, Value>()
  readonly parent: Environment | null

  constructor(parent: Environment | null = null) {
    this.parent = parent
  }

  define(name: string, value: Value): void {
    this.vars.set(name, value)
  }

  /** Najde rozsah, ve kterém je proměnná definovaná (nejbližší směrem ven), nebo null. */
  private resolve(name: string): Environment | null {
    if (this.vars.has(name)) return this
    return this.parent ? this.parent.resolve(name) : null
  }

  lookup(name: string, pos: Pos): Value {
    const env = this.resolve(name)
    if (!env) throw new LumenError('runtime', `proměnná '${name}' není definovaná`, pos)
    return env.vars.get(name)!
  }

  assign(name: string, value: Value, pos: Pos): void {
    const env = this.resolve(name)
    if (!env) throw new LumenError('runtime', `proměnná '${name}' není definovaná – použij 'let ${name} = …;'`, pos)
    env.vars.set(name, value)
  }

  has(name: string): boolean {
    return this.vars.has(name)
  }
}

// Řízení toku: return/break/continue se šíří jako výjimky – vyskočí z libovolně hlubokého vnoření.
class ReturnSignal {
  readonly value: Value
  constructor(value: Value) {
    this.value = value
  }
}
class BreakSignal {}
class ContinueSignal {}

export interface RunOptions {
  /** Kam jde výstup `print`. */
  print?: (line: string) => void
  /** Maximální počet kroků – ochrana proti nekonečné smyčce. */
  maxSteps?: number
  /** Maximální hloubka volání – ochrana proti nekonečné rekurzi. */
  maxDepth?: number
}

export class Interpreter {
  readonly globals = new Environment()
  steps = 0
  private depth = 0
  private readonly maxSteps: number
  private readonly maxDepth: number

  constructor(opts: RunOptions = {}) {
    this.maxSteps = opts.maxSteps ?? 5_000_000
    this.maxDepth = opts.maxDepth ?? 500
    const print = opts.print ?? ((line: string) => console.log(line))
    for (const b of builtins(print)) this.globals.define(b.name, b)
  }

  run(program: Program): void {
    for (const stmt of program) this.execute(stmt, this.globals)
  }

  private tick(pos: Pos): void {
    if (++this.steps > this.maxSteps) {
      throw new LumenError('runtime', `program překročil limit ${this.maxSteps.toLocaleString('cs-CZ')} kroků (nekonečná smyčka?)`, pos)
    }
  }

  // --- příkazy ----------------------------------------------------------------------------------

  private executeBlock(body: Stmt[], env: Environment): void {
    for (const stmt of body) this.execute(stmt, env)
  }

  private execute(stmt: Stmt, env: Environment): void {
    this.tick(stmt.pos)
    switch (stmt.kind) {
      case 'let':
        if (env.has(stmt.name) && env !== this.globals) {
          throw new LumenError('runtime', `proměnná '${stmt.name}' už je v tomto bloku definovaná`, stmt.pos)
        }
        env.define(stmt.name, this.evaluate(stmt.value, env))
        return
      case 'expr':
        this.evaluate(stmt.expr, env)
        return
      case 'return':
        throw new ReturnSignal(stmt.value ? this.evaluate(stmt.value, env) : null)
      case 'if':
        if (truthy(this.evaluate(stmt.cond, env))) this.executeBlock(stmt.consequent, new Environment(env))
        else if (stmt.alternate) this.executeBlock(stmt.alternate, new Environment(env))
        return
      case 'while':
        while (truthy(this.evaluate(stmt.cond, env))) {
          if (this.loopBody(stmt.body, new Environment(env))) break
        }
        return
      case 'for': {
        const iterable = this.evaluate(stmt.iterable, env)
        let items: Value[]
        if (iterable instanceof LumenArray) items = [...iterable.items] // kopie – změna pole v cyklu ho nerozbije
        else if (iterable instanceof LumenMap) items = [...iterable.entries.keys()]
        else if (typeof iterable === 'string') items = [...iterable]
        else throw new LumenError('runtime', `přes ${typeOf(iterable)} nelze iterovat`, stmt.iterable.pos)
        for (const item of items) {
          const scope = new Environment(env)
          scope.define(stmt.name, item)
          if (this.loopBody(stmt.body, scope)) break
        }
        return
      }
      case 'break':
        throw new BreakSignal()
      case 'continue':
        throw new ContinueSignal()
      case 'block':
        this.executeBlock(stmt.body, new Environment(env))
    }
  }

  /** Provede tělo cyklu; vrátí true, když se má cyklus ukončit (break). */
  private loopBody(body: Stmt[], scope: Environment): boolean {
    try {
      this.executeBlock(body, scope)
    } catch (signal) {
      if (signal instanceof BreakSignal) return true
      if (!(signal instanceof ContinueSignal)) throw signal
    }
    return false
  }

  // --- výrazy -----------------------------------------------------------------------------------

  evaluate(expr: Expr, env: Environment): Value {
    this.tick(expr.pos)
    switch (expr.kind) {
      case 'number':
      case 'string':
      case 'bool':
        return expr.value
      case 'nil':
        return null
      case 'ident':
        return env.lookup(expr.name, expr.pos)
      case 'array':
        return new LumenArray(expr.items.map((item) => this.evaluate(item, env)))
      case 'map': {
        const entries = new Map<string, Value>()
        for (const [k, v] of expr.entries) {
          const key = this.evaluate(k, env)
          if (typeof key !== 'string') throw new LumenError('runtime', `klíč mapy musí být řetězec, je ${typeOf(key)}`, k.pos)
          entries.set(key, this.evaluate(v, env))
        }
        return new LumenMap(entries)
      }
      case 'unary': {
        const v = this.evaluate(expr.operand, env)
        if (expr.op === '!') return !truthy(v)
        if (typeof v !== 'number') throw new LumenError('runtime', `unární '-' potřebuje číslo, ne ${typeOf(v)}`, expr.pos)
        return -v
      }
      case 'logical': {
        // zkrácené vyhodnocení: pravá strana se počítá, jen když je potřeba
        const left = this.evaluate(expr.left, env)
        if (expr.op === '&&') return truthy(left) ? this.evaluate(expr.right, env) : left
        return truthy(left) ? left : this.evaluate(expr.right, env)
      }
      case 'binary':
        return this.binary(expr.op, this.evaluate(expr.left, env), this.evaluate(expr.right, env), expr.pos)
      case 'assign': {
        const value = this.evaluate(expr.value, env)
        if (expr.target.kind === 'ident') env.assign(expr.target.name, value, expr.target.pos)
        else if (expr.target.kind === 'index') this.setIndex(expr.target, value, env)
        return value
      }
      case 'index':
        return this.getIndex(this.evaluate(expr.object, env), this.evaluate(expr.index, env), expr.index.pos)
      case 'call': {
        const callee = this.evaluate(expr.callee, env)
        const args = expr.args.map((a) => this.evaluate(a, env))
        return this.call(callee, args, expr.pos)
      }
      case 'fn':
        return new LumenFunction(expr.name ?? 'anonymní', expr.params, expr.body, env)
    }
  }

  private binary(op: string, a: Value, b: Value, pos: Pos): Value {
    switch (op) {
      case '==':
        return equals(a, b)
      case '!=':
        return !equals(a, b)
      case '+':
        if (typeof a === 'number' && typeof b === 'number') return a + b
        if (typeof a === 'string' || typeof b === 'string') return show(a) + show(b)
        if (a instanceof LumenArray && b instanceof LumenArray) return new LumenArray([...a.items, ...b.items])
        break
      case '-':
      case '*':
      case '/':
      case '%':
        if (typeof a === 'number' && typeof b === 'number') {
          if ((op === '/' || op === '%') && b === 0) throw new LumenError('runtime', 'dělení nulou', pos)
          if (op === '-') return a - b
          if (op === '*') return a * b
          if (op === '/') return a / b
          return ((a % b) + b) % b // matematické modulo: -1 % 3 = 2
        }
        if (op === '*' && typeof a === 'string' && typeof b === 'number' && Number.isInteger(b) && b >= 0) {
          return a.repeat(b)
        }
        break
      case '<':
      case '<=':
      case '>':
      case '>=':
        if ((typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string')) {
          if (op === '<') return a < b
          if (op === '<=') return a <= b
          if (op === '>') return a > b
          return a >= b
        }
        break
    }
    throw new LumenError('runtime', `operátor '${op}' nejde použít na ${typeOf(a)} a ${typeOf(b)}`, pos)
  }

  private getIndex(object: Value, index: Value, pos: Pos): Value {
    if (object instanceof LumenArray || typeof object === 'string') {
      const length = object instanceof LumenArray ? object.items.length : object.length
      if (typeof index !== 'number' || !Number.isInteger(index)) throw new LumenError('runtime', 'index musí být celé číslo', pos)
      const i = index < 0 ? length + index : index // záporný index počítá od konce: a[-1]
      if (i < 0 || i >= length) throw new LumenError('runtime', `index ${index} je mimo rozsah (délka ${length})`, pos)
      return object instanceof LumenArray ? object.items[i] : object[i]
    }
    if (object instanceof LumenMap) {
      if (typeof index !== 'string') throw new LumenError('runtime', `klíč mapy musí být řetězec, je ${typeOf(index)}`, pos)
      return object.entries.get(index) ?? null
    }
    throw new LumenError('runtime', `${typeOf(object)} nejde indexovat`, pos)
  }

  private setIndex(target: Extract<Expr, { kind: 'index' }>, value: Value, env: Environment): void {
    const object = this.evaluate(target.object, env)
    const index = this.evaluate(target.index, env)
    if (object instanceof LumenArray) {
      this.getIndex(object, index, target.index.pos) // kontrola rozsahu
      const i = (index as number) < 0 ? object.items.length + (index as number) : (index as number)
      object.items[i] = value
    } else if (object instanceof LumenMap) {
      if (typeof index !== 'string') throw new LumenError('runtime', 'klíč mapy musí být řetězec', target.index.pos)
      object.entries.set(index, value)
    } else {
      throw new LumenError('runtime', `do ${typeOf(object)} nelze přiřazovat přes index`, target.pos)
    }
  }

  call(callee: Value, args: Value[], pos: Pos): Value {
    if (callee instanceof Builtin) {
      const [min, max] = Array.isArray(callee.arity) ? callee.arity : [callee.arity, callee.arity]
      if (args.length < min || args.length > max) {
        const expected = min === max ? String(min) : max === Infinity ? `aspoň ${min}` : `${min}–${max}`
        throw new LumenError('runtime', `${callee.name}() čeká ${expected} argumentů, dostala ${args.length}`, pos)
      }
      try {
        return callee.fn(args, (f, a) => this.call(f, a, pos))
      } catch (e) {
        if (e instanceof LumenError) throw e
        if (e instanceof Error) throw new LumenError('runtime', `${callee.name}(): ${e.message}`, pos)
        throw e
      }
    }
    if (!(callee instanceof LumenFunction)) throw new LumenError('runtime', `${typeOf(callee)} nejde zavolat`, pos)
    if (args.length !== callee.params.length) {
      throw new LumenError('runtime', `${callee.name}() čeká ${callee.params.length} argumentů, dostala ${args.length}`, pos)
    }
    if (this.depth >= this.maxDepth) {
      throw new LumenError('runtime', `příliš hluboká rekurze (víc než ${this.maxDepth} vnořených volání)`, pos)
    }
    const scope = new Environment(callee.closure)
    callee.params.forEach((p, i) => scope.define(p, args[i]))
    this.depth++
    try {
      this.executeBlock(callee.body, scope)
      return null
    } catch (signal) {
      if (signal instanceof ReturnSignal) return signal.value
      if (signal instanceof BreakSignal || signal instanceof ContinueSignal) {
        throw new LumenError('runtime', 'break/continue mimo cyklus', pos)
      }
      throw signal
    } finally {
      this.depth--
    }
  }
}
