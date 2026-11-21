# Lumen

[![CI a nasazení](https://github.com/neubauerlukas207-cell/lumen-lang/actions/workflows/deploy.yml/badge.svg)](https://github.com/neubauerlukas207-cell/lumen-lang/actions/workflows/deploy.yml)

**Hřiště:** <https://neubauerlukas207-cell.github.io/lumen-lang/>

Malý dynamicky typovaný programovací jazyk s **vlastním lexerem, parserem a interpretem** v TypeScriptu a hřištěm v prohlížeči. Má funkce jako hodnoty, closures, rekurzi, pole a mapy, cykly a přesné chybové hlášky s řádkem a sloupcem.

![Hřiště](docs/playground.jpg)

```js
fn counter() {
  let count = 0;
  return fn() { count += 1; return count; };
}
let next = counter();
next(); next();
print(next());                     // 3
print(map([1, 2, 3], fn(x) { return x * x; }));   // [1, 4, 9]
```

## Jak to funguje

```
zdrojový text ──► lexer ──► tokeny ──► Prattův parser ──► AST ──► interpret (tree-walking) ──► výstup
                 (pozice                (priorita                 (prostředí = řetěz scope,
                  řádek:sloupec)         operátorů)                closures, limit kroků a hloubky)
```

| Část | Soubor | Co dělá |
|---|---|---|
| Lexer | `src/lang/lexer.ts` | text → tokeny s pozicí; tolerantní režim pro zvýrazňování rozepsaného kódu |
| Parser | `src/lang/parser.ts` | **Prattův parser** (precedence climbing) – priorita a asociativita operátorů na jednom místě |
| AST | `src/lang/ast.ts` | typovaný strom (TypeScript discriminated unions) |
| Interpret | `src/lang/interpreter.ts` | vyhodnocení stromu, lexikální scope, closures, `return`/`break`/`continue` |
| Vestavěné funkce | `src/lang/builtins.ts` | `map`, `filter`, `reduce`, `sort`, `range`, `split`… – volají i uživatelské funkce |
| Hřiště | `src/main.ts`, `src/ui/` | editor se zvýrazněním přes vlastní lexer, běh ve **Web Workeru**, sdílení kódu odkazem |

**Bezpečnost běhu:** limit 5 milionů kroků (nekonečná smyčka), limit hloubky volání (nekonečná rekurze) a navíc tvrdý timeout workeru – stránka nikdy nezamrzne.

## Testy

- **89 jednotkových testů (Vitest)** – lexer, priorita operátorů (S-výrazy), syntaktické i běhové chyby s přesnou pozicí, scope a closures, kolekce, všechny ukázky z hřiště.
- **Testy vlastností:** 500 náhodných aritmetických výrazů musí dát stejný výsledek jako JavaScript (ověřuje prioritu a asociativitu) a 500 náhodných „rozbitých“ programů nesmí shodit interpret jinak než chybou s pozicí.
- **31 end-to-end testů (Playwright)** na desktopu i mobilu – spuštění všech ukázek, Ctrl+Enter, zvýraznění chybného řádku, nekonečná smyčka bez zamrznutí stránky, sdílený odkaz, zvýrazňování syntaxe.

## Technologie

TypeScript · Vite · Web Workers · Vitest · Playwright · GitHub Actions · GitHub Pages (bez frameworku a bez knihoven)

## Spuštění

```bash
npm install
npm run dev        # hřiště na http://localhost:5173
npm test           # jednotkové testy
npx playwright install chromium && npm run e2e
```

## Jazyk v kostce

- typy: číslo, řetězec, bool, `nil`, pole, mapa, funkce,
- nepravdivé jsou jen `false` a `nil` (0 i `""` jsou pravdivé),
- pole a mapy se předávají odkazem, záporný index počítá od konce (`a[-1]`),
- `{` na začátku příkazu je blok – mapa musí být ve výrazu (`let m = {"a": 1};`), stejně jako v JavaScriptu,
- `x += 1` je zkratka za `x = x + 1`, `fn jmeno() {}` za `let jmeno = fn() {};`.
