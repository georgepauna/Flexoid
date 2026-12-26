#!/usr/bin/env python3
"""Builds the handwritten C++ (native/src) and holds it against what Node makes, file by file.

  python native/port.py cc core/tube.cpp ...          compiles these alone and says what is wrong
  python native/port.py ground                        compiles everything but the leaves
  python native/port.py check AREA [--match REGEX] [--leaves parts/tops,parts/util2] [--as NAME] [--jobs N]
                                                      builds what is needed, makes the lines of the area whose name matches, compares
  python native/port.py dump AREA --match REGEX [...] the same, and where a line differs the first number that does
Leaves are the files that only bring things (a file of parts, props, clips or a species): each has one function,
`void bring_<folder>_<name>()`, listed in native/src/leaves.txt in the order TypeScript imports them. Without --leaves all are taken;
with it the others bring nothing, but the functions of those it includes are there.
Compiled files are kept in native/build-port and made again when they or a header they read has changed."""
import argparse, glob, hashlib, os, re, shutil, struct, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.path.join(ROOT, 'native', 'src'); OUT = os.path.join(ROOT, 'native', 'build-port')
# the compiler: CXX, else the path in native/build-port/cxx.txt, else the g++ that is found
_own = os.path.join(OUT, 'cxx.txt')
CXX = os.environ.get('CXX') or (open(_own, encoding='utf-8').read().strip() if os.path.exists(_own) else None) or shutil.which('g++') or sys.exit('no g++: name one in CXX or in native/build-port/cxx.txt')
FLAGS = ['-std=c++20', '-O1', '-ffp-contract=off', '-Wall', '-Wno-unused-function', '-Wno-missing-field-initializers', '-Wno-parentheses', '-Wa,-mbig-obj', '-I' + SRC]
os.environ['PATH'] = os.path.dirname(CXX) + os.pathsep + os.environ['PATH']
NOWIN = 0x08000000 | 0x00000080 if os.name == 'nt' else 0  # no window, high priority: windowless programs are kept on the slow cores otherwise

def run(cmd, **k): return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=NOWIN, **k)
def leaves(): return [l.split('#')[0].strip() for l in open(os.path.join(SRC, 'leaves.txt'), encoding='utf-8') if l.split('#')[0].strip()]
def obj(rel): return os.path.join(OUT, 'obj', rel[:-4] + '.o')
class Lock:
    def __init__(s, name): s.p = os.path.join(OUT, name + '.lock')
    def __enter__(s):
        os.makedirs(OUT, exist_ok=True)
        while True:
            try: os.close(os.open(s.p, os.O_CREAT | os.O_EXCL)); return
            except (FileExistsError, PermissionError):
                try:
                    if time.time() - os.path.getmtime(s.p) > 240: os.remove(s.p)
                except OSError: pass
                time.sleep(0.2)
    def __exit__(s, *a):
        try: os.remove(s.p)
        except OSError: pass
def stale(o, src):
    if not os.path.exists(o): return True
    t = os.path.getmtime(o)
    if os.path.getmtime(src) > t: return True
    try: deps = re.sub(r'\\\n', ' ', open(o[:-2] + '.d', encoding='utf-8', errors='replace').read()).split(': ', 1)[1].split()
    except (OSError, IndexError): return True
    return any(not os.path.exists(d) or os.path.getmtime(d) > t for d in (x.replace('\\ ', ' ') for x in deps) if 'build-port' not in d)
def pch():
    g = os.path.join(OUT, 'pch', 'base.h.gch'); os.makedirs(os.path.dirname(g), exist_ok=True)
    heads = [os.path.join(SRC, 'base.h'), os.path.join(ROOT, 'native', 'js', 'jsmath.h')]
    if not os.path.exists(g) or any(os.path.getmtime(h) > os.path.getmtime(g) for h in heads):
        open(os.path.join(OUT, 'pch', 'base.h'), 'w').write('#include "%s"\n' % heads[0].replace('\\', '/'))
        r = run([CXX, *FLAGS, '-x', 'c++-header', os.path.join(OUT, 'pch', 'base.h'), '-o', g + '.tmp'])
        if r.returncode: sys.exit(r.stderr[:6000])
        os.replace(g + '.tmp', g)
def compile(rel):
    src = os.path.normpath(os.path.join(SRC, rel)); o = obj(rel.replace('../', '')); os.makedirs(os.path.dirname(o), exist_ok=True)
    if not stale(o, src): return rel, None
    tmp = '%s.%d.tmp' % (o, os.getpid())
    r = run([CXX, *FLAGS, '-include', os.path.join(OUT, 'pch', 'base.h'), '-MMD', '-MF', o[:-2] + '.d', '-MT', 'x', '-c', src, '-o', tmp])
    if r.returncode:
        if os.path.exists(tmp): os.remove(tmp)
        return rel, r.stderr
    os.replace(tmp, o)
    return rel, r.stderr if 'warning' in r.stderr else ''
def many(rels, jobs, quiet=False):
    bad = []
    with ThreadPoolExecutor(jobs) as ex:
        for rel, err in ex.map(compile, rels):
            if err is None: continue
            broke = not os.path.exists(obj(rel.replace('../', ''))) or 'error' in err
            if broke: bad.append(rel)
            if err and not quiet: print('--- ' + rel + '\n' + '\n'.join(err.split('\n')[:60]))
            elif not quiet: print('built ' + rel)
    return bad
def sources():
    L = {l + '.cpp' for l in leaves()}
    all_ = [os.path.relpath(p, SRC).replace('\\', '/') for p in glob.glob(os.path.join(SRC, '**', '*.cpp'), recursive=True)]
    return [p for p in all_ if p not in L] + ['../js/jsmath.cpp']
def stoodOn(some):
    """The leaves whose functions these leaves call, found by what they include, and what those include in turn."""
    L = set(leaves()); seen = set(some); todo = list(some)
    while todo:
        l = todo.pop(); here = os.path.dirname(l)
        for end in ('.cpp', '.h'):
            f = os.path.join(SRC, l + end)
            if not os.path.exists(f): continue
            for inc in re.findall(r'^#include "([^"]+)\.h"', open(f, encoding='utf-8').read(), re.M):
                for x in (os.path.normpath(os.path.join(here, inc)).replace('\\', '/'), inc):
                    if x in L and x not in seen: seen.add(x); todo.append(x)
    return [l for l in leaves() if l in seen and l not in some and os.path.exists(os.path.join(SRC, l + '.cpp'))]
def compare(what, a, ha, b, hb):
    """The pieces of one hash on both sides, and in the first few that are not the same the first number that is not."""
    A = sorted(glob.glob(os.path.join(a, ha + '.*')), key=lambda f: int(f.split('.')[-3])); B = sorted(glob.glob(os.path.join(b, hb + '.*')), key=lambda f: int(f.split('.')[-3]))
    if len(A) != len(B): print('  %s: Node hashes %d pieces, C++ %d' % (what, len(A), len(B)))
    shown = 0; name = ''
    for i, (f, g) in enumerate(zip(A, B)):
        x, y = open(f, 'rb').read(), open(g, 'rb').read(); kind, kind2 = f.split('.')[-2], g.split('.')[-2]
        if kind == 's' and len(x) < 60: name = x.decode('utf-8', 'replace')
        if x == y or shown > 3: continue
        shown += 1
        if kind != kind2: print('  %s, piece %d (%s): Node has %s, C++ %s' % (what, i, name, kind, kind2)); continue
        if kind == 's':
            k = next((n for n in range(min(len(x), len(y))) if x[n] != y[n]), min(len(x), len(y)))
            print('  %s, piece %d, words from letter %d\n    Node …%s\n    C++  …%s' % (what, i, k, x[max(0, k - 60):k + 80].decode('utf-8', 'replace'), y[max(0, k - 60):k + 80].decode('utf-8', 'replace'))); continue
        n = {'f': 4, 'd': 8, 'B': 1, 'H': 2, 'I': 4, 'i': 4}[kind]; p = struct.unpack('<%d%s' % (len(x) // n, kind), x); q = struct.unpack('<%d%s' % (len(y) // n, kind), y)
        differ = [m for m in range(min(len(p), len(q))) if x[m * n:m * n + n] != y[m * n:m * n + n]]; at = differ[0] if differ else min(len(p), len(q))
        most = max((abs(p[m] - q[m]) for m in differ), default=0)
        show = lambda v: ' '.join('%.9g' % e for e in v[at:at + 6])
        print('  %s, piece %d (%s): Node %d numbers, C++ %d; %d differ, by %.3g at most, the first at %d\n    Node %s\n    C++  %s' % (what, i, name, len(p), len(q), len(differ), most, at, show(p), show(q)))
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('what', choices=['cc', 'ground', 'check', 'dump']); a.add_argument('of', nargs='*')
    a.add_argument('--match', default=''); a.add_argument('--leaves'); a.add_argument('--as', dest='name', default='all'); a.add_argument('--jobs', type=int, default=4)
    o = a.parse_args(); t0 = time.time()
    with Lock('pch'): pch()
    if o.what == 'cc': sys.exit(1 if many([f.replace('\\', '/').replace('native/src/', '') for f in o.of], o.jobs) else 0)
    with Lock('ground'): bad = many(sources(), max(o.jobs, 6), quiet=o.what != 'ground')
    if bad: print('(does not compile, the last good one is taken: %s)' % ', '.join(bad))
    if o.what == 'ground': print('%.1f s' % (time.time() - t0)); sys.exit(1 if bad else 0)
    area = o.of[0]; some = [l for l in leaves() if (o.leaves is None and os.path.exists(os.path.join(SRC, l + '.cpp'))) or (o.leaves is not None and l in o.leaves.split(','))]
    if o.leaves:
        unknown = [l for l in o.leaves.split(',') if l and l not in leaves()]
        if unknown: sys.exit('not in leaves.txt: ' + ', '.join(unknown))
    # a leaf that was asked for by name has to compile; of all the others the last good one is taken, or none
    broken = many([l + '.cpp' for l in some], o.jobs, quiet=o.leaves is None)
    if broken and o.leaves is not None: sys.exit(1)
    out = [l for l in some if not os.path.exists(obj(l + '.cpp'))]; some = [l for l in some if l not in out]
    if broken: print('(does not compile: %s%s)' % (', '.join(broken), '; left out: ' + ', '.join(out) if out else ''))
    if area == 'deep' and o.leaves is not None:  # what the garments are tried on with (native/test/deep.ts), and the things some of them keep
        worn = [l for l in ('parts/hair', 'parts/beards', 'parts/hats', 'parts/tops', 'parts/bottoms', 'parts/boots', 'parts/capes', 'parts/neck', 'parts/back', 'parts/gear', 'parts/about', 'props/house') if l not in some and os.path.exists(os.path.join(SRC, l + '.cpp'))]
        if any(l.startswith('parts/') for l in some): many([l + '.cpp' for l in worn], o.jobs, quiet=True); some = [l for l in leaves() if l in some or l in worn and os.path.exists(obj(l + '.cpp'))]
    under = stoodOn(some); many([l + '.cpp' for l in under], o.jobs, quiet=True); under = [l for l in under if os.path.exists(obj(l + '.cpp'))]
    d = os.path.join(OUT, 'as', o.name); os.makedirs(d, exist_ok=True)
    reg = os.path.join(d, 'leaves.cpp'); names = ['bring_' + re.sub(r'\W', '_', l) for l in some]
    text = '#include "base.h"\nnamespace fx {\n%s\nvoid bringAll() { %s }\n}\n' % ('\n'.join('void %s();' % n for n in names), ' '.join(n + '();' for n in names))
    open(reg, 'w').write(text)
    exe = os.path.join(d, 'prints.exe'); rsp = os.path.join(d, 'link.rsp'); lib = os.path.join(d, 'ground.a')
    objs = [obj(s.replace('../', '')) for s in sources() if os.path.exists(obj(s.replace('../', '')))] + [obj(l + '.cpp') for l in under]
    main_ = [x for x in objs if x.replace('\\', '/').endswith('/test/prints.o')]
    if os.path.exists(lib): os.remove(lib)
    open(rsp, 'w').write(' '.join('"%s"' % x.replace('\\', '/') for x in objs if x not in main_))
    r = run([os.path.join(os.path.dirname(CXX), 'ar.exe'), 'rcs', lib, '@' + rsp])
    if r.returncode: sys.exit(r.stderr)
    link = lambda *more: run([CXX, *FLAGS, reg, *more, *main_, *[obj(l + '.cpp') for l in some], lib, '-Wl,--stack,33554432', '-Wl,--no-demangle', '-static', '-o', exe])
    r = link()
    # What nobody has written yet is given a stand-in, which stops the line that needs it and says its name: so what is finished can be compared.
    lacks = sorted(set(re.findall(r"undefined reference to [`'](\S+)'", r.stderr)))
    if r.returncode and lacks:
        asm = os.path.join(d, 'lacks.s')
        open(asm, 'w').write(''.join('.section .rdata\nw%d: .asciz "%s"\n.text\n.globl %s\n%s: leaq w%d(%%rip), %%rcx\njmp flex_not_written\n' % (i, n, n, n, i) for i, n in enumerate(lacks)))
        open(reg, 'a').write('#include <cxxabi.h>\nextern "C" [[noreturn]] void flex_not_written(const char* n) { int s; char* p = abi::__cxa_demangle(n, nullptr, nullptr, &s); throw fx::Refused(std::string("not written yet: ") + (p ? p : n)); }\n')
        r = link(asm)
        names = run([os.path.join(os.path.dirname(CXX), 'c++filt.exe')], input='\n'.join(lacks)).stdout.split('\n')
        if not r.returncode: print('%d functions are not written yet: %s%s' % (len(lacks), '; '.join(n.split('(')[0] for n in names[:6]), ' ...' if len(lacks) > 6 else ''))
    if r.returncode: sys.exit('\n'.join([l for l in r.stderr.split('\n') if 'undefined' in l or 'multiple' in l or 'error' in l][:40]) or r.stderr[:4000])
    print('built in %.1f s' % (time.time() - t0)); t0 = time.time()
    env = dict(os.environ)
    kept, maker = (os.path.join(OUT, 'node', area + '.txt'), area + '.mjs') if area in ('deep', 'world', 'motion', 'hands', 'words', 'definitions', 'three', 'export', 'played', 'facets') else (os.path.join(ROOT, 'native', 'build', 'node', area + '.txt'), 'fingerprints.mjs')  # (native/test/<area>.ts makes its own)
    if o.what == 'dump':
        shutil.rmtree(os.path.join(d, 'cpp'), True), shutil.rmtree(os.path.join(d, 'node'), True)
        env['FLEX_DUMP'] = os.path.join(d, 'cpp'); os.makedirs(env['FLEX_DUMP'])
    shares = [subprocess.Popen([exe, area, str(i), str(o.jobs), o.match], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace', env=env, creationflags=NOWIN) for i in range(o.jobs)]
    lines = []
    # (all of them read at once: one whose pipe is full stands still)
    with ThreadPoolExecutor(len(shares)) as pool: said = list(pool.map(lambda s: s.communicate(), shares))
    for s, (out, err) in zip(shares, said):
        if s.returncode: print('ended with %s: %s' % (hex(s.returncode & 0xffffffff), err[-800:]))
        lines += [l.split('\t', 1)[1] for l in out.split('\n') if '\t' in l]
    nameOf = lambda l: re.split(r' \S+:[0-9a-f]{12}', l)[0]
    ref = {nameOf(l): l for l in open(kept, encoding='utf-8').read().split('\n') if l and l[0] != '#'}
    rx = re.compile(o.match); want = {n: l for n, l in ref.items() if rx.search(n)}; off = 0
    # (without every leaf the lists of what there is are shorter: only what was made is held against its line)
    for l in lines:
        n = nameOf(l); was = want.pop(n, None)
        if was == l: continue
        off += 1
        had = dict(w.rsplit(':', 1) for w in was[len(n) + 1:].split(' ')) if was else {}
        now = dict(w.rsplit(':', 1) for w in l[len(n) + 1:].split(' ') if ':' in w)
        print('%s: %s' % (n, 'not in the file' if not was else ', '.join([k for k in now if had.get(k) != now[k]] + ['%s (not made)' % k for k in had if k not in now]) or l[:200]))
    print('%s: %d lines, %d not as Node makes them%s; %.1f s' % (area, len(lines), off, ', %d not made (%s ...)' % (len(want), ', '.join(list(want)[:3])) if want else '', time.time() - t0))
    if o.what == 'dump' and off:
        env['FLEX_DUMP'] = os.path.join(d, 'node'); os.makedirs(env['FLEX_DUMP'])
        jobOf = {nameOf(l.split('\t', 1)[1]): l.split('\t')[0] for l in open(os.path.join(OUT, 'node', area + '.jobs'), encoding='utf-8').read().split('\n') if '\t' in l}
        wrong = [l for l in lines if nameOf(l) in ref and ref[nameOf(l)] != l][:6]
        r = run(['node', os.path.join(OUT, 'node', maker), area, '--share', '0/1', '--only', ','.join(sorted({jobOf[nameOf(l)] for l in wrong}))], env=env, cwd=ROOT)
        if r.returncode: print(r.stderr[-1500:])
        parts = lambda l: dict(w.rsplit(':', 1) for w in l[len(nameOf(l)) + 1:].split(' ') if ':' in w)
        for l in wrong:
            was, now = parts(ref[nameOf(l)]), parts(l)
            for k in was:
                if k in now and was[k] != now[k]: compare(nameOf(l) + ' ' + k, os.path.join(d, 'node'), was[k], os.path.join(d, 'cpp'), now[k])
    sys.exit(1 if off or not lines else 0)
main()
