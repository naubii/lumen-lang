import type { Pos } from './errors'

export type Expr =
  | { kind: 'number'; value: number; pos: Pos }
  | { kind: 'string'; value: string; pos: Pos }
  | { kind: 'bool'; value: boolean; pos: Pos }
  | { kind: 'nil'; pos: Pos }
  | { kind: 'ident'; name: string; pos: Pos }
  | { kind: 'array'; items: Expr[]; pos: Pos }
  | { kind: 'map'; entries: [Expr, Expr][]; pos: Pos }
  | { kind: 'unary'; op: '-' | '!'; operand: Expr; pos: Pos }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; pos: Pos }
  | { kind: 'logical'; op: '&&' | '||'; left: Expr; right: Expr; pos: Pos }
  | { kind: 'assign'; target: Expr; value: Expr; pos: Pos }
  | { kind: 'call'; callee: Expr; args: Expr[]; pos: Pos }
  | { kind: 'index'; object: Expr; index: Expr; pos: Pos }
  | { kind: 'fn'; name: string | null; params: string[]; body: Stmt[]; pos: Pos }

export type Stmt =
  | { kind: 'let'; name: string; value: Expr; pos: Pos }
  | { kind: 'expr'; expr: Expr; pos: Pos }
  | { kind: 'return'; value: Expr | null; pos: Pos }
  | { kind: 'if'; cond: Expr; consequent: Stmt[]; alternate: Stmt[] | null; pos: Pos }
  | { kind: 'while'; cond: Expr; body: Stmt[]; pos: Pos }
  | { kind: 'for'; name: string; iterable: Expr; body: Stmt[]; pos: Pos }
  | { kind: 'break'; pos: Pos }
  | { kind: 'continue'; pos: Pos }
  | { kind: 'block'; body: Stmt[]; pos: Pos }

export type Program = Stmt[]
