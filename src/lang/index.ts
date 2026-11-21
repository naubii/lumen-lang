import type { Program } from './ast'
import { LumenError } from './errors'
import { Interpreter, type RunOptions } from './interpreter'
import { parse } from './parser'

export { LumenError } from './errors'
export { parse } from './parser'
export { tokenize } from './lexer'

export interface RunResult {
  output: string[]
  error: LumenError | null
  steps: number
  ms: number
}

/** Spustí program a vrátí výstup; chyby (syntaktické i běhové) vrací jako hodnotu, nevyhazuje je. */
export function run(source: string, opts: Omit<RunOptions, 'print'> = {}): RunResult {
  const output: string[] = []
  const started = performance.now()
  const interpreter = new Interpreter({ ...opts, print: (line) => output.push(line) })
  let error: LumenError | null = null
  try {
    const program: Program = parse(source)
    interpreter.run(program)
  } catch (e) {
    if (e instanceof LumenError) error = e
    else if (e instanceof RangeError) {
      // přetečení zásobníku JS – kdyby hloubkový limit nestačil
      error = new LumenError('runtime', 'příliš hluboká rekurze', { line: 1, col: 1 })
    } else throw e
  }
  return { output, error, steps: interpreter.steps, ms: performance.now() - started }
}
