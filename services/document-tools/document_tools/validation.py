import re
import zipfile
from pathlib import Path

MAX_FILES = 25
MAX_BYTES = 50 * 1024 * 1024
MAX_PAGES = 300
MAX_OUTPUT_BYTES = 250 * 1024 * 1024

class InputError(ValueError):
    pass

def pages(value, count, *, repeats=False):
    if value in (None, '', 'all'):
        return list(range(count))
    if not isinstance(value, str) or len(value) > 2500 or not re.fullmatch(r'[0-9,\-\s]+', value):
        raise InputError('Use page numbers or ranges, for example 1-3,5.')
    chosen = []
    for part in value.split(','):
        match = re.fullmatch(r'\s*(\d+)\s*(?:-\s*(\d+))?\s*', part)
        if not match:
            raise InputError('The page range is invalid.')
        start, end = int(match[1]), int(match[2] or match[1])
        if not 1 <= start <= end <= count:
            raise InputError('A selected page is outside this document.')
        chosen.extend(range(start - 1, end))
        if len(chosen) > MAX_PAGES:
            raise InputError('Choose at most 300 pages.')
    if not repeats and len(set(chosen)) != len(chosen):
        raise InputError('A page was selected more than once.')
    return chosen

def number(options, key, default, low, high):
    value = options.get(key, default)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise InputError(f'{key} must be between {low} and {high}.')
    return value

def text(options, key, *, required=True, maximum=256):
    value = options.get(key, '')
    if not isinstance(value, str) or len(value) > maximum or '\x00' in value or (required and not value.strip()):
        raise InputError(f'Enter a valid {key}.')
    return value

def inspect_pdf(path, password=''):
    from pypdf import PdfReader
    with Path(path).open('rb') as file:
        signature = file.read(1024)
    if not signature.lstrip().startswith(b'%PDF-'):
        raise InputError('This file is not a PDF.')
    reader = PdfReader(path, strict=False)
    if reader.is_encrypted and (not password or not reader.decrypt(password)):
        raise InputError('This PDF needs its correct password.')
    if not 1 <= len(reader.pages) <= MAX_PAGES:
        raise InputError('Documents must contain between 1 and 300 pages.')
    return reader

def validate_signature(path, name):
    """Cheap upload checks. Native parsers run in the isolated worker."""
    suffix = Path(name).suffix.lower()
    with Path(path).open('rb') as file:
        signature = file.read(1024)
    valid = True
    if suffix == '.pdf':
        valid = signature.lstrip().startswith(b'%PDF-')
    elif suffix == '.png':
        valid = signature.startswith(b'\x89PNG\r\n\x1a\n')
    elif suffix in {'.jpg', '.jpeg'}:
        valid = signature.startswith(b'\xff\xd8\xff')
    elif suffix == '.webp':
        valid = signature.startswith(b'RIFF') and signature[8:12] == b'WEBP'
    elif suffix in {'.docx', '.xlsx', '.pptx'}:
        valid = signature.startswith(b'PK\x03\x04')
    elif suffix in {'.doc', '.xls', '.ppt'}:
        valid = signature[:8] == bytes.fromhex('d0cf11e0a1b11ae1')
    if not valid:
        raise InputError('The file signature does not match its selected type.')


def validate_file(path, name, tool):
    validate_signature(path, name)
    suffix = Path(name).suffix.lower()
    if suffix == '.pdf':
        # Encrypted PDFs are inspected again by the chosen engine with its password.
        with Path(path).open('rb') as file:
            signature = file.read(1024)
        if not signature.lstrip().startswith(b'%PDF-'):
            raise InputError('The PDF file signature is invalid.')
        return
    if suffix in {'.png', '.jpg', '.jpeg', '.webp'}:
        from PIL import Image
        with Image.open(path) as image:
            if image.width * image.height > 40_000_000 or image.format not in {'PNG', 'JPEG', 'WEBP'}:
                raise InputError('Unsupported or oversized image.')
            image.verify()
        return
    if suffix in {'.docx', '.xlsx', '.pptx'}:
        try:
            with zipfile.ZipFile(path) as archive:
                names = archive.namelist()
                if len(names) > 10000 or sum(item.file_size for item in archive.infolist()) > 250 * 1024 * 1024:
                    raise InputError('The Office document expands beyond the processing limit.')
                prefix = {'.docx': 'word/', '.xlsx': 'xl/', '.pptx': 'ppt/'}[suffix]
                if '[Content_Types].xml' not in names or not any(name.startswith(prefix) for name in names):
                    raise InputError('The Office file type does not match its contents.')
        except zipfile.BadZipFile as error:
            raise InputError('Invalid Office document.') from error
        return
    if suffix in {'.doc', '.xls', '.ppt'}:
        with Path(path).open('rb') as file:
            signature = file.read(8)
        if signature != bytes.fromhex('d0cf11e0a1b11ae1'):
            raise InputError('Invalid Office document signature.')
        return
    if suffix in {'.txt', '.html', '.htm'}:
        try:
            Path(path).read_text(encoding='utf-8-sig')
        except UnicodeError as error:
            raise InputError('Save the text/HTML file as UTF-8.') from error
        return
    raise InputError('Unsupported input file format.')
