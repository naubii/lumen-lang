export interface Pos {
  line: number
  col: number
}

export type ErrorKind = 'syntax' | 'runtime'

/** Chyba s přesnou pozicí ve zdrojovém kódu. */
export class LumenError extends Error {
  readonly kind: ErrorKind
  readonly pos: Pos

  constructor(kind: ErrorKind, message: string, pos: Pos) {
    super(message)
    this.kind = kind
    this.pos = pos
  }

  /** Hláška ve stylu kompilátoru: pozice, řádek kódu a stříška pod místem chyby. */
  format(source: string): string {
    const label = this.kind === 'syntax' ? 'Syntaktická chyba' : 'Chyba za běhu'
    const lineText = source.split('\n')[this.pos.line - 1] ?? ''
    const gutter = `${this.pos.line} | `
    return [
      `${label} na řádku ${this.pos.line}, sloupci ${this.pos.col}: ${this.message}`,
      `${gutter}${lineText}`,
      `${' '.repeat(gutter.length + this.pos.col - 1)}^`,
    ].join('\n')
  }
}
