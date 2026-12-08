import asyncio
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import signal
import sys
import time
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from .registry import ROOT, REPOSITORIES, capabilities
from .validation import InputError, validate_signature, MAX_FILES, MAX_BYTES, MAX_OUTPUT_BYTES

ORIGINS = {'http://127.0.0.1:4173', 'http://localhost:4173'}
EXTENSIONS = {
    'word-pdf': {'.doc','.docx'}, 'excel-pdf': {'.xls','.xlsx'}, 'powerpoint-pdf': {'.ppt','.pptx'},
    'image-pdf': {'.png','.jpg','.jpeg','.webp'}, 'text-pdf': {'.txt'}, 'html-pdf': {'.html','.htm'},
    'sign': {'.pdf','.p12','.pfx'}, 'ocr': {'.pdf','.png','.jpg','.jpeg'},
}

@dataclass
class Job:
    id: str
    token_hash: str
    tool: str
    files: list
    options: dict
    directory: Path
    expires: float
    status: str = 'uploading'
    uploaded: set = field(default_factory=set)
    uploading: set = field(default_factory=set)
    outputs: list = field(default_factory=list)
    error: str = ''
    process: object = None
    task: object = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

def create_app(runtime=None, *, local=None, retention=3600):
    root = Path(runtime or ROOT / '.runtime').resolve()
    root.mkdir(parents=True, exist_ok=True)
    local = os.getenv('PWQR_TOOLS_MODE', 'local') == 'local' if local is None else local
    server_key = os.getenv('PWQR_TOOLS_SERVER_KEY', '')
    sandbox_image = os.getenv('PWQR_SANDBOX_IMAGE', '')
    if not local and len(server_key) < 32:
        raise RuntimeError('A server-only key is required outside local mode.')
    if not local and (not sandbox_image or os.getenv('PWQR_TOOLS_LICENSE_REVIEWED') != '1'):
        raise RuntimeError('Hosted mode requires sandboxing and completion of the licensing review.')
    session = secrets.token_urlsafe(40)
    jobs = {}
    semaphore = asyncio.Semaphore(1)
    capability_cache = None

    async def engine_capabilities():
        nonlocal capability_cache
        if not sandbox_image:
            return capabilities()
        if capability_cache is None:
            from .sandbox import capabilities as sandbox_capabilities
            capability_cache = await asyncio.to_thread(sandbox_capabilities, sandbox_image)
        return capability_cache

    def delete_directory(directory):
        target = directory.resolve()
        if target.parent != root or not re.fullmatch('[0-9a-f]{32}', target.name):
            raise RuntimeError('Unexpected job cleanup target')
        shutil.rmtree(target, ignore_errors=True)

    async def stop(job):
        if sandbox_image:
            from .sandbox import cleanup
            await cleanup(job.id)
        process = job.process
        if process and process.returncode is None:
            if os.name == 'nt':
                killer = await asyncio.create_subprocess_exec('taskkill', '/PID', str(process.pid), '/T', '/F', stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
                await killer.wait()
            else:
                with contextlib.suppress(ProcessLookupError):
                    os.killpg(process.pid, signal.SIGKILL)
            await process.wait()

    async def expire():
        for job in list(jobs.values()):
            if time.time() >= job.expires:
                await stop(job)
                if job.task:
                    job.task.cancel()
                job.options.clear(); delete_directory(job.directory); jobs.pop(job.id, None)

    async def sweeper():
        while True:
            await asyncio.sleep(15)
            await expire()

    @asynccontextmanager
    async def lifespan(app):
        # Orphaned local sessions cannot be resumed after a service restart.
        for directory in root.iterdir():
            if directory.is_dir() and re.fullmatch('[0-9a-f]{32}', directory.name):
                delete_directory(directory)
        task = asyncio.create_task(sweeper())
        yield
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        for job in list(jobs.values()):
            await stop(job)
            if job.task:
                job.task.cancel()
            delete_directory(job.directory)

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.jobs = jobs
    app.state.expire_jobs = expire

    @app.middleware('http')
    async def boundaries(request, call_next):
        if local:
            host = urlparse('http://' + request.headers.get('host', '')).hostname
            if request.client.host not in {'127.0.0.1', '::1', 'testclient'} or host not in {'127.0.0.1', 'localhost', '::1'}:
                return JSONResponse({'detail': 'Local processing only.'}, status_code=403)
        origin = request.headers.get('origin')
        if origin and origin not in ORIGINS:
            return JSONResponse({'detail': 'Origin not allowed.'}, status_code=403)
        try:
            if int(request.headers.get('content-length', 0)) > MAX_BYTES:
                return JSONResponse({'detail': 'Maximum request size is 50 MB.'}, status_code=413)
        except ValueError:
            return JSONResponse({'detail': 'Invalid request size.'}, status_code=400)
        result = await call_next(request)
        result.headers.update({'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer'})
        return result

    def authenticate(request):
        if local:
            valid = hmac.compare_digest(request.cookies.get('pwqr_tools_session', ''), session)
        else:
            valid = hmac.compare_digest(request.headers.get('authorization', ''), 'Bearer ' + server_key)
        if not valid:
            raise HTTPException(401, 'A processing session is required.')

    async def authorized_job(request, job_id):
        authenticate(request)
        job = jobs.get(job_id)
        if not job or time.time() >= job.expires:
            await expire()
            raise HTTPException(404, 'This job expired or is not available.')
        actual = hashlib.sha256(request.headers.get('x-job-token', '').encode()).hexdigest()
        if not hmac.compare_digest(job.token_hash, actual):
            raise HTTPException(404, 'This job is not available.')
        return job

    def receipt(job):
        return {'id': job.id, 'status': job.status, 'uploaded': len(job.uploaded), 'totalFiles': len(job.files), 'expiresAt': job.expires,
            'error': job.error, 'outputs': [{'index': index, 'name': name, 'bytes': (job.directory / name).stat().st_size} for index, name in enumerate(job.outputs)]}

    @app.get('/health')
    async def health():
        return {'status': 'ok', 'mode': 'local' if local else 'server'}

    @app.post('/session')
    async def establish(request: Request, response: Response):
        if not local:
            raise HTTPException(404)
        if request.headers.get('origin') not in ORIGINS:
            raise HTTPException(403, 'Open the local tools page to start a session.')
        response.set_cookie('pwqr_tools_session', session, httponly=True, samesite='strict', max_age=3600, secure=False)
        return {'mode': 'local', 'expiresIn': 3600}

    @app.get('/capabilities')
    async def available(request: Request):
        authenticate(request)
        try:
            return {'tools': await engine_capabilities(), 'maxFiles': MAX_FILES, 'maxBytes': MAX_BYTES}
        except RuntimeError as error:
            raise HTTPException(503, str(error)) from error

    @app.post('/jobs', status_code=201)
    async def create(request: Request):
        authenticate(request); await expire()
        if len(jobs) >= 16:
            raise HTTPException(429, 'Too many jobs. Remove an earlier job or wait for it to expire.')
        chunks = []; received = 0
        async for chunk in request.stream():
            received += len(chunk)
            if received > 16384:
                raise HTTPException(413, 'Job metadata is too large.')
            chunks.append(chunk)
        body = b''.join(chunks)
        try:
            data = json.loads(body)
            tool = data['tool']; files = data['files']; options = data.get('options', {})
            if tool not in REPOSITORIES or not isinstance(files, list) or not 1 <= len(files) <= MAX_FILES or not isinstance(options, dict):
                raise ValueError()
            engines = await engine_capabilities()
            if not engines[tool]['available']:
                raise HTTPException(503, engines[tool]['reason'])
            if tool == 'compress' and options.get('compression') == 'strong' and not engines[tool].get('features', {}).get('strongCompression'):
                raise HTTPException(503, 'Stronger compression requires the Ghostscript runtime.')
            allowed = EXTENSIONS.get(tool, {'.pdf'})
            total = 0
            for file in files:
                if not isinstance(file['name'], str) or not 1 <= len(file['name']) <= 240 or any(char in file['name'] for char in '/\\\x00\r\n'):
                    raise ValueError()
                if type(file['size']) is not int or file['size'] <= 0 or Path(file['name']).suffix.lower() not in allowed:
                    raise ValueError()
                total += file['size']
            if total > MAX_BYTES:
                raise HTTPException(413, 'Files must total 50 MB or less.')
            if tool in {'merge', 'compare', 'sign'} and len(files) < 2:
                raise HTTPException(400, 'This tool needs at least two input files.')
            if tool in {'compare', 'sign'} and len(files) != 2:
                raise HTTPException(400, 'Choose exactly two input files.')
            if tool not in {'merge', 'compare', 'sign', 'image-pdf'} and len(files) != 1:
                raise HTTPException(400, 'Choose one file for this tool.')
            if tool == 'sign' and (Path(files[0]['name']).suffix.lower() != '.pdf' or Path(files[1]['name']).suffix.lower() not in {'.p12','.pfx'}):
                raise HTTPException(400, 'Choose the PDF first and then a signing certificate.')
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
            raise HTTPException(400, 'Invalid tool, file metadata or options.') from error
        job_id = uuid.uuid4().hex; token = secrets.token_urlsafe(40)
        directory = root / job_id; directory.mkdir(mode=0o700)
        job = Job(job_id, hashlib.sha256(token.encode()).hexdigest(), tool, files, options, directory, time.time() + retention)
        jobs[job_id] = job
        return {**receipt(job), 'accessToken': token}

    @app.put('/jobs/{job_id}/files/{index}')
    async def upload(job_id: str, index: int, request: Request):
        job = await authorized_job(request, job_id)
        if not 0 <= index < len(job.files):
            raise HTTPException(404)
        async with job.lock:
            if job.status != 'uploading' or index in job.uploading:
                raise HTTPException(409, 'This upload is not available.')
            if index in job.uploaded:
                return receipt(job)
            job.uploading.add(index)
        suffix = Path(job.files[index]['name']).suffix.lower()
        target = job.directory / f'input-{index}{suffix}'; temporary = target.with_suffix('.partial')
        size = 0
        try:
            with temporary.open('wb') as file:
                async for chunk in request.stream():
                    if time.time() >= job.expires or job.status == 'cancelled':
                        raise HTTPException(404, 'This job expired.')
                    size += len(chunk)
                    if size > job.files[index]['size'] or size > MAX_BYTES:
                        raise HTTPException(413, 'File data exceeds its permitted size.')
                    file.write(chunk)
            if size != job.files[index]['size']:
                raise HTTPException(400, 'The upload was incomplete. Retry this file.')
            temporary.replace(target)
            if suffix not in {'.p12','.pfx'}:
                validate_signature(target, job.files[index]['name'])
            job.uploaded.add(index)
        except InputError as error:
            target.unlink(missing_ok=True)
            raise HTTPException(400, str(error)) from error
        finally:
            temporary.unlink(missing_ok=True); job.uploading.discard(index)
            if time.time() >= job.expires:
                target.unlink(missing_ok=True); delete_directory(job.directory)
        return receipt(job)

    async def run_worker(job):
        try:
            async with semaphore:
                if job.status == 'cancelled' or time.time() >= job.expires:
                    return
                job.status = 'processing'
                inputs = [f'input-{index}{Path(file["name"]).suffix.lower()}' for index, file in enumerate(job.files)]
                kwargs = {'creationflags': 0x08000000} if os.name == 'nt' else {'start_new_session': True}
                if sandbox_image:
                    from .sandbox import start
                    job.process = await start(job, sandbox_image)
                else:
                    # Do not expose a broker key or other application secrets to parsers.
                    safe_environment = {key: value for key, value in os.environ.items() if key.upper() in {'PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','PYTHONPATH','PWQR_GOTENBERG_URL','PWQR_TEXT_FONT','WEASYPRINT_DLL_DIRECTORIES','PWQR_QPDF','PWQR_PDFCPU','PWQR_GHOSTSCRIPT','PWQR_JODCONVERTER','PWQR_PDFSAM','PWQR_DIFF_PDF'}}
                    job.process = await asyncio.create_subprocess_exec(sys.executable, '-m', 'document_tools.worker', str(job.directory), cwd=ROOT, env=safe_environment,
                        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, **kwargs)
                payload = json.dumps({'tool': job.tool, 'inputs': inputs, 'options': job.options}).encode()
                stdout, _ = await asyncio.wait_for(job.process.communicate(payload), timeout=240)
                result = json.loads(stdout)
                if not result.get('ok'):
                    raise InputError(result.get('error', 'Processing failed.'))
                names = result['outputs']
                if not isinstance(names, list) or not names or any(not re.fullmatch(r'[a-zA-Z0-9_.-]+', name) or name.startswith('input-') for name in names):
                    raise ValueError()
                if any(not (job.directory / name).is_file() or (job.directory / name).is_symlink() for name in names):
                    raise ValueError()
                if sum((job.directory / name).stat().st_size for name in names) > MAX_OUTPUT_BYTES:
                    raise InputError('Output exceeds the processing limit.')
                job.outputs = names; job.status = 'completed'
        except asyncio.CancelledError:
            await stop(job)
            raise
        except BaseException as error:
            await stop(job)
            job.status = 'failed'; job.error = str(error) if isinstance(error, InputError) else 'Processing failed. Check the file and required engine setup.'
        finally:
            if sandbox_image:
                from .sandbox import cleanup
                await cleanup(job.id)
            job.options.clear()
            for file in job.directory.glob('input-*'):
                file.unlink(missing_ok=True)

    @app.post('/jobs/{job_id}/run')
    async def run(job_id: str, request: Request):
        job = await authorized_job(request, job_id)
        async with job.lock:
            if job.status != 'uploading':
                return receipt(job)
            if len(job.uploaded) != len(job.files) or job.uploading:
                raise HTTPException(409, 'Upload every selected file before processing.')
            job.status = 'queued'; job.task = asyncio.create_task(run_worker(job))
        return receipt(job)

    @app.get('/jobs/{job_id}')
    async def status(job_id: str, request: Request):
        return receipt(await authorized_job(request, job_id))

    @app.get('/jobs/{job_id}/outputs/{index}')
    async def download(job_id: str, index: int, request: Request):
        job = await authorized_job(request, job_id)
        if job.status != 'completed' or not 0 <= index < len(job.outputs):
            raise HTTPException(404)
        name = job.outputs[index]
        return FileResponse(job.directory / name, filename=name, media_type='application/octet-stream', content_disposition_type='attachment')

    @app.delete('/jobs/{job_id}')
    async def remove(job_id: str, request: Request):
        job = await authorized_job(request, job_id)
        job.status = 'cancelled'; await stop(job)
        if job.task:
            job.task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await job.task
        job.options.clear(); delete_directory(job.directory); jobs.pop(job.id, None)
        return {'deleted': True}

    return app

app = create_app()
