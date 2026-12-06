# Syntax contexts

A theme can give a function one color where it is declared and another one where it is called, or color it in some languages only. This page lists what VS Code 1.147.0 gives to common code in TypeScript, JavaScript, Python, Rust and Go: 90 contexts, for the seven syntax categories that must stay distinct.

**In general mode, the audit measures the syntax with this table**: each contrast of a category is that of its weakest context, and two categories are compared within one language, on their main role ([the checks](checks.md#syntax)). Strict mode keeps one scope for each category.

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

## How well they stand for other code

Five other samples check the table ([`test/data/inspect/check/`](../test/data/inspect/check/)). They were written after it was frozen, and no context comes from them. [`contexts-check.txt`](../test/data/contexts-check.txt) says what each of their 1,094 words is, with the rules above. It was written by hand before VS Code showed these samples. 744 words have a category and a role, and the 350 others are left out:

- 56: imports and names of modules and packages
- 48: the rest of a string or of a comment, counted by its first word
- 47: properties, fields and names of arguments
- 42: types built into the language
- 34: documentation comments
- 25: modifiers
- 21: words that are operators
- 17: `this` and `self`
- 17: variants of an enum
- 12: constants of the language
- 9: type parameters and lifetimes
- 8: object creations
- 6: macros and decorators
- 6: prefixes, escapes and formats of a string
- 1: regular expressions
- 1: the blank name `_`

There are two results, which do not say the same thing.

**1. With the exact scopes and semantic token, the package finds the color that VS Code shows, everywhere.** VS Code showed the samples of the table and the check samples with five themes: 4,346 and 11,109 places, with 2,015 and 3,928 distinct tokens. There is no difference, in the color or in the font style.

**2. 95.7% of the comparisons give the color of a context.** Each of the 744 words is compared in each of the 178 themes of the [corpus](../CONTRIBUTING.md#the-corpus): does it have the color of a context with the same category, role and language? The colors are those that the package finds, with the semantic tokens when the theme enables them. 126,738 of 132,432 comparisons say yes. This share is the one of these samples, not of all code. 404 words have exactly the stack of a context, so they cannot differ.

| Category and role | Words | With the exact stack of a context | Comparisons | Same color | Share |
| --- | ---: | ---: | ---: | ---: | ---: |
| keyword control | 101 | 58 | 17,978 | 17,870 | 99.3% |
| keyword declaration | 70 | 52 | 12,460 | 12,292 | 98.6% |
| function declaration | 31 | 21 | 5,518 | 5,174 | 93.7% |
| function call | 99 | 48 | 17,622 | 17,192 | 97.5% |
| class declaration | 14 | 9 | 2,492 | 2,373 | 95.2% |
| class reference | 51 | 18 | 9,078 | 7,864 | 86.6% |
| variable reference | 175 | 73 | 31,150 | 28,045 | 90.0% |
| variable declaration | 111 | 81 | 19,758 | 19,623 | 99.3% |
| string literal | 41 | 16 | 7,298 | 7,286 | 99.8% |
| number literal | 41 | 20 | 7,298 | 7,239 | 99.1% |
| comment line | 10 | 8 | 1,780 | 1,780 | 100.0% |
| **All** | 744 | 404 | 132,432 | 126,738 | 95.7% |

| Language | Words | With the exact stack of a context | Comparisons | Same color | Share |
| --- | ---: | ---: | ---: | ---: | ---: |
| typescript | 136 | 12 | 24,208 | 22,924 | 94.6% |
| javascript | 150 | 30 | 26,700 | 26,002 | 97.3% |
| python | 137 | 97 | 24,386 | 21,709 | 89.0% |
| rust | 162 | 120 | 28,836 | 28,372 | 98.3% |
| go | 159 | 145 | 28,302 | 27,731 | 97.9% |

### The exceptions

The 5,694 other comparisons, with their reason. The number after the words is how many themes of the 178 give them another color. [`contexts-check.json`](../test/data/contexts-check.json) has the scopes of each one. The table was not changed to remove any of them.

| Comparisons | Reason | Words, and themes |
| ---: | --- | --- |
| 1,595 | A variable given to a call, in an index or in an f-string. An ordinary variable of Python has no scope of its own, so it has those of the code around it, and many themes color the arguments of a call | python `rows`, `reverse`, `path`, `word`, `paths`, `error`: 105; python `line`, `url`, `found`: 105; python `word`, `count`: 105; python `paths`: 109; python `index`: 109; python `row`: 109; python `rows`: 4; python `limit`: 4 |
| 618 | An object of the library, which has scopes or a semantic modifier of its own | javascript `Math`: 74; javascript `JSON`: 95; javascript `localStorage`: 70; typescript `console`: 70 |
| 603 | A constant in capital letters, where it is used. It has a scope of its own, which the table only has where a constant is declared | rust `MAX_DEPTH`: 139; rust `SEPARATOR`: 139; python `MIN_LENGTH`: 127; python `STOP_WORDS`: 123; javascript `KEY`: 25; typescript `MAX_ATTEMPTS`: 25 |
| 487 | An interface, an enum or an alias of a type: the scope, the semantic token or both are not those of a class or a struct. A few themes also color the code around it, such as `meta.type.parameters` | typescript `Job`: 33; typescript `Console`: 42; typescript `Promise`: 42; typescript `State`: 40; typescript `Job`: 37; typescript `State`: 36; typescript `Handler`: 32; typescript `Handler`: 28; rust `Value`: 14 |
| 348 | A function of the language, which has a scope of its own | python `sorted`, `print`, `open`, `len`: 53; go `make`, `len`, `panic`: 6 |
| 344 | A variable that receives a function: for the grammar, it is an ordinary variable | go `double`: 172; rust `double`: 172 |
| 287 | A class or an enum before a dot: its scope is the one of a variable, `variable.other.object`. The table has types and base classes | typescript `State`: 70; javascript `Number`: 60; javascript `Settings`: 45; typescript `Queue`: 42 |
| 258 | A parameter that receives a function: for the language server, it is a function | typescript `resolve`: 129 |
| 216 | An exception of the library, which has a scope of its own | python `ValueError`: 108; python `OSError`: 108 |
| 168 | A class of the code after `except`: it has no scope of its own, like a variable | python `EmptyFile`: 168 |
| 160 | A conversion to a type: it has the scopes of a function call | go `Duration`: 160 |
| 144 | `struct` and `interface`, which have a scope of their own. The table has `type`, which comes before | go `interface`: 78; go `struct`: 66 |
| 118 | A special variable of Python, which has a scope of its own | python `__name__`: 118 |
| 84 | The keywords of errors, whose scope is `keyword.control.trycatch` | typescript `try`, `catch`, `finally`: 12; javascript `try`, `catch`: 12; javascript `throw`: 12; typescript `throw`: 12 |
| 59 | The `0x` of a hexadecimal number, which has another scope than its digits | go `0x10`: 59 |
| 50 | A function whose type the language server does not know, so it gives no semantic token: the contexts have one | typescript `split`, `entries`: 10; javascript `call`: 10; javascript `report`: 10; typescript `readFile`: 10 |
| 47 | A class or a function of the library, which has a semantic modifier of its own | javascript `fetch`: 16; typescript `setTimeout`: 16; typescript `TypeError`: 15 |
| 36 | A variable before a dot: the scope is `variable.other.object` | javascript `settings`: 4; javascript `listener`: 4; javascript `listeners`: 4; javascript `error`: 4; javascript `storage`: 4; javascript `response`: 4; javascript `defaults`: 4 |
| 24 | The keywords of a `switch`, whose scope is `keyword.control.switch` | javascript `case`, `default`: 4; typescript `case`, `default`: 4; javascript `switch`: 4; typescript `switch`: 4 |
| 12 | `lambda`, which has a scope of its own | python `lambda`: 12 |
| 12 | A declaration inside a class or a function: these themes color the code around it | javascript `const`: 4; typescript `const`: 4 |
| 12 | A string between backquotes, which has a scope of its own | go `index`: 6; javascript `cannot`: 2; typescript `job`: 2; typescript `stopped`: 2 |
| 6 | The variable of `catch`, which has no `meta.definition.variable` | javascript `error`: 3; typescript `error`: 3 |
| 6 | A parameter in brackets: these themes color the code around it | javascript `name`: 3 |
