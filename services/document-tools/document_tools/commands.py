import os
import subprocess
import sys
from .registry import binary
from .validation import InputError

def command(name, arguments, *, cwd, stdin=None, accepted=(0,)):
    executable = binary(name)
    if not executable:
        raise InputError(f'{name} runtime is not installed.')
    if name == 'pdfcpu':
        arguments = ['--offline', '--conf', 'disable', *arguments]
    result = subprocess.run([executable, *map(str, arguments)], cwd=cwd, input=stdin,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0,
        env={**os.environ, 'HOME': str(cwd), 'USERPROFILE': str(cwd), 'APPDATA': str(cwd), 'XDG_CONFIG_HOME': str(cwd)})
    if result.returncode not in accepted:
        raise InputError('The document engine could not process this file. Check its format and options.')
    return result.returncode

def python_module(module, arguments, *, cwd):
    result = subprocess.run([sys.executable, '-m', module, *map(str, arguments)], cwd=cwd,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
    if result.returncode:
        raise InputError('The document engine could not process this file.')
