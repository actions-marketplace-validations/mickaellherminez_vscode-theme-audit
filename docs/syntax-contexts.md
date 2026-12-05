# Syntax contexts

A theme can give a function one color where it is declared and another one where it is called, or color it in some languages only. This page lists what VS Code 1.147.0 gives to common code in TypeScript, JavaScript, Python, Rust and Go: 90 contexts, for the seven syntax categories that must stay distinct.

**The audit does not use this table yet.** Today, it measures each category with one scope ([the checks](checks.md#syntax)). Part 5 of [#68](https://github.com/mickaellherminez/vscode-theme-audit/issues/68) changes that.

No stack of scopes is written by hand. Each one was read in a running VS Code 1.147.0 (commit `8a14f0cc1b`), in its widget *Developer: Inspect Editor Tokens and Scopes*, on the samples of [`test/data/inspect/contexts/`](../test/data/inspect/contexts/), with 5 themes. `scripts/contexts.ts` copies them from this record to `src/contexts.ts` and to this page, which is not edited by hand. [CONTRIBUTING.md](../CONTRIBUTING.md#syntax-contexts) describes how to do it again.

## What each role is

| Category | Main role | Other role |
| --- | --- | --- |
| keyword | **control**: it chooses, repeats, leaves, waits, handles an error or starts a task, such as `if`, `else`, `for`, `while`, `match`, `case`, `return`, `break`, `throw`, `raise`, `try`, `await`, `with`, `defer`, `go`, `range` | declaration: it starts the declaration of a variable, a function or a type, such as `let`, `const`, `function`, `class`, `def`, `fn`, `struct`, `enum`, `interface`, `func` |
| function | **declaration**: the name of a function or a method, where it is written. A variable that receives a function (`const run = () => …`) is one too | call: that name, where the function is called. A function of the language or of its library (`len`, `parseInt`) is one too |
| class | **declaration**: the name of a class, or of another type that the code declares (a struct, an enum, an interface, a trait, an alias) | reference: the name of a type where it is used, such as a base class, the type of a parameter or the class of a static method. A type of the library (`Map`, `String`, `ValueError`) is one too |
| variable | **reference**: a variable, a constant or a parameter, where it is used. An object of the library (`console`, `Math`) is one too | declaration: a variable, a constant or a parameter, where it is declared, also by a loop |
| string, number | **literal**: each string, by the first word of its text, and each number | |
| comment | **line**: each line comment, by the first word of its text, and not its sign (`//` or `#`), which has one more scope | |

The main role is the one that a comparison between two categories will use.

**Left out, since the color says nothing certain about the category:**

- imports: every word of an import, the names of modules and packages, also where they are used (`fmt` in `fmt.Println`), and the package clause of Go;
- documentation comments, and the docstrings of Python;
- object creations: in `new Circle(2)` or `Circle{}`, the name is a class and a creation at the same time. In Python, `Circle(2)` has exactly the scopes of a function call, so no theme can tell them apart.

**Left out, since it is none of the seven categories:** properties, fields and the names of arguments; words that are operators (`in`, `of`, `as`, `and`, `or`, `not`, `is`, `new`, `typeof`, `instanceof`); modifiers (`async`, `export`, `static`, `readonly`, `pub`, `mut`, `extends`, `implements`, `impl`, `dyn`, `chan`); the types built into the language (`number`, `int`, `u32`, `str`, `error`, `map`); its constants (`true`, `None`, `nil`, `null`); `this`, `self`, `super` and `constructor`; type parameters and lifetimes; the variants of an enum, also `Some`, `None`, `Ok` and `Err`; macros, decorators, block comments, characters, regular expressions, the blank name `_`, and what is not a word.

## The contexts

Two words with the same scopes and the same semantic token make one context. The semantic tokens come from the language server of VS Code for TypeScript and JavaScript, and apply when the theme enables the semantic colors. VS Code gives none for Python, Rust and Go without another extension.

In Python and Rust, a constant in capital letters has a scope of its own, `constant.other.caps`. The table has it where it is declared, with the other constants, and not where it is used: the main role of a variable is an ordinary one.

### keyword

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **control** | typescript | `if` | `source.ts keyword.control.conditional.ts` |  |
| **control** | typescript | `for` | `source.ts meta.block.ts keyword.control.loop.ts` |  |
| **control** | typescript | `return` | `source.ts meta.function.ts meta.block.ts keyword.control.flow.ts` |  |
| **control** | javascript | `if` | `source.js keyword.control.conditional.js` |  |
| **control** | javascript | `for` | `source.js meta.block.js keyword.control.loop.js` |  |
| **control** | javascript | `return` | `source.js meta.function.js meta.block.js keyword.control.flow.js` |  |
| **control** | python | `if`, `for`, `return` | `source.python keyword.control.flow.python` |  |
| **control** | rust | `if`, `for`, `return` | `source.rust keyword.control.rust` |  |
| **control** | go | `if`, `for`, `return` | `source.go keyword.control.go` |  |
| declaration | typescript | `const`, `let` | `source.ts meta.var.expr.ts storage.type.ts` |  |
| declaration | typescript | `function` | `source.ts meta.function.ts storage.type.function.ts` |  |
| declaration | typescript | `class` | `source.ts meta.class.ts storage.type.class.ts` |  |
| declaration | javascript | `const`, `let` | `source.js meta.var.expr.js storage.type.js` |  |
| declaration | javascript | `function` | `source.js meta.function.js storage.type.function.js` |  |
| declaration | javascript | `class` | `source.js meta.class.js storage.type.class.js` |  |
| declaration | python | `def` | `source.python meta.function.python storage.type.function.python` |  |
| declaration | python | `class` | `source.python meta.class.python storage.type.class.python` |  |
| declaration | rust | `let` | `source.rust keyword.other.rust storage.type.rust` |  |
| declaration | rust | `const` | `source.rust storage.type.rust` |  |
| declaration | rust | `fn` | `source.rust meta.function.definition.rust keyword.other.fn.rust` |  |
| declaration | rust | `struct` | `source.rust keyword.declaration.struct.rust storage.type.rust` |  |
| declaration | go | `var` | `source.go keyword.var.go` |  |
| declaration | go | `const` | `source.go keyword.const.go` |  |
| declaration | go | `func` | `source.go keyword.function.go` |  |
| declaration | go | `type` | `source.go keyword.type.go` |  |

### function

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **declaration** | typescript | `scale` | `source.ts meta.function.ts meta.definition.function.ts entity.name.function.ts` | `function.declaration` |
| **declaration** | typescript | `area` | `source.ts meta.class.ts meta.method.declaration.ts meta.definition.method.ts entity.name.function.ts` | `method.declaration` |
| **declaration** | javascript | `scale` | `source.js meta.function.js meta.definition.function.js entity.name.function.js` | `function.declaration` |
| **declaration** | javascript | `area` | `source.js meta.class.js meta.method.declaration.js meta.definition.method.js entity.name.function.js` | `method.declaration` |
| **declaration** | python | `scale`, `area` | `source.python meta.function.python entity.name.function.python` |  |
| **declaration** | rust | `scale`, `area` | `source.rust meta.function.definition.rust entity.name.function.rust` |  |
| **declaration** | go | `scale`, `Area` | `source.go entity.name.function.go` |  |
| call | typescript | `scale` | `source.ts meta.block.ts meta.function-call.ts entity.name.function.ts` | `function` |
| call | typescript | `area` | `source.ts meta.function-call.ts entity.name.function.ts` | `method` |
| call | javascript | `scale` | `source.js meta.block.js meta.function-call.js entity.name.function.js` | `function` |
| call | javascript | `area` | `source.js meta.function-call.js entity.name.function.js` | `method` |
| call | python | `scale` | `source.python meta.function-call.python meta.function-call.generic.python` |  |
| call | python | `area` | `source.python meta.member.access.python meta.function-call.python meta.function-call.generic.python` |  |
| call | rust | `scale`, `area` | `source.rust meta.function.call.rust entity.name.function.rust` |  |
| call | go | `scale`, `Area` | `source.go entity.name.function.support.go` |  |

### class

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **declaration** | typescript | `Circle` | `source.ts meta.class.ts entity.name.type.class.ts` | `class.declaration` |
| **declaration** | javascript | `Circle` | `source.js meta.class.js entity.name.type.class.js` | `class.declaration` |
| **declaration** | python | `Circle` | `source.python meta.class.python entity.name.type.class.python` |  |
| **declaration** | rust | `Circle` | `source.rust entity.name.type.struct.rust` |  |
| **declaration** | go | `Circle` | `source.go entity.name.type.go` |  |
| reference | typescript | `Circle` | `source.ts meta.function.ts meta.parameters.ts meta.type.annotation.ts entity.name.type.ts` | `class` |
| reference | typescript | `Shape` | `source.ts meta.class.ts entity.other.inherited-class.ts` | `class` |
| reference | javascript | `Shape` | `source.js meta.class.js entity.other.inherited-class.js` | `class` |
| reference | python | `Shape` | `source.python meta.class.python meta.class.inheritance.python entity.other.inherited-class.python` |  |
| reference | rust | `Circle` | `source.rust meta.function.definition.rust entity.name.type.rust` |  |
| reference | go | `Circle` | `source.go entity.name.type.go` |  |

### variable

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **reference** | typescript | `total` | `source.ts meta.block.ts variable.other.readwrite.ts` | `variable` |
| **reference** | typescript | `limit` | `source.ts meta.block.ts variable.other.readwrite.ts` | `variable.readonly` |
| **reference** | typescript | `value` | `source.ts meta.function.ts meta.block.ts variable.other.readwrite.ts` | `parameter` |
| **reference** | javascript | `total` | `source.js meta.block.js variable.other.readwrite.js` | `variable` |
| **reference** | javascript | `limit` | `source.js meta.block.js variable.other.readwrite.js` | `variable.readonly` |
| **reference** | javascript | `value` | `source.js meta.function.js meta.block.js variable.other.readwrite.js` | `parameter` |
| **reference** | python | `total`, `value` | `source.python` |  |
| **reference** | rust | `total`, `value` | `source.rust variable.other.rust` |  |
| **reference** | go | `total`, `value` | `source.go variable.other.go` |  |
| declaration | typescript | `total` | `source.ts meta.var.expr.ts meta.var-single-variable.expr.ts meta.definition.variable.ts variable.other.readwrite.ts` | `variable.declaration` |
| declaration | typescript | `limit` | `source.ts meta.var.expr.ts meta.var-single-variable.expr.ts meta.definition.variable.ts variable.other.constant.ts` | `variable.declaration.readonly` |
| declaration | typescript | `value` | `source.ts meta.function.ts meta.parameters.ts variable.parameter.ts` | `parameter.declaration` |
| declaration | javascript | `total` | `source.js meta.var.expr.js meta.var-single-variable.expr.js meta.definition.variable.js variable.other.readwrite.js` | `variable.declaration` |
| declaration | javascript | `limit` | `source.js meta.var.expr.js meta.var-single-variable.expr.js meta.definition.variable.js variable.other.constant.js` | `variable.declaration.readonly` |
| declaration | javascript | `value` | `source.js meta.function.js meta.parameters.js variable.parameter.js` | `parameter.declaration` |
| declaration | python | `total` | `source.python` |  |
| declaration | python | `LIMIT` | `source.python constant.other.caps.python` |  |
| declaration | python | `value` | `source.python meta.function.python meta.function.parameters.python variable.parameter.function.language.python` |  |
| declaration | rust | `total` | `source.rust variable.other.rust` |  |
| declaration | rust | `LIMIT` | `source.rust constant.other.caps.rust` |  |
| declaration | rust | `value` | `source.rust meta.function.definition.rust variable.other.rust` |  |
| declaration | go | `total` | `source.go variable.other.assignment.go` |  |
| declaration | go | `limit` | `source.go variable.other.constant.go` |  |
| declaration | go | `value` | `source.go variable.parameter.go` |  |

### string

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **literal** | typescript | `small` | `source.ts meta.block.ts string.quoted.single.ts` |  |
| **literal** | javascript | `small` | `source.js meta.block.js string.quoted.single.js` |  |
| **literal** | python | `large` | `source.python string.quoted.single.python` |  |
| **literal** | rust | `b` | `source.rust string.quoted.double.rust` |  |
| **literal** | go | `small` | `source.go string.quoted.double.go` |  |

### number

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **literal** | typescript | `42` | `source.ts meta.var.expr.ts constant.numeric.decimal.ts` |  |
| **literal** | javascript | `42` | `source.js meta.var.expr.js constant.numeric.decimal.js` |  |
| **literal** | python | `42` | `source.python constant.numeric.dec.python` |  |
| **literal** | rust | `42` | `source.rust constant.numeric.decimal.rust` |  |
| **literal** | go | `42` | `source.go constant.numeric.decimal.go` |  |

### comment

| Role | Language | Code | Scopes, outermost first | Semantic token |
| --- | --- | --- | --- | --- |
| **line** | typescript | `A` | `source.ts comment.line.double-slash.ts` |  |
| **line** | javascript | `A` | `source.js comment.line.double-slash.js` |  |
| **line** | python | `A` | `source.python comment.line.number-sign.python` |  |
| **line** | rust | `A` | `source.rust comment.line.double-slash.rust` |  |
| **line** | go | `A` | `source.go comment.line.double-slash.go` |  |
