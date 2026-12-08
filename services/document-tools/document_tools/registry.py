import importlib.util
import os
import shutil
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPOSITORIES = {
    'merge': ('pdfcpu/pdfcpu', 'pdfcpu'),
    'split': ('py-pdf/pypdf', 'pypdf'),
    'compress': ('qpdf/qpdf', 'qpdf'),
    'pdf-image': ('pypdfium2-team/pypdfium2', 'pypdfium2'),
    'image-pdf': ('myollie/img2pdf', 'img2pdf'),
    'pdf-word': ('ArtifexSoftware/pdf2docx', 'pdf2docx'),
    'word-pdf': ('gotenberg/gotenberg', 'gotenberg'),
    'sign': ('MatthiasValvekens/pyHanko', 'pyhanko'),
    'ocr': ('ocrmypdf/OCRmyPDF', 'ocrmypdf'),
    'protect': ('pikepdf/pikepdf', 'pikepdf'),
    'unlock': ('qpdf/qpdf', 'qpdf'),
    'rotate': ('Hopding/pdf-lib', 'pdf-lib'),
    'delete-pages': ('torakiki/pdfsam', 'pdfsam'),
    'crop': ('abarker/pdfCropMargins', 'pdfCropMargins'),
    'pdf-excel': ('camelot-dev/camelot', 'camelot'),
    'excel-pdf': ('LibreOffice/core', 'libreoffice'),
    'page-numbers': ('pdfcpu/pdfcpu', 'pdfcpu'),
    'watermark': ('guberm/pdf-toolkit', 'watermark'),
    'flatten': ('ArtifexSoftware/mupdf', 'mupdf'),
    'redact': ('pymupdf/PyMuPDF', 'pymupdf'),
    'pdf-text': ('pdfminer/pdfminer.six', 'pdfminer'),
    'grayscale': ('ArtifexSoftware/ghostpdl', 'ghostscript'),
    'pdf-powerpoint': ('0proof1/editable-slides', 'editable-slides'),
    'powerpoint-pdf': ('jodconverter/jodconverter', 'jodconverter'),
    'html-pdf': ('Kozea/WeasyPrint', 'weasyprint'),
    'pdf-html': ('coolwanglu/pdf2htmlEX', 'pdf2htmlEX'),
    'organize': ('pdfarranger/pdfarranger', 'pdfarranger'),
    'text-pdf': ('py-pdf/fpdf2', 'fpdf'),
    'compare': ('vslavik/diff-pdf', 'diff-pdf'),
    'repair': ('pikepdf/pikepdf', 'pikepdf'),
    'bates': ('pdftl/pdftl', 'pdftl'),
}

def binary(name):
    configured = os.getenv('PWQR_' + name.upper().replace('-', '_').replace('.', '_'))
    if configured:
        candidate = Path(configured).resolve()
        return str(candidate) if candidate.is_file() else None
    manifest = ROOT / 'bin/paths.json'
    if manifest.is_file():
        candidate = (ROOT / json.loads(manifest.read_text()).get(name, '_missing_')).resolve()
        if candidate.is_relative_to(ROOT / 'bin') and candidate.is_file():
            return str(candidate)
    if name == 'docker' and os.name == 'nt':
        for candidate in [Path(os.getenv('LOCALAPPDATA', '')) / 'Programs/DockerDesktop/resources/bin/docker.exe', Path(os.getenv('ProgramFiles', 'C:/Program Files')) / 'Docker/Docker/resources/bin/docker.exe']:
            if candidate.is_file():
                return str(candidate)
    names = {'ghostscript': ['gs', 'gswin64c'], 'libreoffice': ['soffice', 'libreoffice']}.get(name, [name])
    for candidate in names:
        found = shutil.which(candidate) or shutil.which(str(ROOT / 'bin' / candidate)) or shutil.which(str(Path(sys.executable).parent / candidate))
        if found:
            return found
    return None

def capabilities():
    result = {}
    packages = {'pypdf', 'pypdfium2', 'img2pdf', 'pdf2docx', 'pyhanko', 'pikepdf', 'pdfCropMargins', 'camelot', 'pymupdf', 'pdfminer', 'fpdf', 'pdftl'}
    for tool, (repository, engine) in REPOSITORIES.items():
        reason = ''
        if engine in packages:
            ready = importlib.util.find_spec(engine) is not None
        elif engine == 'mupdf':
            ready = importlib.util.find_spec('pymupdf') is not None
        elif engine == 'gotenberg':
            ready = bool(os.getenv('PWQR_GOTENBERG_URL'))
            reason = 'Gotenberg service is not configured.'
        elif engine == 'pdf-lib':
            ready = binary('node') is not None
        elif engine == 'watermark':
            ready = (ROOT / 'vendor/pdf-toolkit/watermark_pdf.py').is_file() and importlib.util.find_spec('PyPDF2') is not None
            reason = 'The requested upstream watermark source needs local setup and a licensing review before publication.'
        elif engine == 'ocrmypdf':
            ready = importlib.util.find_spec('ocrmypdf') is not None and binary('tesseract') is not None and binary('ghostscript') is not None
            reason = 'OCR requires the Tesseract and Ghostscript runtimes.'
        elif engine == 'weasyprint':
            # Windows needs Pango DLLs in addition to the Python package.
            ready = importlib.util.find_spec('weasyprint') is not None and (os.name != 'nt' or bool(os.getenv('WEASYPRINT_DLL_DIRECTORIES')))
            reason = 'WeasyPrint requires the Pango runtime; the Linux engine image supplies it.'
        elif engine == 'pdfarranger':
            ready = importlib.util.find_spec('pikepdf') is not None
            reason = ''
        elif engine == 'pdfsam':
            ready = binary('pdfsam') is not None
            reason = 'The PDFsam/Sejda Java bridge is not built yet.'
        else:
            ready = binary(engine) is not None
        result[tool] = {'id': tool, 'engine': 'pikepdf (PDF Arranger backend)' if engine == 'pdfarranger' else engine, 'repository': f'https://github.com/{repository}', 'available': ready, 'reason': '' if ready else reason or f'{engine} runtime is not installed.'}
        if tool == 'compress':
            result[tool]['features'] = {'strongCompression': binary('ghostscript') is not None}
    return result
