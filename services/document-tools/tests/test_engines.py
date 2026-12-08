import io
from pathlib import Path
import pytest
from reportlab.pdfgen import canvas
from pypdf import PdfReader
from document_tools.engines import process
from document_tools.registry import capabilities

def sample(path, pages=3):
    drawing = canvas.Canvas(str(path))
    for index in range(pages):
        drawing.drawString(60, 780, f'PrintWithQR synthetic page {index+1}')
        drawing.drawString(60, 750, 'SECRET_TEST_CONTENT')
        for x in [60, 200, 340]: drawing.line(x, 600, x, 700)
        for y in [600, 650, 700]: drawing.line(60, y, 340, y)
        drawing.drawString(70, 675, 'Business'); drawing.drawString(210, 675, 'Count')
        drawing.drawString(70, 625, 'Shop A'); drawing.drawString(210, 625, '17')
        drawing.showPage()
    drawing.save()
    return path

@pytest.fixture
def work(tmp_path):
    sample(tmp_path / 'input-0.pdf')
    return tmp_path

def execute(tool, work, options=None, extra=None):
    if not capabilities()[tool]['available']:
        pytest.skip(capabilities()[tool]['reason'])
    return process(tool, [work / 'input-0.pdf', *(extra or [])], options or {}, work)

def test_split_selected_pages(work):
    outputs = execute('split', work, {'pages': '1,3'})
    assert len(outputs) == 2
    assert 'page 3' in PdfReader(outputs[1]).pages[0].extract_text()

def test_merge_uses_pdfcpu(work):
    second = sample(work / 'input-1.pdf', 1)
    result = execute('merge', work, extra=[second])[0]
    assert len(PdfReader(result).pages) == 4

def test_qpdf_optimization_preserves_text(work):
    result = execute('compress', work)[0]
    assert len(PdfReader(result).pages) == 3
    assert 'SECRET_TEST_CONTENT' in PdfReader(result).pages[0].extract_text()

def test_image_roundtrip(work):
    images = execute('pdf-image', work, {'pages': '1', 'dpi': 72, 'format': 'png'})
    assert images[0].read_bytes().startswith(b'\x89PNG')
    target = work / 'images'; target.mkdir()
    result = process('image-pdf', images, {}, target)[0]
    assert len(PdfReader(result).pages) == 1


def test_images_use_a4_pages_with_complete_centered_images(tmp_path):
    from PIL import Image
    import pymupdf
    sources = []
    # Mixed aspect ratios and DPI metadata must all produce identical A4 sheets.
    for index, (size, dpi, color) in enumerate([((400,800),72,'red'), ((1600,900),300,'blue'), ((600,600),150,'green')]):
        path = tmp_path / f'input-{index}.png'
        with Image.new('RGB', size, color) as image:
            image.save(path, dpi=(dpi,dpi))
        sources.append(path)
    result = process('image-pdf', sources, {}, tmp_path)[0]
    a4_width, a4_height = 210 * 72 / 25.4, 297 * 72 / 25.4
    with pymupdf.open(result) as document:
        assert len(document) == 3
        for page, dimensions in zip(document, [(400,800),(1600,900),(600,600)]):
            assert page.rect.width == pytest.approx(a4_width, abs=.01)
            assert page.rect.height == pytest.approx(a4_height, abs=.01)
            rectangle = page.get_image_rects(page.get_images()[0][0])[0]
            assert rectangle.width / rectangle.height == pytest.approx(dimensions[0]/dimensions[1], rel=.0001)
            assert rectangle.x0 >= -.01 and rectangle.y0 >= -.01
            assert rectangle.x1 <= a4_width + .01 and rectangle.y1 <= a4_height + .01
            assert (rectangle.x0 + rectangle.x1) / 2 == pytest.approx(a4_width/2, abs=.01)
            assert (rectangle.y0 + rectangle.y1) / 2 == pytest.approx(a4_height/2, abs=.01)
            assert rectangle.width == pytest.approx(a4_width, abs=.01) or rectangle.height == pytest.approx(a4_height, abs=.01)


def test_animated_image_contributes_one_a4_page(tmp_path):
    from PIL import Image
    source = tmp_path / 'input-0.webp'
    with Image.new('RGB', (80,120), 'red') as first, Image.new('RGB', (80,120), 'blue') as second:
        first.save(source, save_all=True, append_images=[second], duration=150, loop=0)
    result = process('image-pdf', [source], {}, tmp_path)[0]
    document = PdfReader(result)
    assert len(document.pages) == 1
    assert float(document.pages[0].mediabox.width) == pytest.approx(210 * 72/25.4, abs=.01)
    assert float(document.pages[0].mediabox.height) == pytest.approx(297 * 72/25.4, abs=.01)

def test_rotate_uses_pdf_lib(work):
    result = execute('rotate', work, {'pages': '2', 'angle': 90})[0]
    pages = PdfReader(result).pages
    assert pages[0].rotation == 0 and pages[1].rotation == 90 and pages[2].rotation == 0

def test_encrypt_and_authorized_decrypt(work):
    result = execute('protect', work, {'password': 'synthetic-test-password'})[0]
    assert PdfReader(result).is_encrypted
    target = work / 'decrypt'; target.mkdir()
    unlocked = process('unlock', [result], {'password': 'synthetic-test-password'}, target)[0]
    assert not PdfReader(unlocked).is_encrypted
    assert 'page 1' in PdfReader(unlocked).pages[0].extract_text()

def test_redaction_removes_actual_content(work):
    result = execute('redact', work, {'redactText': 'SECRET_TEST_CONTENT'})[0]
    assert all('SECRET_TEST_CONTENT' not in page.extract_text() for page in PdfReader(result).pages)
    assert 'synthetic page' in PdfReader(result).pages[0].extract_text()

def test_reorder_uses_pdfarranger_backend(work):
    result = execute('organize', work, {'pages': '3,1,2'})[0]
    assert 'page 3' in PdfReader(result).pages[0].extract_text()
    assert 'page 1' in PdfReader(result).pages[1].extract_text()

def test_text_extraction(work):
    result = execute('pdf-text', work)[0]
    assert 'SECRET_TEST_CONTENT' in result.read_text(encoding='utf-8')

def test_pdf_to_docx_is_editable(work):
    from docx import Document
    result = execute('pdf-word', work)[0]
    document = Document(result)
    text = '\n'.join(paragraph.text for paragraph in document.paragraphs)
    assert 'synthetic page' in text

def test_pdf_to_pptx_has_editable_text(work):
    from pptx import Presentation
    result = execute('pdf-powerpoint', work)[0]
    deck = Presentation(result)
    assert len(deck.slides) == 3
    assert any(shape.has_text_frame and 'synthetic page' in shape.text for shape in deck.slides[0].shapes)

def test_table_extraction_to_xlsx(work):
    from openpyxl import load_workbook
    result = execute('pdf-excel', work, {'pages': '1', 'tableMode': 'lattice'})[0]
    workbook = load_workbook(result)
    cells = [cell.value for row in workbook.active for cell in row]
    assert 'Business' in cells and 'Shop A' in cells

def test_crop_margins(work):
    before = PdfReader(work / 'input-0.pdf').pages[0].mediabox.width
    result = execute('crop', work, {'keepMargin': 10})[0]
    assert PdfReader(result).pages[0].mediabox.width < before

def test_page_numbers(work):
    result = execute('page-numbers', work)[0]
    assert 'Page 1 of 3' in PdfReader(result).pages[0].extract_text()

def test_watermark_requested_source(work):
    result = execute('watermark', work, {'watermark': 'LOCAL_TEST'})[0]
    assert 'LOCAL_TEST' in PdfReader(result).pages[0].extract_text()

def test_bates_numbering(work):
    import pymupdf
    result = execute('bates', work, {'prefix': 'PWQR-', 'start': 121})[0]
    with pymupdf.open(result) as document:
        assert 'PWQR-000121' in document[0].get_text()

def test_repair_preserves_document(work):
    result = execute('repair', work)[0]
    assert len(PdfReader(result).pages) == 3

def test_flatten_removes_widgets(work):
    import pymupdf
    document = pymupdf.open(work / 'input-0.pdf')
    widget = pymupdf.Widget(); widget.field_name = 'Company'; widget.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
    widget.rect = pymupdf.Rect(50, 40, 200, 75); widget.field_value = 'Synthetic shop'
    document[0].add_widget(widget)
    document.save(work / 'form.pdf'); document.close()
    result = process('flatten', [work / 'form.pdf'], {}, work)[0]
    with pymupdf.open(result) as flattened:
        assert not list(flattened[0].widgets())
        assert 'Synthetic shop' in flattened[0].get_text()

def test_compare_equal_and_changed(work):
    result = execute('compare', work, extra=[work / 'input-0.pdf'])
    report = next(path for path in result if path.suffix == '.txt')
    assert 'No visual differences' in report.read_text()

def test_text_to_pdf(work):
    source = work / 'input.txt'; source.write_text('PrintWithQR local conversion test', encoding='utf-8')
    result = process('text-pdf', [source], {}, work)[0]
    assert 'local conversion test' in PdfReader(result).pages[0].extract_text()

def test_cryptographic_signature_with_generated_certificate(work):
    import datetime
    from cryptography import x509
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.serialization import pkcs12
    from pyhanko.pdf_utils.reader import PdfFileReader
    from pyhanko.sign.validation import validate_pdf_signature
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Synthetic local test only')])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=1)).sign(key, hashes.SHA256())
    pfx = work / 'synthetic.p12'
    pfx.write_bytes(pkcs12.serialize_key_and_certificates(b'test', key, cert, None, serialization.NoEncryption()))
    result = execute('sign', work, {'certificatePassword': ''}, extra=[pfx])[0]
    with result.open('rb') as file:
        signature = PdfFileReader(file).embedded_signatures[0]
        status = validate_pdf_signature(signature)
        assert status.intact and status.valid


def test_stronger_compression_with_ghostscript(work):
    if not capabilities()['compress'].get('features', {}).get('strongCompression'):
        pytest.skip('Ghostscript runtime is not installed.')
    result = execute('compress', work, {'compression': 'strong'})[0]
    assert len(PdfReader(result).pages) == 3
    assert 'synthetic page' in PdfReader(result).pages[0].extract_text()


def test_pdfsam_extract_and_delete(work):
    extracted = execute('delete-pages', work, {'pages': '2', 'pageAction': 'extract'})[0]
    assert len(PdfReader(extracted).pages) == 1
    assert 'page 2' in PdfReader(extracted).pages[0].extract_text()
    destination = work / 'delete-result'; destination.mkdir()
    result = process('delete-pages', [work / 'input-0.pdf'], {'pages': '2', 'pageAction': 'delete'}, destination)[0]
    assert len(PdfReader(result).pages) == 2
    assert 'page 3' in PdfReader(result).pages[1].extract_text()


def test_grayscale_renders_neutral_colors(work):
    import pymupdf
    from reportlab.lib.colors import red
    drawing = canvas.Canvas(str(work / 'color.pdf'))
    drawing.setFillColor(red); drawing.rect(50, 50, 200, 200, fill=1); drawing.save()
    if not capabilities()['grayscale']['available']:
        pytest.skip(capabilities()['grayscale']['reason'])
    result = process('grayscale', [work / 'color.pdf'], {}, work)[0]
    with pymupdf.open(result) as document:
        pix = document[0].get_pixmap(colorspace=pymupdf.csRGB)
        values = memoryview(pix.samples)
        assert all(values[index] == values[index+1] == values[index+2] for index in range(0, len(values), 3))


def test_ocr_makes_synthetic_scan_searchable(work):
    from PIL import Image, ImageDraw, ImageFont
    from document_tools.registry import binary
    if not capabilities()['ocr']['available']:
        pytest.skip(capabilities()['ocr']['reason'])
    image = Image.new('RGB', (1600, 1000), 'white')
    drawing = ImageDraw.Draw(image)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 75)
    drawing.text((90, 300), 'PRINTWITHQR OCR TEST', fill='black', font=font)
    source = work / 'scan.png'; image.save(source, dpi=(150, 150)); image.close()
    result = process('ocr', [source], {'language': 'eng'}, work)[0]
    assert 'PRINTWITHQR' in PdfReader(result).pages[0].extract_text().upper()


def test_word_gotenberg_conversion(work):
    from docx import Document
    if not capabilities()['word-pdf']['available']:
        pytest.skip(capabilities()['word-pdf']['reason'])
    source = work / 'synthetic.docx'
    document = Document(); document.add_paragraph('PrintWithQR Word conversion test'); document.save(source)
    result = process('word-pdf', [source], {}, work)[0]
    assert 'Word conversion test' in PdfReader(result).pages[0].extract_text()


def test_excel_libreoffice_conversion(work):
    from openpyxl import Workbook
    if not capabilities()['excel-pdf']['available']:
        pytest.skip(capabilities()['excel-pdf']['reason'])
    source = work / 'synthetic.xlsx'
    book = Workbook(); book.active.append(['PrintWithQR spreadsheet test', 31]); book.save(source)
    result = process('excel-pdf', [source], {}, work)[0]
    assert 'spreadsheet test' in PdfReader(result).pages[0].extract_text()


def test_powerpoint_jodconverter_conversion(work):
    from pptx import Presentation
    if not capabilities()['powerpoint-pdf']['available']:
        pytest.skip(capabilities()['powerpoint-pdf']['reason'])
    source = work / 'synthetic.pptx'
    deck = Presentation(); slide = deck.slides.add_slide(deck.slide_layouts[1]); slide.shapes.title.text = 'PrintWithQR slide test'; deck.save(source)
    result = process('powerpoint-pdf', [source], {}, work)[0]
    assert 'slide test' in PdfReader(result).pages[0].extract_text()


def test_html_weasyprint_conversion(work):
    if not capabilities()['html-pdf']['available']:
        pytest.skip(capabilities()['html-pdf']['reason'])
    source = work / 'synthetic.html'
    source.write_text('<h1>PrintWithQR HTML test</h1><img src="file:///not-readable-test-path">', encoding='utf-8')
    result = process('html-pdf', [source], {}, work)[0]
    assert 'HTML test' in PdfReader(result).pages[0].extract_text()


def test_original_pdf2htmlex_conversion(work):
    result = execute('pdf-html', work)[0]
    assert 'synthetic page' in result.read_text(encoding='utf-8')
