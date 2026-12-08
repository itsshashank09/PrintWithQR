import base64
import importlib.util
import io
import json
import os
import re
import sys
from pathlib import Path
from .commands import command, python_module
from .registry import ROOT
from .validation import InputError, inspect_pdf, pages, number, text, MAX_OUTPUT_BYTES

def process(tool, inputs, options, work):
    work = Path(work).resolve()
    output = work / 'result.pdf'
    password = text(options, 'password', required=False)
    if tool not in {'unlock', 'repair', 'merge'}:
        for file in inputs:
            if file.suffix == '.pdf':
                inspect_pdf(file, password)
    if tool == 'merge':
        from .merge import merge_pdfs
        merge_pdfs(inputs, output, work, password)
    elif tool == 'split':
        from .visual_edits import split_pdf
        split_pdf(inputs[0], work, options, password)
    elif tool == 'compress':
        method = options.get('compression', 'lossless')
        if method == 'lossless':
            command('qpdf', ['--object-streams=generate', '--stream-data=compress', '--recompress-flate', '--compression-level=9', inputs[0], output], cwd=work)
        elif method == 'strong':
            command('ghostscript', ['-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.7', '-dPDFSETTINGS=/ebook', f'-sOutputFile={output}', inputs[0]], cwd=work)
        else:
            raise InputError('Choose lossless or stronger compression.')
    elif tool == 'pdf-image':
        import pypdfium2 as pdfium
        dpi = number(options, 'dpi', 150, 72, 300)
        extension = options.get('format', 'png')
        if extension not in {'png', 'jpg'}:
            raise InputError('Choose PNG or JPG.')
        total = 0
        with pdfium.PdfDocument(inputs[0], password=password or None) as document:
            for index in pages(options.get('pages'), len(document)):
                page = document[index]
                if page.get_width() * page.get_height() * (dpi / 72) ** 2 > 40_000_000:
                    raise InputError('The requested render is too large. Choose a lower DPI.')
                bitmap = page.render(scale=dpi / 72)
                image = bitmap.to_pil().convert('RGB')
                target = work / f'page-{index+1:03d}.{extension}'
                image.save(target)
                image.close(); bitmap.close(); page.close()
                total += target.stat().st_size
                if total > MAX_OUTPUT_BYTES:
                    raise InputError('The rendered images exceed the output limit. Choose fewer pages.')
    elif tool == 'image-pdf':
        import img2pdf
        # One complete image per A4 portrait page, independent of its pixel size
        # or embedded DPI. Fit within the sheet without cropping or stretching.
        a4 = (img2pdf.mm_to_pt(210), img2pdf.mm_to_pt(297))
        layout = img2pdf.get_layout_fun(pagesize=a4, fit=img2pdf.FitMode.into, auto_orient=False)
        output.write_bytes(img2pdf.convert(*map(str, inputs), layout_fun=layout, first_frame_only=True))
    elif tool == 'pdf-word':
        from pdf2docx import Converter
        converter = Converter(str(inputs[0]), password=password)
        try:
            converter.convert(str(work / 'result.docx'))
        finally:
            converter.close()
    elif tool == 'word-pdf':
        import httpx
        import time
        from urllib.parse import urlparse
        base = os.environ.get('PWQR_GOTENBERG_URL', '')
        parsed = urlparse(base)
        if parsed.scheme not in {'http', 'https'} or parsed.username or parsed.password:
            raise InputError('Gotenberg service is not configured.')
        with inputs[0].open('rb') as file, httpx.Client(timeout=180, trust_env=False, follow_redirects=False) as client:
            # A per-job Gotenberg sidecar needs a short startup window.
            deadline = time.monotonic() + 30
            while True:
                try:
                    health = client.get(base.rstrip('/') + '/health', timeout=2)
                    if health.status_code == 200:
                        break
                except httpx.HTTPError:
                    pass
                if time.monotonic() >= deadline:
                    raise InputError('The Office conversion service did not become ready. Please retry.')
                time.sleep(.5)
            response = client.post(base.rstrip('/') + '/forms/libreoffice/convert', files={'files': (inputs[0].name, file)})
            if response.status_code != 200 or not response.content.startswith(b'%PDF-') or len(response.content) > MAX_OUTPUT_BYTES:
                raise InputError('Office conversion failed or exceeded the output limit.')
            output.write_bytes(response.content)
    elif tool == 'sign':
        from pyhanko.sign import signers
        from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
        if len(inputs) != 2 or inputs[1].suffix not in {'.p12', '.pfx'}:
            raise InputError('Select a PDF and your PKCS#12 signing certificate.')
        signer = signers.SimpleSigner.load_pkcs12(str(inputs[1]), passphrase=text(options, 'certificatePassword', required=False).encode())
        if signer is None:
            raise InputError('The certificate or its password is invalid.')
        with inputs[0].open('rb') as original, output.open('wb') as target:
            writer = IncrementalPdfFileWriter(original)
            signers.PdfSigner(signers.PdfSignatureMetadata(field_name='PrintWithQR Signature'), signer=signer).sign_pdf(writer, output=target)
    elif tool == 'ocr':
        import ocrmypdf
        language = options.get('language', 'eng')
        if not isinstance(language, str) or not re.fullmatch(r'[a-z]{3}(\+[a-z]{3}){0,2}', language):
            raise InputError('Choose valid OCR language codes, for example eng or eng+hin.')
        ocrmypdf.ocr(str(inputs[0]), str(output), language=language.split('+'), output_type='pdf', optimize=0, skip_text=True, jobs=1, progress_bar=False)
    elif tool == 'protect':
        import pikepdf
        if len(password) < 8:
            raise InputError('Use a password of at least eight characters.')
        with pikepdf.Pdf.open(inputs[0]) as document:
            document.save(output, encryption=pikepdf.Encryption(owner=password, user=password, R=6))
    elif tool == 'unlock':
        if not password:
            raise InputError('Enter the PDF password. This tool does not bypass unknown passwords.')
        inspect_pdf(inputs[0], password)
        command('qpdf', ['--password-file=-', '--decrypt', inputs[0], output], cwd=work, stdin=password.encode() + b'\n')
    elif tool == 'rotate':
        degrees = number(options, 'angle', 90, 0, 270)
        if degrees not in {0, 90, 180, 270}:
            raise InputError('Choose 0, 90, 180 or 270 degrees.')
        reader = inspect_pdf(inputs[0], password)
        selection = pages(options.get('pages'), len(reader.pages))
        command('node', [ROOT / 'js/rotate.mjs', inputs[0], output], cwd=work, stdin=json.dumps({'angle': degrees, 'pages': selection}).encode())
    elif tool == 'delete-pages':
        reader = inspect_pdf(inputs[0], password)
        selection = pages(options.get('pages'), len(reader.pages))
        invert = options.get('pageAction', 'extract') == 'delete'
        if invert and len(selection) == len(reader.pages):
            raise InputError('Keep at least one page.')
        folder = work / 'extracted'; folder.mkdir()
        command('pdfsam', [inputs[0], folder, ','.join(str(page+1) for page in selection), str(invert).lower()], cwd=work)
        outputs = list(folder.glob('*.pdf'))
        if len(outputs) != 1:
            raise InputError('The extraction engine did not produce a single result.')
        outputs[0].replace(output)
    elif tool == 'crop':
        if 'crop' in options:
            from .visual_edits import crop_pdf
            crop_pdf(inputs[0], output, options, password)
        else:
            keep = number(options, 'keepMargin', 10, 0, 100)
            python_module('pdfCropMargins', ['-p', str(keep), '-o', output, inputs[0]], cwd=work)
    elif tool == 'pdf-excel':
        import camelot
        from openpyxl import Workbook
        flavor = options.get('tableMode', 'lattice')
        if flavor not in {'lattice', 'stream'}:
            raise InputError('Choose ruled or borderless table extraction.')
        reader = inspect_pdf(inputs[0], password)
        selection = pages(options.get('pages'), len(reader.pages))
        tables = camelot.read_pdf(str(inputs[0]), pages=','.join(str(page+1) for page in selection), flavor=flavor)
        if not tables:
            raise InputError('No editable tables were found. Scanned tables require the optional OCR/model engine.')
        workbook = Workbook(); workbook.remove(workbook.active)
        for index, table in enumerate(tables):
            sheet = workbook.create_sheet(f'Table {index+1}')
            for row in table.df.itertuples(index=False, name=None):
                # Keep extracted cells as text, never spreadsheet formulas.
                sheet.append(["'" + value if isinstance(value, str) and value.startswith(('=', '+', '-', '@')) else value for value in row])
        workbook.save(work / 'result.xlsx')
    elif tool == 'excel-pdf':
        profile = work / 'office-profile'
        command('libreoffice', [f'-env:UserInstallation={profile.as_uri()}', '--headless', '--convert-to', 'pdf', '--outdir', work, inputs[0]], cwd=work)
        converted = work / f'{inputs[0].stem}.pdf'
        if converted.is_file():
            converted.rename(output)
    elif tool == 'page-numbers':
        from .visual_edits import edit_selection
        reader = inspect_pdf(inputs[0], password)
        selected = edit_selection(options, len(reader.pages))
        position = options.get('position', 'bc')
        if position not in {'tl','tc','tr','bl','bc','br'}:
            raise InputError('Choose a valid number position.')
        formats = {'page-total':'Page %p of %P', 'number':'%p', 'fraction':'%p / %P'}
        if options.get('numberFormat', 'page-total') not in formats:
            raise InputError('Choose a valid number format.')
        size = int(number(options, 'fontSize', 12, 8, 48))
        margin = number(options, 'margin', 18, 0, 100)
        dx = margin if position.endswith('l') else -margin if position.endswith('r') else 0
        dy = -margin if position.startswith('t') else margin
        description = f'pos:{position}, scale:1 abs, points:{size}, off:{dx} {dy}, rot:0, fillcolor:#000000'
        command('pdfcpu', ['stamp', 'add', '--mode', 'text', '--pages', ','.join(str(index+1) for index in selected), '--', formats[options.get('numberFormat', 'page-total')], description, inputs[0], output], cwd=work)
    elif tool == 'watermark':
        if options.get('visualEditor') is True:
            from .visual_edits import watermark_pdf
            watermark_pdf(inputs[0], output, options, password)
        else:
            spec = importlib.util.spec_from_file_location('requested_watermark', ROOT / 'vendor/pdf-toolkit/watermark_pdf.py')
            module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
            # Call its function directly: the CLI prompts interactively at default opacity.
            module.add_watermark(str(inputs[0]), str(output), text(options, 'watermark', maximum=160), number(options, 'opacity', .3, .01, 1))
    elif tool == 'flatten':
        import pymupdf
        with pymupdf.open(inputs[0]) as document:
            document.bake(annots=True, widgets=True)
            document.save(output, garbage=4, deflate=True)
    elif tool == 'redact':
        import pymupdf
        needle = text(options, 'redactText', maximum=160)
        removed = 0
        with pymupdf.open(inputs[0]) as document:
            for page in document:
                for rectangle in page.search_for(needle):
                    page.add_redact_annot(rectangle, fill=(0, 0, 0)); removed += 1
                page.apply_redactions()
            if not removed:
                raise InputError('No matching text was found. Image-only scans require rectangle-based redaction.')
            document.set_metadata({})
            for name in list(document.embfile_names()):
                document.embfile_del(name)
            document.save(output, garbage=4, deflate=True, clean=True)
    elif tool == 'pdf-text':
        from pdfminer.high_level import extract_text
        (work / 'result.txt').write_text(extract_text(str(inputs[0]), password=password), encoding='utf-8')
    elif tool == 'grayscale':
        command('ghostscript', ['-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', '-sColorConversionStrategy=Gray', '-dProcessColorModel=/DeviceGray', '-dOverrideICC', f'-sOutputFile={output}', inputs[0]], cwd=work)
    elif tool == 'pdf-powerpoint':
        manifest = work / 'slide-manifest.json'
        command('editable-slides', ['extract', inputs[0], '--manifest', manifest, '--images', work / 'slide-assets/images', '--references', work / 'slide-assets/reference', '--reference-scale', '1'], cwd=work)
        command('editable-slides', ['build', '--manifest', manifest, '--output', work / 'slides-build.pptx'], cwd=work)
        # Separate destination avoids the upstream in-place file-handle bug on Windows.
        command('editable-slides', ['sanitize', work / 'slides-build.pptx', '--output', work / 'result.pptx'], cwd=work)
    elif tool == 'powerpoint-pdf':
        command('jodconverter', [inputs[0], output], cwd=work)
    elif tool == 'html-pdf':
        from weasyprint import HTML
        def isolated_fetch(url, *args, **kwargs):
            if not url.startswith('data:image/') or len(url) > 5 * 1024 * 1024:
                raise ValueError('External and local resources are disabled.')
            from weasyprint import default_url_fetcher
            return default_url_fetcher(url)
        HTML(string=inputs[0].read_text(encoding='utf-8-sig'), url_fetcher=isolated_fetch).write_pdf(output)
    elif tool == 'pdf-html':
        command('pdf2htmlEX', ['--dest-dir', work, '--embed', 'cfijo', inputs[0], 'result.html'], cwd=work)
    elif tool == 'organize':
        # PDF Arranger explicitly documents pikepdf as its document engine.
        # Reuse that engine headlessly rather than starting the GTK application.
        import pikepdf
        with pikepdf.Pdf.open(inputs[0], password=password) as source:
            order = pages(options.get('pages'), len(source.pages))
            target = pikepdf.Pdf.new()
            for index in order:
                target.pages.append(source.pages[index])
            target.save(output)
    elif tool == 'text-pdf':
        from fpdf import FPDF
        content = inputs[0].read_text(encoding='utf-8-sig')
        if len(content) > 200000:
            raise InputError('Text documents are limited to 200,000 characters.')
        document = FPDF(); document.add_page()
        font = os.getenv('PWQR_TEXT_FONT', '')
        candidates = [font, '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf']
        selected = next((Path(name) for name in candidates if name and Path(name).is_file()), None)
        if selected:
            document.add_font('document', fname=str(selected)); document.set_font('document', size=12)
            document.set_text_shaping(True)
        else:
            if any(ord(character) > 255 for character in content):
                raise InputError('Configure a Unicode font for this text document.')
            document.set_font('Helvetica', size=12)
        document.multi_cell(0, 7, content); document.output(output)
    elif tool == 'compare':
        if len(inputs) != 2:
            raise InputError('Choose two PDFs to compare.')
        code = command('diff-pdf', [f'--output-diff={output}', *inputs], cwd=work, accepted=(0, 1))
        if not output.exists():
            import shutil
            shutil.copyfile(inputs[0], output)
        (work / 'comparison.txt').write_text('Visual differences were found.' if code else 'No visual differences were found.', encoding='utf-8')
    elif tool == 'repair':
        import pikepdf
        with pikepdf.Pdf.open(inputs[0], password=password, attempt_recovery=True) as document:
            document.save(output)
    elif tool == 'bates':
        prefix = text(options, 'prefix', required=False, maximum=40)
        if not re.fullmatch(r'[a-zA-Z0-9 _-]*', prefix):
            raise InputError('Use letters, numbers, spaces, underscores or hyphens in the prefix.')
        start = int(number(options, 'start', 1, 1, 99999999))
        template = f'/{prefix}{{page+{start-1}:06d}}/(position=bottom-center, offset-y=10)'
        python_module('pdftl', [inputs[0], 'add_text', template, 'output', output], cwd=work)
    else:
        raise InputError('This requested engine has not yet passed its headless integration checks.')

    candidates = [path for path in work.iterdir() if path.is_file() and (path.name.startswith('result.') or path.name.startswith('page-') or path.name.startswith('part-') or path.name == 'comparison.txt')]
    if not candidates or sum(path.stat().st_size for path in candidates) > MAX_OUTPUT_BYTES:
        raise InputError('No valid output was produced, or the result exceeded the output limit.')
    if any(path.stat().st_size == 0 for path in candidates):
        raise InputError('The engine returned an empty output.')
    return sorted(candidates)
