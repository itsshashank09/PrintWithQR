import asyncio
import io
import time
from fastapi.testclient import TestClient
from pypdf import PdfReader
from document_tools.api import create_app
from test_engines import sample

ORIGIN = {'Origin': 'http://127.0.0.1:4173'}

def session(client):
    assert client.post('/session', headers=ORIGIN).status_code == 200

def test_session_origin_capability_and_limits(tmp_path):
    app = create_app(tmp_path / 'runtime')
    with TestClient(app, base_url='http://127.0.0.1') as client:
        assert client.get('/capabilities').status_code == 401
        assert client.post('/session', headers={'Origin': 'https://unrelated.example'}).status_code == 403
        session(client)
        assert client.get('/capabilities').json()['tools']['split']['available']
        assert client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'x.pdf', 'size': 1}] * 26}).status_code == 400
        assert client.post('/jobs', json={'tool': 'split', 'files': [{'name': '../x.pdf', 'size': 10}]}).status_code == 400
        assert client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'x.pdf', 'size': 50 * 1024**2 + 1}]}).status_code == 413
        assert client.post('/jobs', content=b' ' * 20000).status_code == 413

def test_real_upload_process_download_isolation_and_deletion(tmp_path):
    app = create_app(tmp_path / 'runtime')
    source = sample(tmp_path / 'synthetic.pdf', 2).read_bytes()
    with TestClient(app, base_url='http://127.0.0.1') as client:
        session(client)
        created = client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'synthetic.pdf', 'size': len(source)}], 'options': {'pages': '2', 'splitMode': 'selection'}})
        assert created.status_code == 201
        job = created.json(); identifier = job['id']; headers = {'X-Job-Token': job['accessToken']}
        assert client.get(f'/jobs/{identifier}').status_code == 404
        assert client.get(f'/jobs/{identifier}', headers={'X-Job-Token': 'wrong'}).status_code == 404
        assert client.put(f'/jobs/{identifier}/files/0', content=source, headers=headers).status_code == 200
        assert client.post(f'/jobs/{identifier}/run', headers=headers).status_code == 200
        for _ in range(200):
            status = client.get(f'/jobs/{identifier}', headers=headers).json()
            if status['status'] not in {'queued', 'processing'}: break
            time.sleep(.05)
        assert status['status'] == 'completed', status.get('error')
        assert client.post(f'/jobs/{identifier}/run', headers=headers).json()['status'] == 'completed'
        assert not list((tmp_path / 'runtime' / identifier).glob('input-*'))
        download = client.get(f'/jobs/{identifier}/outputs/0', headers=headers)
        assert download.status_code == 200 and download.headers['cache-control'] == 'no-store'
        assert download.headers['content-disposition'].startswith('attachment;')
        assert 'page 2' in PdfReader(io.BytesIO(download.content)).pages[0].extract_text()
        assert client.get(f'/jobs/{identifier}/outputs/0', headers={'X-Job-Token': 'other'}).status_code == 404
        assert client.delete(f'/jobs/{identifier}', headers=headers).json()['deleted']
        assert not (tmp_path / 'runtime' / identifier).exists()
        assert client.get(f'/jobs/{identifier}', headers=headers).status_code == 404

def test_expiry_and_invalid_file_do_not_leave_accessible_documents(tmp_path):
    app = create_app(tmp_path / 'runtime')
    with TestClient(app, base_url='http://127.0.0.1') as client:
        session(client)
        created = client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'bad.pdf', 'size': 4}]}).json()
        identifier = created['id']; headers = {'X-Job-Token': created['accessToken']}
        assert client.put(f'/jobs/{identifier}/files/0', content=b'nope', headers=headers).status_code == 400
        assert not list((tmp_path / 'runtime' / identifier).glob('input-*'))
        app.state.jobs[identifier].expires = time.time() - 1
        assert client.get(f'/jobs/{identifier}', headers=headers).status_code == 404
        assert not (tmp_path / 'runtime' / identifier).exists()

def test_size_mismatch_and_concurrent_job_scopes(tmp_path):
    app = create_app(tmp_path / 'runtime')
    with TestClient(app, base_url='http://127.0.0.1') as client:
        session(client)
        first = client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'a.pdf', 'size': 3}]}).json()
        second = client.post('/jobs', json={'tool': 'split', 'files': [{'name': 'a.pdf', 'size': 3}]}).json()
        assert client.put(f'/jobs/{first["id"]}/files/0', content=b'abcd', headers={'X-Job-Token': first['accessToken']}).status_code == 413
        assert client.get(f'/jobs/{second["id"]}', headers={'X-Job-Token': first['accessToken']}).status_code == 404
