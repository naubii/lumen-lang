/// <reference lib="webworker" />
import { run } from '../lang'

export interface WorkerResult {
  output: string[]
  error: { message: string; formatted: string; line: number } | null
  steps: number
  ms: number
}

// Program běží ve Web Workeru – dlouhý výpočet nezamrazí stránku a jde kdykoli ukončit.
self.onmessage = (e: MessageEvent<string>) => {
  const source = e.data
  const result = run(source)
  const message: WorkerResult = {
    output: result.output,
    error: result.error
      ? { message: result.error.message, formatted: result.error.format(source), line: result.error.pos.line }
      : null,
    steps: result.steps,
    ms: result.ms,
  }
  self.postMessage(message)
}
