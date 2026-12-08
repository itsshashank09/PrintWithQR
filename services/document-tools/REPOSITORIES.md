# Requested engines and publication review

Reviewed against the supplied repositories on 28 October 2026. This is an engineering inventory, not a completed legal clearance. Preserve the actual licenses/notices for the pinned artifacts and their transitive/native dependencies. A Python package's top-level license alone is insufficient. Nothing in this work has been published.

| Requested repository | Local integration / review item |
| --- | --- |
| [pdfcpu/pdfcpu](https://github.com/pdfcpu/pdfcpu) | Merge and page stamps; portable release 0.16.4. Apache-2.0. Offline/config-disabled invocation. |
| [py-pdf/pypdf](https://github.com/py-pdf/pypdf) | Split, inspection; BSD-style three-clause license verified in upstream LICENSE. |
| [qpdf/qpdf](https://github.com/qpdf/qpdf) | Lossless optimization, password-authorized decrypt, and a merge compatibility fallback after pdfcpu/normalization fail. Portable release 12.4.2. Apache-2.0. |
| [ArtifexSoftware/ghostpdl](https://github.com/ArtifexSoftware/ghostpdl) | Strong compression and grayscale via Ghostscript; AGPL/commercial review needed. Not installed natively. |
| [pypdfium2-team/pypdfium2](https://github.com/pypdfium2-team/pypdfium2) | Image rendering; wrapper Apache-2.0/BSD-3-Clause, PDFium BSD-style and bundled dependency notices also apply. |
| [myollie/img2pdf](https://github.com/myollie/img2pdf) | Provided mirror last pushed in 2020. Local dependency uses maintained img2pdf distribution, not that exact checkout; review LGPL notices/version provenance. |
| [ArtifexSoftware/pdf2docx](https://github.com/ArtifexSoftware/pdf2docx) | Editable DOCX tested. Project itself currently MIT and no longer maintained by Artifex; PyMuPDF dependency has separate AGPL/commercial terms. |
| [gotenberg/gotenberg](https://github.com/gotenberg/gotenberg) | Word conversion via official isolated sidecar; MIT project, included engines/fonts have separate terms. Docker test pending. |
| [MatthiasValvekens/pyHanko](https://github.com/MatthiasValvekens/pyHanko) | PKCS#12 cryptographic signatures; MIT. Synthetic signature integrity verified, no trust identity claimed. |
| [ocrmypdf/OCRmyPDF](https://github.com/ocrmypdf/OCRmyPDF) | OCR adapter; MPL-2.0 project, Ghostscript/Tesseract/native terms separate. Runtime test pending. |
| [pikepdf/pikepdf](https://github.com/pikepdf/pikepdf) | Encrypt/repair; MPL-2.0. Also supplies PDF Arranger's reorder backend. |
| [Hopding/pdf-lib](https://github.com/Hopding/pdf-lib) | Selected-page rotation via pdf-lib 1.17.1; MIT. |
| [torakiki/pdfsam](https://github.com/torakiki/pdfsam) | AGPL-3.0. Desktop UI is not embedded: original bridge uses Sejda 6.0.0.M7, matching inspected PDFsam POM. Java 25 compilation/test pending. Review Sejda/transitive terms too. |
| [abarker/pdfCropMargins](https://github.com/abarker/pdfCropMargins) | Automatic margin crop; upstream LICENSE says GPL-3.0-or-later except bundled PySimpleGUI v4 under LGPL. Native transitive engine review also applies. |
| [camelot-dev/camelot](https://github.com/camelot-dev/camelot) | Editable table extraction tested; MIT project, optional model/OCR terms separate. |
| [LibreOffice/core](https://github.com/LibreOffice/core) | XLS/XLSX rendering through headless LibreOffice. Multi-license source/dependency notices require review for the exact distributed packages; do not rely on the repository's single GitHub license badge. Runtime test pending. |
| [guberm/pdf-toolkit](https://github.com/guberm/pdf-toolkit) | Exact `watermark_pdf.py` blob `2c10ec7a0a156e5dca27d3abcbf312ad40c79eb2` locally tested unmodified. **No detected license: resolve permission before redistribution/publication.** Stored under ignored vendor directory. |
| [ArtifexSoftware/mupdf](https://github.com/ArtifexSoftware/mupdf) | Flatten via MuPDF's bake operation exposed by PyMuPDF; verified widgets flattened. AGPL/commercial review. |
| [pymupdf/PyMuPDF](https://github.com/pymupdf/PyMuPDF) | Permanent text redaction; also transitive conversion backend. AGPL/commercial review. |
| [pdfminer/pdfminer.six](https://github.com/pdfminer/pdfminer.six) | PDF-to-text tested; MIT. |
| [0proof1/editable-slides](https://github.com/0proof1/editable-slides) | Pinned commit `d6c4feb36b2abd6f5eee11cc812e6e71dc171d37`; local deterministic editable PPTX reconstruction tested. Apache-2.0 itself, PyMuPDF dependency reviewed separately. Windows sanitize workaround uses a separate output path; no upstream file changed. |
| [jodconverter/jodconverter](https://github.com/jodconverter/jodconverter) | PPT/PPTX rendering through original Java bridge plus LibreOffice. Apache-2.0 project; Java compilation/runtime test pending. |
| [Kozea/WeasyPrint](https://github.com/Kozea/WeasyPrint) | HTML-to-PDF adapter, blocked external/file resource fetcher. BSD-3-Clause project plus native/font notices. Linux runtime test pending. |
| [coolwanglu/pdf2htmlEX](https://github.com/coolwanglu/pdf2htmlEX) | Original repository archived; README says GPLv3+ with some relaxed resource licenses. Binary/build compatibility unresolved. **Unavailable; no alternate converter silently substituted.** |
| [pdfarranger/pdfarranger](https://github.com/pdfarranger/pdfarranger) | GPL-3.0 GTK frontend, explicitly documents pikepdf as its backend. Uses that backend headlessly for reorder, not an embedded desktop application. |
| [py-pdf/fpdf2](https://github.com/py-pdf/fpdf2) | Text-to-PDF tested; LGPL-3.0. Fonts and script coverage require separate validation. |
| [vslavik/diff-pdf](https://github.com/vslavik/diff-pdf) | Visual comparison; portable 0.5.3 tested. GPL-2.0 and native dependency notices. Linux build test pending. |
| [pdftl/pdftl](https://github.com/pdftl/pdftl) | Bates stamps tested; MPL-2.0 project with transitive engine notices. |

## Release decisions still required

1. Resolve Artifex/AGPL use and applicable source/network/distribution obligations for the final architecture, or obtain appropriate commercial terms. A separate container does not itself settle licensing.
2. Resolve the watermark source's missing license. Do not make that repository public or redistribute its code without permission.
3. Decide how to handle archived PDF-to-HTML dependencies and whether the old img2pdf mirror must be used literally. Prefer an explicitly approved maintained source rather than implying an undocumented substitution.
4. Produce a complete dependency/license manifest for the final Linux image, retain notices/fonts' terms, scan its exact package versions, and run all engine/security tests before publication.

No commercial license has been purchased, no website source has been published to satisfy a license, and no paid service has been configured.
