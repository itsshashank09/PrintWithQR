from pathlib import Path
import pikepdf
import pytest
from pypdf import PdfReader
from document_tools.commands import command
from document_tools.engines import process
from document_tools.registry import capabilities
from document_tools.validation import InputError
from test_engines import sample


def annotation_pdf(source, destination, state='Marked'):
    """Readable pages with a 1.4 annotation in a file declaring 1.3."""
    with pikepdf.open(source) as document:
        annotation = document.make_indirect(pikepdf.Dictionary(
            Type=pikepdf.Name.Annot, Subtype=pikepdf.Name.Text,
            Rect=pikepdf.Array([10,10,50,50]), Contents=pikepdf.String('Synthetic note'),
            State=pikepdf.String(state), StateModel=pikepdf.String('Marked')))
        annotations = document.pages[0].obj.get('/Annots', pikepdf.Array())
        annotations.append(annotation)
        document.pages[0].obj['/Annots'] = annotations
        document.save(destination, force_version='1.3')
    return destination


@pytest.fixture(autouse=True)
def required_engines():
    if not capabilities()['merge']['available'] or not capabilities()['unlock']['available']:
        pytest.skip('pdfcpu and qpdf runtimes are required.')


def test_real_pdfcpu_failure_is_recovered_without_altering_originals(tmp_path):
    first = sample(tmp_path / 'first.pdf', 1)
    second = annotation_pdf(sample(tmp_path / 'second-base.pdf', 2), tmp_path / 'second.pdf')
    originals = [path.read_bytes() for path in (first, second)]
    # Reproduce the old code's real native failure, without mocking the engine.
    with pytest.raises(InputError):
        command('pdfcpu', ['merge', tmp_path / 'old.pdf', first, second], cwd=tmp_path)
    output = process('merge', [first, second], {}, tmp_path)[0]
    document = PdfReader(output)
    assert len(document.pages) == 3
    assert 'page 1' in document.pages[0].extract_text()
    assert 'page 2' in document.pages[2].extract_text()
    assert document.pages[1]['/Annots'][0].get_object()['/Contents'] == 'Synthetic note'
    import pymupdf
    # Independently render every page to confirm normalization didn't change
    # the visible print content, including the annotation appearance.
    with pymupdf.open(output) as merged:
        page_index = 0
        for source in (first, second):
            with pymupdf.open(source) as original:
                for page in original:
                    before = page.get_pixmap(matrix=pymupdf.Matrix(.5,.5))
                    after = merged[page_index].get_pixmap(matrix=pymupdf.Matrix(.5,.5))
                    assert (before.width, before.height, before.samples) == (after.width, after.height, after.samples)
                    page_index += 1
    assert [path.read_bytes() for path in (first, second)] == originals
    assert not list(tmp_path.glob('merge-normalized-*'))


def test_unreadable_pdf_error_identifies_position_without_exposing_names(tmp_path):
    first = sample(tmp_path / 'first.pdf', 1)
    second = tmp_path / 'private-test-name.pdf'; second.write_bytes(b'%PDF-1.7\nnot a document')
    with pytest.raises(InputError, match='PDF 2 could not be read') as error:
        process('merge', [first, second], {}, tmp_path)
    assert second.name not in str(error.value)
    assert not (tmp_path / 'result.pdf').exists()


def test_unsupported_annotation_is_merged_with_qpdf_and_keeps_page_content(tmp_path):
    import pymupdf
    from document_tools.merge import merge_pdfs
    first = sample(tmp_path / 'first.pdf', 1)
    second = annotation_pdf(first, tmp_path / 'unsupported.pdf', state='invalid')
    originals = [source.read_bytes() for source in (first,second)]
    output = tmp_path / 'result.pdf'
    assert merge_pdfs([first, second], output, tmp_path) == 'compatibility'
    document = PdfReader(output)
    assert len(document.pages) == 2
    assert all('synthetic page 1' in page.extract_text() for page in document.pages)
    assert document.pages[1]['/Annots'][0].get_object()['/Contents'] == 'Synthetic note'
    with pymupdf.open(output) as merged:
        for index, source in enumerate((first, second)):
            with pymupdf.open(source) as original:
                assert original[0].get_pixmap().samples == merged[index].get_pixmap().samples
    assert [source.read_bytes() for source in (first,second)] == originals
    assert not list(tmp_path.glob('merge-normalized-*'))


def test_failed_compatibility_merge_cannot_return_partial_output(tmp_path, monkeypatch):
    import document_tools.merge as merger
    first = sample(tmp_path / 'first.pdf', 1)
    second = annotation_pdf(first, tmp_path / 'unsupported.pdf', state='invalid')
    original_command = merger.command
    def fail_page_copy(name, arguments, **kwargs):
        if name == 'qpdf' and '--pages' in arguments:
            (tmp_path / 'result.pdf').write_bytes(b'%PDF-1.7\npartial')
            raise InputError('Synthetic command failure')
        return original_command(name, arguments, **kwargs)
    monkeypatch.setattr(merger, 'command', fail_page_copy)
    with pytest.raises(InputError, match='PDF 2 could be opened but could not be merged safely'):
        process('merge', [first, second], {}, tmp_path)
    assert not (tmp_path / 'result.pdf').exists()
    assert not list(tmp_path.glob('merge-normalized-*'))


def test_compatibility_merge_preserves_rotated_pages_and_visible_form_values(tmp_path):
    import pymupdf
    from document_tools.merge import merge_pdfs
    first = sample(tmp_path / 'first.pdf', 1)
    form_path = tmp_path / 'form.pdf'
    with pymupdf.open(first) as document:
        widget = pymupdf.Widget(); widget.field_name = 'shop'; widget.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
        widget.rect = pymupdf.Rect(50,40,260,80); widget.field_value = 'Synthetic shop value'
        document[0].add_widget(widget)
        document[0].set_rotation(90)
        document.save(form_path)
    second = annotation_pdf(form_path, tmp_path / 'unsupported-form.pdf', state='invalid')
    output = tmp_path / 'result.pdf'
    assert merge_pdfs([first, second], output, tmp_path) == 'compatibility'
    with pymupdf.open(second) as original, pymupdf.open(output) as merged:
        assert merged[1].rotation == original[0].rotation == 90
        assert merged[1].rect == original[0].rect
        # Check values and appearance without depending on how this renderer
        # includes widgets in ordinary page text extraction.
        assert any(widget.field_value == 'Synthetic shop value' for widget in original[0].widgets())
        assert any(widget.field_value == 'Synthetic shop value' for widget in merged[1].widgets())
        assert original[0].get_pixmap().samples == merged[1].get_pixmap().samples


def test_same_path_cannot_overwrite_an_original(tmp_path):
    from document_tools.merge import merge_pdfs
    first = sample(tmp_path / 'first.pdf', 1)
    second = sample(tmp_path / 'second.pdf', 1)
    original = first.read_bytes()
    with pytest.raises(InputError, match='separate from the originals'):
        merge_pdfs([first, second], first, tmp_path)
    assert first.read_bytes() == original
