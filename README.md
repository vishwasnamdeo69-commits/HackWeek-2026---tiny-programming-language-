# NovaScript

A tiny interpreted programming language, built from scratch in vanilla JavaScript, with a premium in-browser IDE.

> HackWeek 2026 project. This is **Phase 1**: variables, arithmetic, strings, and `print()`. No control flow yet — see [Phase 2](#phase-2-not-yet-implemented) below.

## Quick start

Because the app uses native ES modules, open it through a local server rather than a bare `file://` path (browsers block module imports over `file://`):

```bash
cd novascript
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Any static server works (`npx serve`, VS Code's Live Server, etc.).

## What's implemented

**Phase 1**
- `let x = 10` — variable declaration
- `x = x + 5` — reassignment
- Numbers and strings
- `+  -  *  /` arithmetic, with standard precedence and parentheses
- `print(...)`

**Phase 2**
- Boolean literals: `true`, `false`
- Comparisons: `==  !=  <  >  <=  >=`
- Logical operators: `and`, `or` (short-circuiting)
- Modulo: `%`
- `if` / `else` / `else if`
- `while` loops
- `repeat <count> { ... }` loops
- Nested blocks with proper scoping — `let` inside `{ ... }` shadows outer variables; plain assignment still reaches outer scope

Underneath both phases: a full lexer → parser → interpreter pipeline with readable syntax/runtime errors, and a dark, IDE-style UI (editor with line numbers, color-coded console, run/clear controls, live status indicator).

## Try it

```
let i = 1
while i <= 15 {
    if i % 15 == 0 {
        print("FizzBuzz")
    }
    else if i % 3 == 0 {
        print("Fizz")
    }
    else if i % 5 == 0 {
        print("Buzz")
    }
    else {
        print(i)
    }
    i = i + 1
}
```

## Project structure

```
index.html
css/
  variables.css     design tokens (color, type, spacing, shadow)
  base.css          resets and element defaults
  layout.css        app shell / grid
  components.css    buttons, panels, console lines, gutter, etc.
  animations.css    keyframes, reduced-motion handling
  responsive.css    tablet / mobile breakpoints
js/
  constants.js      token types, keywords, AST node types
  utils.js          char classifiers, formatting, debounce
  lexer.js          source text -> tokens
  parser.js         tokens -> AST
  runtime.js        Environment (variable scope) + runtime errors
  interpreter.js     AST -> executed program
  state.js          observable app state (source, log, status)
  renderer.js       state -> console/status DOM
  editor.js         textarea + gutter controller
  app.js            wires everything together, owns the Run pipeline
```

See each file's header comment for a workflow write-up of that module.

## Future versions (not yet implemented)

Intentionally left out, to be added without rewriting the pipeline above:

- functions
- arrays / objects
- classes
- `break` / `continue` / `return`
- `switch`
- user input
- `import`

## License

See `LICENSE`.
