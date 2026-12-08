"""One Docker container per job, with only that job directory mounted."""
import asyncio
import json
import os
import re
import shutil
import subprocess
from .registry import binary

def docker_cli():
    found = binary('docker')
    if not found:
        raise RuntimeError('Docker Desktop is not installed or its command is unavailable.')
    return found

def names(job_id):
    if not re.fullmatch('[0-9a-f]{32}', job_id):
        raise ValueError('Invalid sandbox identifier')
    return f'pwqr-tools-{job_id}', f'pwqr-office-{job_id}', f'pwqr-network-{job_id}'

async def docker(*arguments, checked=True):
    process = await asyncio.create_subprocess_exec(docker_cli(), *arguments,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
        **({'creationflags': 0x08000000} if os.name == 'nt' else {}))
    try:
        stdout, _ = await asyncio.wait_for(process.communicate(), timeout=60)
    except BaseException:
        if process.returncode is None:
            process.kill(); await process.wait()
        raise
    if checked and process.returncode:
        raise RuntimeError('Docker could not prepare the local processing sandbox.')
    return stdout

async def cleanup(job_id):
    worker, office, network = names(job_id)
    for container in (worker, office):
        with __import__('contextlib').suppress(Exception):
            await docker('rm', '--force', container, checked=False)
    with __import__('contextlib').suppress(Exception):
        await docker('network', 'rm', network, checked=False)

async def start(job, image):
    worker, office, network = names(job.id)
    word = job.tool == 'word-pdf'
    if word:
        await docker('network', 'create', '--internal', network)
        await docker('run', '--detach', '--rm', '--pull=never', '--name', office, '--network', network,
            '--network-alias', 'gotenberg', '--memory=2g', '--cpus=2', '--pids-limit=256',
            '--cap-drop=ALL', '--security-opt=no-new-privileges', '--read-only',
            '--tmpfs', '/tmp:rw,nosuid,size=1g', '--env', 'HOME=/tmp',
            os.getenv('PWQR_GOTENBERG_IMAGE', 'gotenberg/gotenberg:8'))
    arguments = ['run', '--rm', '--pull=never', '--interactive', '--name', worker,
        '--network', network if word else 'none', '--memory=2g', '--cpus=2', '--pids-limit=256',
        '--cap-drop=ALL', '--security-opt=no-new-privileges', '--read-only',
        '--tmpfs', '/tmp:rw,nosuid,size=512m', '--mount', f'type=bind,source={job.directory},target=/job',
        '--user', f'{os.getuid()}:{os.getgid()}' if hasattr(os, 'getuid') else '10001:10001']
    if word:
        arguments += ['--env', 'PWQR_GOTENBERG_URL=http://gotenberg:3000']
    arguments += [image, '/job']
    return await asyncio.create_subprocess_exec(docker_cli(), *arguments,
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
        **({'creationflags': 0x08000000} if os.name == 'nt' else {}))

def capabilities(image):
    result = subprocess.run([docker_cli(), 'run', '--rm', '--pull=never', '--network=none', '--read-only',
        '--env', 'PWQR_GOTENBERG_URL=http://gotenberg:3000', '--entrypoint', 'python', image, '-c',
        'import json; from document_tools.registry import capabilities; print(json.dumps(capabilities()))'],
        capture_output=True, timeout=45, creationflags=0x08000000 if os.name == 'nt' else 0)
    if result.returncode:
        raise RuntimeError('Build the local document-engine image first.')
    return json.loads(result.stdout)
