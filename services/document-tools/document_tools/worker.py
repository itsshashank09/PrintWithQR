import contextlib
import json
import os
import sys
from pathlib import Path
from .engines import process
from .validation import InputError, validate_file, MAX_FILES, MAX_BYTES

def main():
    if os.name != 'nt':
        import resource
        resource.setrlimit(resource.RLIMIT_CPU, (180, 190))
        resource.setrlimit(resource.RLIMIT_AS, (3 * 1024**3, 3 * 1024**3))
        resource.setrlimit(resource.RLIMIT_FSIZE, (250 * 1024**2, 250 * 1024**2))
    request = json.loads(sys.stdin.buffer.read(65536))
    work = Path(sys.argv[1]).resolve()
    with open(os.devnull, 'w') as sink, contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
        try:
            names = request['inputs']
            if not isinstance(names, list) or not 1 <= len(names) <= MAX_FILES or any(not isinstance(name, str) or Path(name).name != name for name in names):
                raise InputError('Invalid processing input.')
            inputs = [work / name for name in names]
            if any(path.is_symlink() or not path.is_file() or path.resolve().parent != work for path in inputs) or sum(path.stat().st_size for path in inputs) > MAX_BYTES:
                raise InputError('Invalid processing input or size.')
            for path in inputs:
                if path.suffix not in {'.p12', '.pfx'}:
                    validate_file(path, path.name, request['tool'])
            outputs = process(request['tool'], inputs, request.get('options', {}), work)
            result = {'ok': True, 'outputs': [path.name for path in outputs]}
        except InputError as error:
            result = {'ok': False, 'error': str(error)}
        except BaseException:
            result = {'ok': False, 'error': 'The engine could not process this document. Check its format, password and options.'}
    print(json.dumps(result))

if __name__ == '__main__':
    main()
