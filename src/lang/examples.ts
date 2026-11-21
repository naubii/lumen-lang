/** Ukázkové programy pro hřiště. `expected` = očekávaný výstup – ověřují ho testy. */
export interface Example {
  id: string
  title: string
  code: string
  expected: string[]
}

export const EXAMPLES: Example[] = [
  {
    id: 'ahoj',
    title: 'Ahoj světe',
    code: `// Proměnné, řetězce a výpis
let jmeno = "Lumen";
let verze = 1;
print("Ahoj, " + jmeno + " " + verze + "!");
print("2 + 3 * 4 =", 2 + 3 * 4);
`,
    expected: ['Ahoj, Lumen 1!', '2 + 3 * 4 = 14'],
  },
  {
    id: 'fizzbuzz',
    title: 'FizzBuzz',
    code: `for i in range(1, 16) {
  if i % 15 == 0 {
    print("FizzBuzz");
  } else if i % 3 == 0 {
    print("Fizz");
  } else if i % 5 == 0 {
    print("Buzz");
  } else {
    print(i);
  }
}
`,
    expected: ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz'],
  },
  {
    id: 'fibonacci',
    title: 'Rekurze a memoizace',
    code: `// Naivní rekurze je exponenciální – s mapou jako cache lineární
fn fib(n) {
  if n < 2 { return n; }
  return fib(n - 1) + fib(n - 2);
}

let cache = {};
fn fibMemo(n) {
  if n < 2 { return n; }
  let key = str(n);
  if has(cache, key) { return cache[key]; }
  cache[key] = fibMemo(n - 1) + fibMemo(n - 2);
  return cache[key];
}

print(map(range(10), fib));
print("fib(70) =", fibMemo(70));
`,
    expected: ['[0, 1, 1, 2, 3, 5, 8, 13, 21, 34]', 'fib(70) = 190392490709135'],
  },
  {
    id: 'closure',
    title: 'Closures',
    code: `// Funkce si pamatuje prostředí, ve kterém vznikla
fn counter() {
  let count = 0;
  return fn() {
    count += 1;
    return count;
  };
}

let a = counter();
let b = counter();
a(); a();
print("a:", a(), "b:", b());

fn adder(x) { return fn(y) { return x + y; }; }
let plus10 = adder(10);
print(map([1, 2, 3], plus10));
`,
    expected: ['a: 3 b: 1', '[11, 12, 13]'],
  },
  {
    id: 'quicksort',
    title: 'Quicksort',
    code: `fn quicksort(xs) {
  if len(xs) <= 1 { return xs; }
  let pivot = xs[0];
  let rest = [];
  for i in range(1, len(xs)) { push(rest, xs[i]); }
  let less = filter(rest, fn(x) { return x < pivot; });
  let more = filter(rest, fn(x) { return x >= pivot; });
  return quicksort(less) + [pivot] + quicksort(more);
}

print(quicksort([33, 4, 15, 8, 42, 16, 23, 4]));
print(sort(["hruška", "jablko", "banán"]));
`,
    expected: ['[4, 4, 8, 15, 16, 23, 33, 42]', '["banán", "hruška", "jablko"]'],
  },
  {
    id: 'slova',
    title: 'Četnost slov (mapy)',
    code: `let text = "kos kos sova kos sova datel";
let counts = {};
for word in split(text, " ") {
  if !has(counts, word) { counts[word] = 0; }
  counts[word] += 1;
}
for word in sort(keys(counts)) {
  print(word + ":", "*" * counts[word]);
}
let total = reduce(map(keys(counts), fn(k) { return counts[k]; }), fn(a, b) { return a + b; }, 0);
print("celkem", total, "slov");
`,
    expected: ['datel: *', 'kos: ***', 'sova: **', 'celkem 6 slov'],
  },
  {
    id: 'prvocisla',
    title: 'Eratosthenovo síto',
    code: `fn primes(limit) {
  let isPrime = [];
  for i in range(limit + 1) { push(isPrime, true); }
  isPrime[0] = false;
  isPrime[1] = false;
  let p = 2;
  while p * p <= limit {
    if isPrime[p] {
      let k = p * p;
      while k <= limit { isPrime[k] = false; k += p; }
    }
    p += 1;
  }
  return filter(range(limit + 1), fn(n) { return isPrime[n]; });
}
print(primes(50));
`,
    expected: ['[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]'],
  },
  {
    id: 'chyba',
    title: 'Chybová hláška',
    code: `// Interpret ukáže řádek, sloupec a místo chyby
let body = [10, 20, 30];
print("součet:", body[0] + body[1]);
print(body[5]);
`,
    expected: ['součet: 30'],
  },
]
