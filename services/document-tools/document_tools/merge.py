"""Merge with pdfcpu, then use qpdf for readable but unsupported structures."""
from pathlib import Path
from tempfile import TemporaryDirectory
from pypdf import PdfReader
from .commands import command
from .registry import binary
from .validation import InputError, inspect_pdf


def _page_count(path):
    return len(PdfReader(path, strict=False).pages)


def merge_pdfs(inputs, output, work, password=''):
    if len(inputs) < 2:
        raise InputError('Select at least two PDF files.')
    if Path(output).resolve() in {Path(path).resolve() for path in inputs}:
        raise InputError('The merged file must be separate from the originals.')
    counts = []
    for index, source in enumerate(inputs, 1):
        try:
            counts.append(len(inspect_pdf(source, password).pages))
        except InputError as error:
            raise InputError(f'PDF {index}: {error}') from error
        except Exception as error:
            raise InputError(f'PDF {index} could not be read. Export it as a new PDF and add it again.') from error

    def verify_output():
        try:
            complete = output.is_file() and _page_count(output) == sum(counts)
        except Exception:
            complete = False
        if not complete:
            raise InputError('The merged file did not retain every input page.')

    def combine(sources, *, normalized=False):
        flags = ['--opt=false'] if normalized else []
        command('pdfcpu', ['merge', *flags, output, *sources], cwd=work)
        verify_output()

    try:
        combine(inputs)
        return 'standard'
    except InputError:
        # pdfcpu's validator is stricter than many PDF viewers. Rewriting the
        # cross-reference tables and declaring at least PDF 1.7 can make those
        # documents compatible without changing or rasterizing their pages.
        output.unlink(missing_ok=True)
    if not binary('qpdf'):
        raise InputError('These PDFs could not be combined. Try exporting fresh PDF copies and merge them again.')

    with TemporaryDirectory(prefix='merge-normalized-', dir=work) as temporary:
        normalized = []
        for index, source in enumerate(inputs, 1):
            target = Path(temporary) / f'normalized-{index}.pdf'
            try:
                # Exit 3 means warnings without errors. Only accept its output
                # if every page is still readable and accounted for.
                command('qpdf', ['--object-streams=disable', '--min-version=1.7', source, target], cwd=work, accepted=(0, 3))
                if not target.is_file() or _page_count(target) != counts[index-1]:
                    raise ValueError('Page count changed')
            except Exception as error:
                raise InputError(f'PDF {index} could not be prepared for merging. Export it as a new PDF and add it again.') from error
            normalized.append(target)
        try:
            combine(normalized, normalized=True)
            return 'normalized'
        except InputError:
            output.unlink(missing_ok=True)
        # These files have already been read successfully by qpdf. Its page
        # copier doesn't impose pdfcpu's additional annotation validation.
        # Keep the first document as the primary input (rather than --empty)
        # to retain its document-level metadata/bookmarks where supported.
        try:
            page_arguments = ['.', '1-z']
            for source in normalized[1:]:
                page_arguments.extend([source, '1-z'])
            command('qpdf', [normalized[0], '--pages', *page_arguments, '--', output], cwd=work, accepted=(0, 3))
            verify_output()
            return 'compatibility'
        except Exception as error:
            output.unlink(missing_ok=True)
            for index, source in enumerate(normalized, 1):
                try:
                    command('pdfcpu', ['validate', '--mode', 'relaxed', source], cwd=work)
                except InputError:
                    raise InputError(f'PDF {index} could be opened but could not be merged safely. Try Repair PDF on this file before merging again.') from error
            raise InputError('These PDFs could not be merged safely. Try Repair PDF on the files before merging again.') from error
