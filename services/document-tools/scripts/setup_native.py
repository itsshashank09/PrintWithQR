"""Install checksum-verified portable upstream Windows tools inside this workspace."""
import hashlib
import json
import os
import stat
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'bin'
TARGET.mkdir(exist_ok=True)

def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'PrintWithQR-local-tool-setup'})
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read(100 * 1024 * 1024)
        if response.read(1):
            raise RuntimeError('Download exceeds the setup limit')
        return data

paths = {}
records = []
for repo, name, choose in [
    ('pdfcpu/pdfcpu', 'pdfcpu', lambda name: 'Windows_x86_64.zip' in name),
    ('qpdf/qpdf', 'qpdf', lambda name: name.endswith('.zip') and ('msvc64' in name or 'mingw64' in name)),
    ('vslavik/diff-pdf', 'diff-pdf', lambda name: name.startswith('diff-pdf-win-') and name.endswith('.zip')),
]:
    release = json.loads(fetch(f'https://api.github.com/repos/{repo}/releases/latest'))
    asset = next((asset for asset in release['assets'] if choose(asset['name'])), None)
    if not asset:
        print(json.dumps({'tool': name, 'installed': False, 'availableAssets': [asset['name'] for asset in release['assets']]}))
        continue
    expected = asset.get('digest', '')
    if not expected.startswith('sha256:'):
        raise RuntimeError('Upstream did not provide an asset checksum')
    archive = TARGET / asset['name']
    data = fetch(asset['browser_download_url'])
    digest = hashlib.sha256(data).hexdigest()
    if 'sha256:' + digest != expected:
        raise RuntimeError('Native tool checksum mismatch')
    archive.write_bytes(data)
    destination = (TARGET / name).resolve()
    if destination.parent != TARGET.resolve():
        raise RuntimeError('Unexpected install target')
    destination.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as contents:
        if sum(file.file_size for file in contents.infolist()) > 350 * 1024 * 1024:
            raise RuntimeError('Archive expands beyond the setup limit')
        for file in contents.infolist():
            target = (destination / file.filename).resolve()
            if not target.is_relative_to(destination) or stat.S_ISLNK(file.external_attr >> 16):
                raise RuntimeError('Unsafe archive member')
        contents.extractall(destination)
    executable = next(destination.rglob(name + '.exe'), None)
    if executable:
        paths[name] = str(executable.relative_to(ROOT))
    records.append({'repository': repo, 'version': release['tag_name'], 'asset': asset['name'], 'sha256': digest})
    print(json.dumps({'tool': name, 'version': release['tag_name'], 'installed': executable is not None}))
(TARGET / 'paths.json').write_text(json.dumps(paths, indent=2))
(TARGET / 'provenance.json').write_text(json.dumps(records, indent=2))
