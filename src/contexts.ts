// The syntax contexts: what VS Code 1.147.0 (commit 8a14f0cc1b) gives to common code, by category, role and language.
// Written by scripts/contexts.ts from a record of the editor (test/data/vscode-contexts.json): do not edit it by hand.
// In general mode, the audit measures the syntax with it (docs/checks.md#syntax). docs/syntax-contexts.md describes it.

/** The main role of each category. */
export const MAIN_ROLES = { keyword: 'control', function: 'declaration', class: 'declaration', variable: 'reference', string: 'literal', number: 'literal', comment: 'line' } as const;

export interface SyntaxContext {
  category: keyof typeof MAIN_ROLES;
  role: 'control' | 'declaration' | 'call' | 'reference' | 'literal' | 'line';
  language: 'typescript' | 'javascript' | 'python' | 'rust' | 'go';
  /** The TextMate scopes, outermost first. */
  scopes: readonly string[];
  /** What the language server of VS Code says, over the scopes, when the theme enables the semantic colors. */
  semantic?: { type: string; modifiers: readonly string[] };
}

type Row = [category: SyntaxContext['category'], role: SyntaxContext['role'], language: SyntaxContext['language'], scopes: string, semantic?: string];

// After each context, the words of the samples that it comes from
const ROWS: readonly Row[] = [
  ['keyword', 'control', 'typescript', 'source.ts keyword.control.conditional.ts'], // if
  ['keyword', 'control', 'typescript', 'source.ts meta.block.ts keyword.control.loop.ts'], // for
  ['keyword', 'control', 'typescript', 'source.ts meta.function.ts meta.block.ts keyword.control.flow.ts'], // return
  ['keyword', 'control', 'javascript', 'source.js keyword.control.conditional.js'], // if
  ['keyword', 'control', 'javascript', 'source.js meta.block.js keyword.control.loop.js'], // for
  ['keyword', 'control', 'javascript', 'source.js meta.function.js meta.block.js keyword.control.flow.js'], // return
  ['keyword', 'control', 'python', 'source.python keyword.control.flow.python'], // if, for, return
  ['keyword', 'control', 'rust', 'source.rust keyword.control.rust'], // if, for, return
  ['keyword', 'control', 'go', 'source.go keyword.control.go'], // if, for, return
  ['keyword', 'declaration', 'typescript', 'source.ts meta.var.expr.ts storage.type.ts'], // const, let
  ['keyword', 'declaration', 'typescript', 'source.ts meta.function.ts storage.type.function.ts'], // function
  ['keyword', 'declaration', 'typescript', 'source.ts meta.class.ts storage.type.class.ts'], // class
  ['keyword', 'declaration', 'javascript', 'source.js meta.var.expr.js storage.type.js'], // const, let
  ['keyword', 'declaration', 'javascript', 'source.js meta.function.js storage.type.function.js'], // function
  ['keyword', 'declaration', 'javascript', 'source.js meta.class.js storage.type.class.js'], // class
  ['keyword', 'declaration', 'python', 'source.python meta.function.python storage.type.function.python'], // def
  ['keyword', 'declaration', 'python', 'source.python meta.class.python storage.type.class.python'], // class
  ['keyword', 'declaration', 'rust', 'source.rust keyword.other.rust storage.type.rust'], // let
  ['keyword', 'declaration', 'rust', 'source.rust storage.type.rust'], // const
  ['keyword', 'declaration', 'rust', 'source.rust meta.function.definition.rust keyword.other.fn.rust'], // fn
  ['keyword', 'declaration', 'rust', 'source.rust keyword.declaration.struct.rust storage.type.rust'], // struct
  ['keyword', 'declaration', 'go', 'source.go keyword.var.go'], // var
  ['keyword', 'declaration', 'go', 'source.go keyword.const.go'], // const
  ['keyword', 'declaration', 'go', 'source.go keyword.function.go'], // func
  ['keyword', 'declaration', 'go', 'source.go keyword.type.go'], // type
  ['function', 'declaration', 'typescript', 'source.ts meta.function.ts meta.definition.function.ts entity.name.function.ts', 'function.declaration'], // scale
  ['function', 'declaration', 'typescript', 'source.ts meta.class.ts meta.method.declaration.ts meta.definition.method.ts entity.name.function.ts', 'method.declaration'], // area
  ['function', 'declaration', 'javascript', 'source.js meta.function.js meta.definition.function.js entity.name.function.js', 'function.declaration'], // scale
  ['function', 'declaration', 'javascript', 'source.js meta.class.js meta.method.declaration.js meta.definition.method.js entity.name.function.js', 'method.declaration'], // area
  ['function', 'declaration', 'python', 'source.python meta.function.python entity.name.function.python'], // scale, area
  ['function', 'declaration', 'rust', 'source.rust meta.function.definition.rust entity.name.function.rust'], // scale, area
  ['function', 'declaration', 'go', 'source.go entity.name.function.go'], // scale, Area
  ['function', 'call', 'typescript', 'source.ts meta.block.ts meta.function-call.ts entity.name.function.ts', 'function'], // scale
  ['function', 'call', 'typescript', 'source.ts meta.function-call.ts entity.name.function.ts', 'method'], // area
  ['function', 'call', 'javascript', 'source.js meta.block.js meta.function-call.js entity.name.function.js', 'function'], // scale
  ['function', 'call', 'javascript', 'source.js meta.function-call.js entity.name.function.js', 'method'], // area
  ['function', 'call', 'python', 'source.python meta.function-call.python meta.function-call.generic.python'], // scale
  ['function', 'call', 'python', 'source.python meta.member.access.python meta.function-call.python meta.function-call.generic.python'], // area
  ['function', 'call', 'rust', 'source.rust meta.function.call.rust entity.name.function.rust'], // scale, area
  ['function', 'call', 'go', 'source.go entity.name.function.support.go'], // scale, Area
  ['class', 'declaration', 'typescript', 'source.ts meta.class.ts entity.name.type.class.ts', 'class.declaration'], // Circle
  ['class', 'declaration', 'javascript', 'source.js meta.class.js entity.name.type.class.js', 'class.declaration'], // Circle
  ['class', 'declaration', 'python', 'source.python meta.class.python entity.name.type.class.python'], // Circle
  ['class', 'declaration', 'rust', 'source.rust entity.name.type.struct.rust'], // Circle
  ['class', 'declaration', 'go', 'source.go entity.name.type.go'], // Circle
  ['class', 'reference', 'typescript', 'source.ts meta.function.ts meta.parameters.ts meta.type.annotation.ts entity.name.type.ts', 'class'], // Circle
  ['class', 'reference', 'typescript', 'source.ts meta.class.ts entity.other.inherited-class.ts', 'class'], // Shape
  ['class', 'reference', 'javascript', 'source.js meta.class.js entity.other.inherited-class.js', 'class'], // Shape
  ['class', 'reference', 'python', 'source.python meta.class.python meta.class.inheritance.python entity.other.inherited-class.python'], // Shape
  ['class', 'reference', 'rust', 'source.rust meta.function.definition.rust entity.name.type.rust'], // Circle
  ['class', 'reference', 'go', 'source.go entity.name.type.go'], // Circle
  ['variable', 'reference', 'typescript', 'source.ts meta.block.ts variable.other.readwrite.ts', 'variable'], // total
  ['variable', 'reference', 'typescript', 'source.ts meta.block.ts variable.other.readwrite.ts', 'variable.readonly'], // limit
  ['variable', 'reference', 'typescript', 'source.ts meta.function.ts meta.block.ts variable.other.readwrite.ts', 'parameter'], // value
  ['variable', 'reference', 'javascript', 'source.js meta.block.js variable.other.readwrite.js', 'variable'], // total
  ['variable', 'reference', 'javascript', 'source.js meta.block.js variable.other.readwrite.js', 'variable.readonly'], // limit
  ['variable', 'reference', 'javascript', 'source.js meta.function.js meta.block.js variable.other.readwrite.js', 'parameter'], // value
  ['variable', 'reference', 'python', 'source.python'], // total, value
  ['variable', 'reference', 'rust', 'source.rust variable.other.rust'], // total, value
  ['variable', 'reference', 'go', 'source.go variable.other.go'], // total, value
  ['variable', 'declaration', 'typescript', 'source.ts meta.var.expr.ts meta.var-single-variable.expr.ts meta.definition.variable.ts variable.other.readwrite.ts', 'variable.declaration'], // total
  ['variable', 'declaration', 'typescript', 'source.ts meta.var.expr.ts meta.var-single-variable.expr.ts meta.definition.variable.ts variable.other.constant.ts', 'variable.declaration.readonly'], // limit
  ['variable', 'declaration', 'typescript', 'source.ts meta.function.ts meta.parameters.ts variable.parameter.ts', 'parameter.declaration'], // value
  ['variable', 'declaration', 'javascript', 'source.js meta.var.expr.js meta.var-single-variable.expr.js meta.definition.variable.js variable.other.readwrite.js', 'variable.declaration'], // total
  ['variable', 'declaration', 'javascript', 'source.js meta.var.expr.js meta.var-single-variable.expr.js meta.definition.variable.js variable.other.constant.js', 'variable.declaration.readonly'], // limit
  ['variable', 'declaration', 'javascript', 'source.js meta.function.js meta.parameters.js variable.parameter.js', 'parameter.declaration'], // value
  ['variable', 'declaration', 'python', 'source.python'], // total
  ['variable', 'declaration', 'python', 'source.python constant.other.caps.python'], // LIMIT
  ['variable', 'declaration', 'python', 'source.python meta.function.python meta.function.parameters.python variable.parameter.function.language.python'], // value
  ['variable', 'declaration', 'rust', 'source.rust variable.other.rust'], // total
  ['variable', 'declaration', 'rust', 'source.rust constant.other.caps.rust'], // LIMIT
  ['variable', 'declaration', 'rust', 'source.rust meta.function.definition.rust variable.other.rust'], // value
  ['variable', 'declaration', 'go', 'source.go variable.other.assignment.go'], // total
  ['variable', 'declaration', 'go', 'source.go variable.other.constant.go'], // limit
  ['variable', 'declaration', 'go', 'source.go variable.parameter.go'], // value
  ['string', 'literal', 'typescript', 'source.ts meta.block.ts string.quoted.single.ts'], // small
  ['string', 'literal', 'javascript', 'source.js meta.block.js string.quoted.single.js'], // small
  ['string', 'literal', 'python', 'source.python string.quoted.single.python'], // large
  ['string', 'literal', 'rust', 'source.rust string.quoted.double.rust'], // b
  ['string', 'literal', 'go', 'source.go string.quoted.double.go'], // small
  ['number', 'literal', 'typescript', 'source.ts meta.var.expr.ts constant.numeric.decimal.ts'], // 42
  ['number', 'literal', 'javascript', 'source.js meta.var.expr.js constant.numeric.decimal.js'], // 42
  ['number', 'literal', 'python', 'source.python constant.numeric.dec.python'], // 42
  ['number', 'literal', 'rust', 'source.rust constant.numeric.decimal.rust'], // 42
  ['number', 'literal', 'go', 'source.go constant.numeric.decimal.go'], // 42
  ['comment', 'line', 'typescript', 'source.ts comment.line.double-slash.ts'], // A
  ['comment', 'line', 'javascript', 'source.js comment.line.double-slash.js'], // A
  ['comment', 'line', 'python', 'source.python comment.line.number-sign.python'], // A
  ['comment', 'line', 'rust', 'source.rust comment.line.double-slash.rust'], // A
  ['comment', 'line', 'go', 'source.go comment.line.double-slash.go'], // A
];

export const SYNTAX_CONTEXTS: readonly SyntaxContext[] = ROWS.map(([category, role, language, scopes, semantic]) => {
  const [type, ...modifiers] = semantic?.split('.') ?? [];
  return { category, role, language, scopes: scopes.split(' '), ...(type === undefined ? {} : { semantic: { type, modifiers } }) };
});
