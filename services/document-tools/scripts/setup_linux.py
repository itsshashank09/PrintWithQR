"""Pinned official pdfcpu release. Do not execute bytes without an upstream digest."""
import hashlib
import io
import json
import platform
import tarfile
import urllib.request
from pathlib import Path

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent':'PrintWithQR-local-build'}), timeout=120) as response:
        return response.read()

release = json.loads(get('https://api.github.com/repos/pdfcpu/pdfcpu/releases/tags/v0.16.4'))
architecture = 'arm64' if platform.machine() in {'aarch64', 'arm64'} else 'x86_64'
asset = next(asset for asset in release['assets'] if asset['name'] == f'pdfcpu_0.16.4_Linux_{architecture}.tar.xz')
data = get(asset['browser_download_url'])
if 'sha256:' + hashlib.sha256(data).hexdigest() != asset.get('digest'):
    raise RuntimeError('pdfcpu release checksum mismatch')
with tarfile.open(fileobj=io.BytesIO(data), mode='r:xz') as archive:
    executable = next(member for member in archive.getmembers() if member.isfile() and Path(member.name).name == 'pdfcpu')
    target = Path('/usr/local/bin/pdfcpu')
    target.write_bytes(archive.extractfile(executable).read())
    target.chmod(0o755)
