// Writes the face a game sees of a library made into C++: from the types of what the entry file exports, a header with a
// struct to every interface (and what the TypeScript says of it), a function to every function, and the lines that fill the
// structs from the library's own values and back. A game includes the header alone and knows nothing of JavaScript.
//
// A number is a double, a text a std::string, a list a std::vector, a pair of numbers a std::array, a typed array a vector
// of its own numbers, a record a list of names and values in their order. What may be left out is a std::optional, but for
// a list, which is then empty: an empty one is as good as none that was given. A union of objects is one struct with the fields of all of them.
// A class is a class: `Name::make` calls its constructor, and what is not private of it can be asked. The thing itself stays with the library, on the
// thread that made it.
export function apiOf({ ts, ck, file, faces, openTo, name, made, wrapped, word }) {
  const TF = ts.TypeFlags, K = ts.SyntaxKind, structs = [], named = new Map([['Named', null], ['Answer', null], ['Within', null]]), known = new Map();
  const TYPED = { Float32Array: 'float', Float64Array: 'double', Int8Array: 'int8_t', Uint8Array: 'uint8_t', Uint8ClampedArray: 'uint8_t', Int16Array: 'int16_t', Uint16Array: 'uint16_t', Int32Array: 'int32_t', Uint32Array: 'uint32_t' };
  const WORDS = new Set('alignas and asm auto bool break case catch char class const continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new not operator or private protected public register return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while xor far near'.split(' '));
  const own = (s) => { const t = s.replace(/[^A-Za-z0-9_]/g, '_'); return WORDS.has(t) || /^[0-9]/.test(t) ? `${t}_` : t; };
  const cap = (s) => own(s).replace(/^./, (c) => c.toUpperCase());
  const told = (sym, pad) => { const t = ts.displayPartsToString(sym?.getDocumentationComment(ck) ?? []).trim(); return t ? `${pad}/** ${t.replace(/\*\//g, '* /').split(/\r?\n/).join(`\n${pad} * `)} */\n` : ''; };
  const fail = (what) => { throw new Error(`the C++ interface has no way to say ${what}`); };
  const none = TF.Undefined | TF.Null | TF.Void;
  /** An object, or several that one thing is at once (`Country & { id: string }`), whose fields are then those of all. */
  const isObject = (x) => !!(x.flags & TF.Object) || (!!x.isIntersection?.() && x.types.every(isObject));
  const partsOf = (T) => (T.isUnion() ? T.types : [T]).filter((x) => !(x.flags & none));
  const mayBeNone = (T) => (T.isUnion() ? T.types : [T]).some((x) => x.flags & none);
  /** The name of a struct: the interface's, or, for a type that has none, that of where it stands. */
  function nameFor(T, hint) {
    const s = T.aliasSymbol ?? T.symbol, given = s && !/^(__|Partial$|Pick$|Omit$|Required$|Readonly$|Record$|Object$)/.test(s.name) ? s.name : undefined;
    let n = cap(given ?? hint);
    if (named.has(n) && named.get(n) !== T) n = cap(hint);
    for (let i = 2, base = n; named.has(n) && named.get(n) !== T; i++) n = `${base}${i}`;
    named.set(n, T);
    return n;
  }
  function structOf(T, members, hint) {
    if (known.has(T)) return known.get(T);
    const n = nameFor(T, hint), s = { name: n, doc: /^(Partial|Pick|Omit|Required|Readonly|Record)$/.test((T.aliasSymbol ?? T.symbol)?.name) ? '' : told(T.aliasSymbol ?? T.symbol, ''), fields: [] };
    known.set(T, n);
    const all = new Map();
    for (const M of members) for (const p of ck.getPropertiesOfType(M)) all.set(p.name, [...(all.get(p.name) ?? []), p]);
    for (const [k, ps] of all) {
      const kinds = ps.map((p) => ck.getTypeOfSymbolAtLocation(p, file)), fns = kinds.every((x) => partsOf(x).every((y) => y.getCallSignatures().length));
      if (fns) continue;
      const loose = ps.length < members.length || ps.some((p) => p.flags & ts.SymbolFlags.Optional) || kinds.some(mayBeNone), c = [...new Set(kinds.map((x) => cpp(x, `${n}${cap(k)}`, true)))];
      const one = c.length === 1 ? c[0] : `std::variant<${[...new Set(c.flatMap((x) => (x.startsWith('std::variant<') ? split(x) : [x])))].join(', ')}>`;
      s.fields.push({ key: k, name: own(k), loose, c: loose && !/^(std::vector|Named)</.test(one) ? `std::optional<${one}>` : one, doc: ps.map((p) => told(p, '  ')).find(Boolean) ?? '' });
    }
    structs.push(s);
    return n;
  }
  /** What a variant is made of. */
  function split(v) {
    const out = []; let deep = 0, from = 13;
    for (let i = 13; i < v.length; i++) { if (v[i] === '<') deep++; else if (v[i] === '>' && deep-- === 0) { out.push(v.slice(from, i)); break; } else if (v[i] === ',' && !deep) out.push(v.slice(from, i)), (from = i + 2); }
    return out;
  }
  /** The C++ of a type; `bare` where whoever asks sees himself to it that it may be missing. */
  function cpp(T, hint, bare = false) {
    const ps = partsOf(T), one = (c) => (!bare && mayBeNone(T) && !/^(std::vector|Named)</.test(c) ? `std::optional<${c}>` : c);
    if (!ps.length) fail(`nothing at all (${hint})`);
    if (ps.every((x) => x.flags & TF.NumberLike)) return one('double');
    if (ps.every((x) => x.flags & TF.StringLike || (x.isIntersection?.() && x.types.some((y) => y.flags & TF.StringLike)))) return one('std::string');
    if (ps.every((x) => x.flags & TF.BooleanLike)) return one('bool');
    const objects = ps.filter((x) => isObject(x) && !ck.isArrayType(x) && !ck.isTupleType(x) && !TYPED[x.symbol?.name] && !ck.getIndexTypeOfType(x, ts.IndexKind.String));
    if (objects.length === ps.length && ps.length > 1) return one(structOf(T.isUnion() && T.types.length === ps.length ? T : ck.getNonNullableType(T), ps, hint));
    if (ps.length > 1) {
      const c = [];
      if (ps.some((x) => x.flags & TF.NumberLike)) c.push('double');
      if (ps.some((x) => x.flags & TF.BooleanLike)) c.push('bool');
      if (ps.some((x) => x.flags & TF.StringLike)) c.push('std::string');
      for (const x of ps) if (isObject(x)) c.push(cpp(x, hint));
        else if (!(x.flags & (TF.NumberLike | TF.BooleanLike | TF.StringLike))) fail(`${ck.typeToString(x)}, one of several things that ${hint} may be`);
      return one(`std::variant<${[...new Set(c)].join(', ')}>`);
    }
    const [x] = ps, held = x.symbol?.valueDeclaration;
    // (one of the classes that are offered is handed on as what it is)
    if (held && faces.includes(held)) return one(own(x.symbol.name));
    if (x.flags & (TF.Any | TF.Unknown)) fail(`what has no type (${hint})`);
    const typed = TYPED[x.symbol?.name];
    if (typed) return `std::vector<${typed}>`;
    if (ck.isTupleType(x)) {
      const es = ck.getTypeArguments(x).map((e, i) => cpp(e, `${hint}${i + 1}`)), same = new Set(es);
      return one(same.size === 1 ? `std::array<${es[0]}, ${es.length}>` : `std::tuple<${es.join(', ')}>`);
    }
    if (ck.isArrayType(x)) return `std::vector<${cpp(ck.getTypeArguments(x)[0], hint)}>`;
    const index = ck.getIndexTypeOfType(x, ts.IndexKind.String);
    if (index) return `Named<${cpp(index, hint)}>`;
    // (a record of a few names that are known is a struct like another)
    if (isObject(x)) return one(structOf(x, [x], hint));
    return fail(`${ck.typeToString(x)} (${hint})`);
  }

  const fns = [], classes = [];
  /** How something is called: `n` is what names are made of for the types that have none. */
  function called(s, n, pad = '') {
    const sig = ck.getSignatureFromDeclaration(s), R = ts.isConstructorDeclaration(s) ? undefined : ck.getReturnTypeOfSignature(sig);
    // (a number that may be left out is not the same as nought, and a text not the same as an empty one)
    // (one that is taken apart where it comes in is called by its type)
    const params = sig.parameters.map((p, i) => { const T = ck.getTypeOfSymbolAtLocation(p, s), d = s.parameters[i], loose = !!d.questionToken || !!d.initializer, sym = T.aliasSymbol ?? T.symbol, called = !ts.isIdentifier(d.name) ? (sym && !sym.name.startsWith('__') ? sym.name : 'given').replace(/^./, (x) => x.toLowerCase()) : p.name, c = cpp(ck.getNonNullableType(T), cap(`${n}${cap(called)}`)); return { name: own(called), loose, c: loose && /^(double|bool|std::string)$/.test(c) ? `std::optional<${c}>` : c }; });
    return { node: s, params, ret: !R || R.flags & TF.Void ? 'void' : cpp(R, `${cap(n)}Result`), doc: s.name ? told(ck.getSymbolAtLocation(s.name), pad) : '' };
  }
  /** Whether something does things and is no plain data: a class that is made of such is handed out by the library alone. */
  const works = (T) => partsOf(T).some((x) => isObject(x) && !ck.isArrayType(x) && !ck.isTupleType(x) && !TYPED[x.symbol?.name] && !faces.includes(x.symbol?.valueDeclaration) && ck.getPropertiesOfType(x).some((p) => partsOf(ck.getTypeOfSymbolAtLocation(p, file)).some((y) => y.getCallSignatures().length)));
  for (const s of faces) {
    if (ts.isFunctionDeclaration(s)) { fns.push({ ...called(s, s.name.text), name: own(s.name.text) }); continue; }
    const n = s.name.text, ctor = s.members.find((m) => ts.isConstructorDeclaration(m) && m.body);
    classes.push({ node: s, name: nameFor(ck.getTypeAtLocation(s), n), doc: told(ck.getSymbolAtLocation(s.name), ''), make: !ctor ? { params: [] } : ctor.parameters.some((p) => works(ck.getTypeAtLocation(p))) ? null : called(ctor, n), does: s.members.filter(openTo).map((m) => ({ ...called(m, `${n}${cap(m.name.text)}`, '  '), name: own(m.name.text), fixed: !!m.modifiers?.some((x) => x.kind === K.StaticKeyword) })) });
  }
  const arg = (p) => (p.c === 'double' || p.c === 'bool' ? `${p.c} ${p.name}` : `const ${p.c}& ${p.name}`), empty = (p) => (p.loose ? ' = {}' : '');
  const listed = (ps, by = '') => ps.map((p) => arg(p) + (by ? empty(p) : '')).join(', '), gives = (r) => `Answer<${r === 'void' ? 'bool' : r}>`;
  // (a struct stands after those it holds; what holds itself does so in a list, and a list may be of what is only named yet)
  const header = `${made}// What a game sees of the library: made from the types of its TypeScript, whose words these are.
#pragma once
#include <array>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <tuple>
#include <utility>
#include <variant>
#include <vector>

namespace ${name} {

/** Names and what stands under them, in the order they were given. */
template <class T> struct Named : std::vector<std::pair<std::string, T>> {
  using std::vector<std::pair<std::string, T>>::vector;
  const T* find(const std::string& name) const { for (const auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
};
/** What was asked for, or why it cannot be. */
template <class T> struct Answer {
  std::optional<T> value;
  /** Why there is nothing: a request that contradicts itself says what does. */
  std::string why;
  explicit operator bool() const { return value.has_value(); }
  T& operator*() & { return *value; }
  const T& operator*() const& { return *value; }
  /** (of an answer that nobody keeps the thing itself, so that a loop over what a call gave has something to go through) */
  T operator*() && { return std::move(*value); }
  T* operator->() { return &*value; }
  const T* operator->() const { return &*value; }
};

${structs.map((s) => `struct ${s.name};`).join('\n')}
${classes.map((c) => `class ${c.name};\n`).join('')}
${structs.map((s) => `${s.doc}struct ${s.name} {\n${s.fields.map((f) => `${f.doc}  ${f.c} ${f.name}${f.c === 'double' ? ' = 0' : f.c === 'bool' ? ' = false' : f.c.startsWith('std::array<double') ? '{}' : ''};`).join('\n')}\n};`).join('\n\n')}

${fns.map((f) => `${f.doc}${gives(f.ret)} ${f.name}(${listed(f.params, '=')});`).join('\n')}
${classes.map((c) => `
${c.doc}class ${c.name} {
 public:
  /** It lives on the thread that makes it and is asked there alone; a copy is the same thing again, and the last one may be let go anywhere. */
${c.make ? `  static Answer<${c.name}> make(${listed(c.make.params, '=')});\n` : ''}  explicit operator bool() const { return (bool)own; }
${c.does.map((f) => `${f.doc}  ${f.fixed ? 'static ' : ''}${gives(f.ret)} ${f.name}(${listed(f.params, '=')})${f.fixed ? '' : ' const'};`).join('\n')}

 private:
  friend struct Within;
  std::shared_ptr<void> own;
};`).join('\n')}

/** Any of these as JSON, and back: false for a text that is none. */
${structs.map((s) => `std::string json(const ${s.name}& o);\nbool read(const std::string& text, ${s.name}& o);`).join('\n')}

/** Makes the library ready on this thread, which the first call does otherwise: some hundredths of a second. */
void start();
/** Gives back all the memory the library holds on this thread. A thread that ends does it by itself. What was handed out stays. */
void leave();

}  // namespace ${name}
`;
  const source = `${made}#include "${name}.h"
#include "gen.h"
namespace gen { inline namespace JS_ABI {
${[...fns, ...classes.flatMap((c) => [c, ...c.does])].map((f) => `V ${wrapped(f.node)}(Fn*, V me, const V* a, int n);`).join('\n')}
} }
namespace ${name} {
struct Within { template <class T> static auto& of(T& o) { return o.own; } };
namespace {
using js::V;
${classes.map((c) => `void take(V v, ${c.name}& o) { Within::of(o) = js::nullish(v) ? nullptr : js::keep(v); }\nV give(const ${c.name}& o) { return js::kept(Within::of(o)); }`).join('\n')}
${structs.map((s) => `void take(V v, ${s.name}& o);\nV give(const ${s.name}& o);`).join('\n')}
void take(V v, double& o) { o = js::toNum(v); }
void take(V v, bool& o) { o = js::truthy(v); }
void take(V v, std::string& o) { if (js::isStr(v)) o = js::utf8(v); }
V give(double d) { return js::num(d); }
V give(bool b) { return js::boolean(b); }
V give(const std::string& s) { return js::str(s); }
template <class T> void take(V v, std::vector<T>& o);
template <class T> void take(V v, std::optional<T>& o);
template <class T> void take(V v, Named<T>& o);
template <class T, size_t N> void take(V v, std::array<T, N>& o);
template <class... T> void take(V v, std::tuple<T...>& o);
template <class... T> void take(V v, std::variant<T...>& o);
template <class T> V give(const std::vector<T>& o);
template <class T> V give(const std::optional<T>& o);
template <class T> V give(const Named<T>& o);
template <class T, size_t N> V give(const std::array<T, N>& o);
template <class... T> V give(const std::tuple<T...>& o);
template <class... T> V give(const std::variant<T...>& o);

/** Whether a typed array has these numbers in it. */
template <class T> bool holds(V v) { if constexpr (std::is_arithmetic_v<T> && !std::is_same_v<T, bool>) return js::is(v, js::TYPED) && (js::TypedKind)js::cell(v)->flags == js::TypedOf<T>::k; else return false; }
template <class T> void take(V v, std::vector<T>& o) {
  o.clear();
  if (js::nullish(v)) return;
  if constexpr (std::is_arithmetic_v<T> && !std::is_same_v<T, bool>) {
    if (holds<T>(v)) { const js::Typed* t = js::typed(v); o.resize(t->aux); if (t->aux) std::memcpy(o.data(), t->d, t->aux * sizeof(T)); return; }
  }
  const V l = js::asList(v);
  o.resize(js::count(l));
  for (uint32_t i = 0; i < js::count(l); i++) {
    if constexpr (std::is_same_v<T, bool>) o[i] = js::truthy(js::at(l, i));
    else if constexpr (std::is_arithmetic_v<T>) o[i] = (T)js::toNum(js::at(l, i));
    else take(js::at(l, i), o[i]);
  }
}
template <class T> void take(V v, std::optional<T>& o) { o.reset(); if (!js::nullish(v)) take(v, o.emplace()); }
template <class T> void take(V v, Named<T>& o) {
  o.clear();
  if (js::nullish(v)) return;
  const V l = js::entriesOf(v);
  for (uint32_t i = 0; i < js::count(l); i++) { o.emplace_back(js::utf8(js::idx(js::at(l, i), 0)), T{}); take(js::idx(js::at(l, i), 1), o.back().second); }
}
template <class T, size_t N> void take(V v, std::array<T, N>& o) { for (size_t i = 0; i < N; i++) take(js::idx(v, (double)i), o[i]); }
template <class... T, size_t... I> void takeEach(V v, std::tuple<T...>& o, std::index_sequence<I...>) { (take(js::idx(v, (double)I), std::get<I>(o)), ...); }
template <class... T> void take(V v, std::tuple<T...>& o) { takeEach(v, o, std::index_sequence_for<T...>()); }
template <class T> struct Is { static bool of(V v) { return js::is(v, js::OBJ); } };
template <> struct Is<double> { static bool of(V v) { return js::isNum(v); } };
template <> struct Is<bool> { static bool of(V v) { return js::isBool(v); } };
template <> struct Is<std::string> { static bool of(V v) { return js::isStr(v); } };
template <class T> struct Is<std::vector<T>> { static bool of(V v) { return js::isArr(v) || holds<T>(v); } };
template <class T, size_t N> struct Is<std::array<T, N>> { static bool of(V v) { return js::isArr(v) && js::count(v) == N; } };
template <class... T> struct Is<std::tuple<T...>> { static bool of(V v) { return js::isArr(v) && js::count(v) == sizeof...(T); } };
template <class T, class... All> bool takeAs(V v, std::variant<All...>& o) { if (!Is<T>::of(v)) return false; T x{}; take(v, x); o = std::move(x); return true; }
template <class... T> void take(V v, std::variant<T...>& o) { (takeAs<T>(v, o) || ...); }

template <class T> V give(const std::vector<T>& o) {
  if constexpr (std::is_arithmetic_v<T> && !std::is_same_v<T, bool> && !std::is_same_v<T, double>) {
    const V t = js::newTyped(js::TypedOf<T>::k, js::num((double)o.size()), js::U, js::U);
    if (!o.empty()) std::memcpy(js::typed(t)->d, o.data(), o.size() * sizeof(T));
    return t;
  } else {
    const V l = js::array({});
    for (const auto& x : o) js::push(l, {give((const T&)x)});
    return l;
  }
}
template <class T> V give(const std::optional<T>& o) { return o ? give(*o) : js::U; }
template <class T> V give(const Named<T>& o) { const V v = js::newObject(); for (const auto& e : o) js::define(v, js::intern(e.first.data(), e.first.size()), give(e.second)); return v; }
template <class T, size_t N> V give(const std::array<T, N>& o) { const V l = js::array({}); for (const T& x : o) js::push(l, {give(x)}); return l; }
template <class... T> V give(const std::tuple<T...>& o) { return std::apply([](const T&... x) { return js::array({give(x)...}); }, o); }
template <class... T> V give(const std::variant<T...>& o) { return std::visit([](const auto& x) { return give(x); }, o); }

${structs.map((s) => `void take(V v, ${s.name}& o) {\n  if (js::nullish(v)) return;\n${s.fields.map((f) => `  take(js::getName(v, ${word(f.key)}), o.${f.name});`).join('\n')}\n}\nV give(const ${s.name}& o) {\n  const V v = js::newObject();\n${s.fields.map((f) => `  ${f.c.startsWith('std::optional<') ? `if (o.${f.name}) ` : f.loose ? `if (!o.${f.name}.empty()) ` : ''}js::define(v, ${word(f.key)}, give(o.${f.name}));`).join('\n')}\n  return v;\n}`).join('\n')}

/** Runs something in the library, and says why where it was refused. */
template <class T, class Do> Answer<T> asked(Do run) {
  Answer<T> out;
  js::within([&] {
    try {
      gen::init();
      run(out.value.emplace());
    } catch (const js::Thrown& t) {
      out.value.reset();
      out.why = js::is(t.v, js::OBJ) ? js::utf8(js::getName(t.v, js::intern("message"))) : js::utf8(t.v);
      if (out.why.empty()) out.why = "refused";
    }
  });
  return out;
}
}  // namespace

${[...fns, ...classes.flatMap((c) => c.does.map((f) => ({ ...f, of: c })))].map((f) => { const r = f.ret === 'void' ? 'bool' : f.ret, c = `gen::${wrapped(f.node)}(nullptr, ${f.of && !f.fixed ? 'js::kept(own)' : 'js::U'}, a, ${f.params.length})`; return `Answer<${r}> ${f.of ? `${f.of.name}::` : ''}${f.name}(${listed(f.params)})${f.of && !f.fixed ? ' const' : ''} {\n  return ${name}::asked<${r}>([&](${r}& it_) {\n    const V a[] = {${f.params.map((p) => `${name}::give(${p.name})`).join(', ') || 'js::U'}};\n    ${f.ret === 'void' ? `${c}, it_ = true;` : `${name}::take(${c}, it_);`}\n  });\n}`; }).join('\n')}
${classes.filter((c) => c.make).map((c) => `Answer<${c.name}> ${c.name}::make(${listed(c.make.params)}) {\n  return ${name}::asked<${c.name}>([&](${c.name}& it_) {\n    const V a[] = {${c.make.params.map((p) => `${name}::give(${p.name})`).join(', ') || 'js::U'}};\n    it_.own = js::keep(gen::${wrapped(c.node)}(nullptr, js::U, a, ${c.make.params.length}));\n  });\n}`).join('\n')}
${structs.map((s) => `std::string json(const ${s.name}& o) { auto t = asked<std::string>([&](std::string& s) { s = js::utf8(js::jsonText(give(o))); }); return t ? *t : std::string(); }\nbool read(const std::string& text, ${s.name}& o) { return (bool)asked<bool>([&](bool&) { ${s.name} x; take(js::jsonParse(text), x); o = std::move(x); }); }`).join('\n')}
void start() { asked<bool>([](bool& o) { o = true; }); }
void leave() { js::leave(); }
}  // namespace ${name}
`;
  return { header, source, structs: structs.length, functions: fns.length, classes: classes.length };
}
