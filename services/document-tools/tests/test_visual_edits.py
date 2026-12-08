import io
import pytest
import pymupdf
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject
from reportlab.pdfgen import canvas
from document_tools.engines import process
from document_tools.validation import InputError


def source_pdf(path, rotation=0):
    drawing = canvas.Canvas(str(path), pagesize=(600,800))
    for index in range(3):
        drawing.setFillColorRGB(.9,.95,1); drawing.rect(0,0,600,800,fill=1,stroke=0)
        drawing.setFillColorRGB(0,0,0); drawing.drawString(90,620,f'Synthetic page {index+1}')
        drawing.setFillColorRGB(1,0,0); drawing.rect(150,180,100,60,fill=1)
        drawing.showPage()
    drawing.save()
    reader = PdfReader(path); writer = PdfWriter()
    for original in reader.pages:
        page = writer.add_page(original)
        page.cropbox = RectangleObject((20,40,580,760))
        page.rotate(rotation)
    buffer = io.BytesIO(); writer.write(buffer); path.write_bytes(buffer.getvalue())
    return path


@pytest.mark.parametrize('rotation', [0,90,180,270])
def test_visual_crop_matches_displayed_rectangle(tmp_path, rotation):
    source = source_pdf(tmp_path / 'input-0.pdf', rotation)
    original = source.read_bytes()
    result = process('crop', [source], {'crop':{'left':10,'right':20,'top':15,'bottom':25}, 'editorPages':'current','editorPage':2}, tmp_path)[0]
    with pymupdf.open(source) as before, pymupdf.open(result) as after:
        assert len(after) == 3
        for index in [0,2]:
            assert before[index].get_pixmap().samples == after[index].get_pixmap().samples
        expected = before[1].get_pixmap().pil_image()
        expected = expected.crop((round(expected.width*.1),round(expected.height*.15),round(expected.width*.8),round(expected.height*.75)))
        actual = after[1].get_pixmap().pil_image()
        assert abs(actual.width-expected.width) <= 1 and abs(actual.height-expected.height) <= 1
        # Compare inner pixels to avoid fractional pixel rasterization at edges.
        from PIL import ImageChops, ImageStat
        actual = actual.resize(expected.size)
        diff = ImageStat.Stat(ImageChops.difference(actual,expected))
        assert max(diff.mean) < 1.5
    assert source.read_bytes() == original


@pytest.mark.parametrize('rotation', [0,90,180,270])
def test_visual_watermark_uses_display_position_and_scope(tmp_path, rotation):
    source = source_pdf(tmp_path / 'input-0.pdf', rotation)
    original = source.read_bytes()
    result = process('watermark', [source], {'visualEditor':True,'watermark':'APPROVED','x':30,'y':40,'fontSize':24,'angle':0,'opacity':1,'editorPages':'current','editorPage':2}, tmp_path)[0]
    with pymupdf.open(source) as before, pymupdf.open(result) as after:
        assert before[0].get_pixmap().samples == after[0].get_pixmap().samples
        assert before[2].get_pixmap().samples == after[2].get_pixmap().samples
        assert 'APPROVED' not in after[0].get_text()
        rectangles = after[1].search_for('APPROVED')
        assert len(rectangles) == 1
        # MuPDF text bounds are unrotated; map to the displayed page.
        rectangle = rectangles[0] * after[1].rotation_matrix
        assert (rectangle.x0+rectangle.x1)/2 / after[1].rect.width == pytest.approx(.3, abs=.01)
        assert (rectangle.y0+rectangle.y1)/2 / after[1].rect.height == pytest.approx(.4, abs=.015)
        assert 'Synthetic page 2' in after[1].get_text()
    assert source.read_bytes() == original


def test_split_ranges_and_order_match_plan(tmp_path):
    source = source_pdf(tmp_path / 'input-0.pdf')
    result = process('split',[source],{'splitMode':'ranges','pages':'2-3,1'},tmp_path)
    assert len(result) == 2
    assert len(PdfReader(result[0]).pages) == 2
    assert 'page 2' in PdfReader(result[0]).pages[0].extract_text()
    assert 'page 1' in PdfReader(result[1]).pages[0].extract_text()


@pytest.mark.parametrize('options', [{'splitMode':'invalid'}, {'splitMode':'ranges','pages':'1-2,2-3'}, {'pages':'none'}, {'pages':'4'}])
def test_split_invalid_selection_is_rejected(tmp_path, options):
    source = source_pdf(tmp_path / 'input-0.pdf')
    with pytest.raises(InputError): process('split',[source],options,tmp_path)
    assert not list(tmp_path.glob('part-*.pdf'))


def test_page_number_position_format_and_scope(tmp_path):
    source = source_pdf(tmp_path / 'input-0.pdf', 90)
    result = process('page-numbers',[source],{'position':'tr','fontSize':18,'margin':30,'numberFormat':'fraction','editorPages':'current','editorPage':2},tmp_path)[0]
    with pymupdf.open(source) as before, pymupdf.open(result) as after:
        assert before[0].get_pixmap().samples == after[0].get_pixmap().samples
        assert before[2].get_pixmap().samples == after[2].get_pixmap().samples
        bounds = after[1].search_for('2 / 3')
        assert bounds
        visible = bounds[0] * after[1].rotation_matrix
        assert visible.x0 > after[1].rect.width * .7
        assert visible.y1 < after[1].rect.height * .2


@pytest.mark.parametrize('tool,options', [
    ('crop',{'crop':{'left':60,'right':50}}),
    ('crop',{'crop':{'left':float('nan')}}),
    ('crop',{'crop':{},'editorPages':'current','editorPage':1.5}),
    ('watermark',{'visualEditor':True,'watermark':'TEST','x':101}),
    ('page-numbers',{'position':'invalid'}),
])
def test_invalid_editor_options_do_not_produce_results(tmp_path,tool,options):
    source = source_pdf(tmp_path / 'input-0.pdf')
    with pytest.raises(InputError): process(tool,[source],options,tmp_path)
    assert not (tmp_path/'result.pdf').exists()
