"""Safety check. Stops a publish if anything private or unsafe is in the public files."""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
git = lambda *a: subprocess.run(['git', '-C', str(ROOT), *a], capture_output=True, text=True, check=True).stdout
problems = []

ALLOWED = {'.gitignore', 'README.md', 'LICENSE', 'PRIVACY.md', 'SECURITY.md', 'publish.sh', 'docs/index.html', 'docs/.nojekyll',
           'src/app.js', 'src/engine.js', 'src/body.html', 'src/style.css', 'src/sample-sales.csv',
           'tools/build.py', 'tools/check.py', 'tools/make_sample.py'}
files = set(git('ls-files', '--cached', '--others', '--exclude-standard').split('\n')) - {''}
problems += [f'unexpected file: {f}' for f in sorted(files - ALLOWED)] + [f'missing file: {f}' for f in sorted(ALLOWED - files)]

PATTERNS = {
    'email address': r'[\w.+-]+@[\w-]+\.[a-z]{2,}',
    'GitHub token': r'gh[pousr]_\w{20,}|github_pat_\w{20,}',
    'API key or private key': r'\bsk-[\w-]{16,}|\bAKIA[0-9A-Z]{16}|\bAIza[\w-]{30,}|BEGIN [A-Z ]*PRIVATE KEY',
    'home folder path': r'/Users/[a-z]|/home/[a-z]|C:\\Users',
    'real sale link': r'/lot/\d+',
}
UNSAFE = {
    'code run from text': r'\beval\(|new Function\(|document\.write\(|\bimport\(',
    'network call': r'\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource',
    'inline style or handler': r'<[^>]+\s(?:style|on[a-z]+)=',
    'outside file': r'<(?:script|img|iframe)[^>]+src=|<link\b',
}
for f in sorted(files & ALLOWED):
    text = (ROOT / f).read_text(encoding='utf-8')
    rules = dict(PATTERNS, **(UNSAFE if f.startswith(('src/', 'docs/')) else {}))
    if f != 'tools/check.py':
        problems += [f'{f}: {name}' for name, rx in rules.items() if re.search(rx, text, re.I if name != 'API key or private key' else 0)]

sample = subprocess.run([sys.executable, str(ROOT / 'tools/make_sample.py')], capture_output=True, text=True, check=True).stdout
if sample != (ROOT / 'src/sample-sales.csv').read_text(encoding='utf-8'):
    problems.append('src/sample-sales.csv is not the invented sample')

page = (ROOT / 'docs/index.html').read_text(encoding='utf-8')
subprocess.run([sys.executable, str(ROOT / 'tools/build.py')], capture_output=True, check=True)
if page != (ROOT / 'docs/index.html').read_text(encoding='utf-8'):
    problems.append('docs/index.html was out of date or edited by hand; it has been rebuilt, so check it and run this again')
if "default-src 'none'" not in page or 'unsafe-' in page:
    problems.append('docs/index.html: the security policy is missing or weakened')

for who in set(git('log', '--all', '--format=%ae%n%ce').split()) if git('rev-list', '--all', '-n1') else []:
    if not who.endswith('@users.noreply.github.com') and who != 'noreply@github.com':
        problems.append('a commit contains a real email address')

print('\n'.join(['STOP. Fix these before publishing:'] + ['  - ' + p for p in problems]) if problems else 'Safety check passed.')
sys.exit(bool(problems))
