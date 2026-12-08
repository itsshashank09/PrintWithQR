# PrintWithQR document tools — local integration

This service connects the existing `prototypes/dashboard-toolkit` React page to real document engines. It is separate from the production upload/payment/dashboard APIs, Supabase, and the paused WhatsApp integration.

**Release status:** local development only. Do not deploy this prototype over the production frontend. The user requested local tests and a licensing review before publication. Hosted mode refuses to start without a sandbox image, a server-only key, and an explicit completed-review flag. Those checks are prerequisites, not a claim that production integration is finished.

## Current verification

On Windows, 23 of the 31 tool actions have produced verified synthetic results. The initial engine and API suite passed 25 tests. A separate HTTP test exercised the actual frontend client → Vite proxy → local API → Python worker → PDF download → deletion. UI interaction tests run in Happy DOM; no browser is opened.

Office conversion, OCR, grayscale, PDFsam extraction, Linux HTML rendering, and the Docker sandbox still require the Linux engine to run. WSL's MSI installation failed because C: ran out of disk space. At the user's request, Docker Desktop was then uninstalled with its official uninstaller; do not resume that local setup. The original archived `coolwanglu/pdf2htmlEX` is also not installed; that action stays visibly unavailable instead of silently using another engine.

The current working preview is local at `http://127.0.0.1:4173`: 23 verified actions use the native Python service without Docker. The existing hosted Vercel preview remains an earlier interface/demo. It is not connected to the real conversion engines. A full hosted preview needs cloud backend integration, testing and license review; no paid service has been configured.

Run the capabilities endpoint to get the current machine's actual readiness. Stronger compression is separately disabled when Ghostscript is absent. Do not infer runtime availability from a button's presence.

### Visual editors — 29 October 2026

The local toolkit now previews PDFs on-device using a lazy-loaded PDF.js renderer and locally served worker, fonts, character maps and WASM assets. Split PDF shows selectable pages, a per-result plan, individual page / combined selection / comma-separated range modes, and individual result download buttons. The additional download buttons avoid relying on a browser permitting several automatic downloads.

Crop uses a draggable keep rectangle and percentage edge trims. The editor maps displayed CropBox coordinates, including 90/180/270-degree rotations and nonzero origins, back to the original page. Manual rectangle cropping uses pypdf; the original pdfCropMargins automatic path remains available to existing API callers. Cropping hides content outside the viewbox; it is not redaction.

The watermark editor extends the requested upstream's ReportLab/page-merge approach with actual page geometry, position, size, angle, opacity, and all-page/current-page scope. The unchanged upstream adapter remains the legacy path. The visual editor currently uses Helvetica and accepts Latin characters; unsupported text fails with an explanation. Add Page Numbers retains pdfcpu with six anchor positions, three formats, size, edge spacing and scope controls. Layout previews are guides; generated results should be checked before printing.

At the user's explicit request, Flatten and Organize / Reorder remain marked **Coming soon!!** in the toolkit even when those engines are installed. Dialogs ignore backdrop clicks and Escape; their X dismisses them. Cancel processing stops a job without closing the dialog. The requested static **Secure Processing 100%** card is a display label, not measured telemetry.

Verification: 19 additional native editor tests cover rotated crop geometry, watermark placement, scope, split range order and invalid selections. The real-client HTTP test also covers all four editors and individual downloads. A native-canvas test runs the actual PDF.js preview renderer without opening a browser. UI tests use an injected synthetic-page adapter in Happy DOM; they do not claim browser layout verification.

## Local development

Python dependencies are locked in `requirements.lock`. The isolated environment is `.venv/`. Portable Windows pdfcpu, qpdf, and diff-pdf are installed under ignored `bin/`, with SHA-256 release verification recorded in `bin/provenance.json`. No global PATH changes are needed.

From this directory:

```powershell
uv venv .venv
uv pip install --python .venv/Scripts/python.exe -r requirements.lock
.venv/Scripts/python.exe scripts/setup_native.py
.venv/Scripts/python.exe -m uvicorn document_tools.api:app --host 127.0.0.1 --port 8765 --no-access-log
```

The existing Vite dev server runs on `http://127.0.0.1:4173` and proxies `/api/document-tools` to the loopback processor. The page itself never receives a service key. Sessions and job capabilities are temporary; refreshing the page does not persist confidential access tokens in browser storage.

The exact upstream watermark module is locally available in ignored `vendor/pdf-toolkit/`. Its repository has no detected license; obtain permission or approve a replacement before redistribution. The file is not included in Git. See `REPOSITORIES.md` for provenance and review items.

## Original Docker pack (unverified; local setup discontinued by user)

The recipe below is retained for engineering reference and possible remote builds. It is not an instruction to reinstall Docker on this PC. The user now prefers preview testing. Vercel's Container Runtime can build a Dockerfile remotely, but the current in-memory broker and bind-mounted worker model must be adapted for that platform's stateless execution before deployment.

After WSL is updated and Docker Desktop reports Engine running:

```powershell
docker build -t printwithqr-document-tools:local .
docker pull gotenberg/gotenberg:8
$env:PWQR_SANDBOX_IMAGE = 'printwithqr-document-tools:local'
.venv/Scripts/python.exe -m uvicorn document_tools.api:app --host 127.0.0.1 --port 8765 --no-access-log
```

These commands build a local image and pull an official local dependency; they do not publish or buy hosting. The image includes the requested native runtimes and original headless Java adapters for Sejda (PDFsam's backend) and JODConverter. The recipe must be built and its tests run before those tools can be called verified. `pdf2htmlEX` remains a separate unresolved archived dependency.

Jobs normally run with no network, a read-only container filesystem, no added capabilities, resource limits, and only their own job directory mounted. Word conversion uses a per-job Gotenberg sidecar on a private internal network, with no published ports. The host broker key and other website secrets are not passed to parsers. Container cleanup is scoped to generated job names. This is an implemented design awaiting real Docker tests.

## API and privacy boundaries

- Local mode binds to loopback and checks Host, Origin, and an HTTP-only SameSite=Strict session cookie. Hosted mode uses a server-only bearer key and still requires each job's separate capability. A future authenticated website API must authorize each user/job; do not expose a shared server key to the browser.
- Every job gets an unpredictable ID and a separate capability hash. The browser sends the capability in `X-Job-Token`, never in a URL or localStorage.
- File metadata is bounded, names cannot contain path separators, and uploads are streamed. The limit is **25 files / 50 MiB total**. PDFs have a 300-page limit; selected images are bounded to 40 megapixels; Office expanded content and output sizes are bounded.
- Upload signature checks happen in the broker. Full document/image parsing happens in the worker. Native mode is for trusted synthetic local testing; use and verify Docker isolation before processing other people's documents.
- Processing is serial, with bounded job count, engine timeouts, cancellation, per-job authorization, no-store downloads, and explicit result deletion. Input documents and signing certificates are removed after processing. Outputs expire one hour after job creation, even if unused. A restart removes orphaned job directories.
- Passwords travel in the local request body / worker stdin; they are not command-line arguments or logs. Cryptographic signing requires the user's own PKCS#12 certificate; the application does not issue a trusted identity or bypass certificate passwords.
- Output files are download attachments, not inline HTML execution. This service does not guarantee removal of arbitrary active content from documents.

## Functional limits to retain in the product

- PDF-to-DOCX/PPTX/table extraction depends on the input layout; editable output has been verified on synthetic text/table fixtures, not every possible document. Scanned-table model/OCR integration is not included in Camelot mode.
- Redaction permanently removes matching text. Region selection for image-only scans is not implemented. Do not imply that typing a phrase redacts an entire scanned document.
- Lossless optimization cannot promise that every input becomes smaller. Stronger compression may reduce detail; no generic Output quality selector is added.
- PDF Arranger is a GTK frontend, so reordering uses its documented pikepdf backend. PDFsam extraction uses its Sejda engine through a small original Java bridge. These are recorded accurately in the registry/repository notes.
- Merge uses pdfcpu first, then retries on qpdf-normalized temporary copies. If pdfcpu still rejects readable structures, qpdf assembles the pages directly. Originals stay untouched, and an independent parser verifies the combined page count. Regression tests check text, annotations, rotated pages, visible form values and pixel-identical rendering. Compatibility mode may differ for advanced interactive forms/bookmarks; review the pages before printing. This fallback is local and does not make the hosted conversion backend available.
- The provided img2pdf GitHub mirror is old; the local pack currently uses the maintained `img2pdf` Python distribution. An exact mirror checkout is not claimed.
- Production still needs the chosen hosting plan, user authentication integration, per-user limits, durable job ownership/queue/restart handling, storage quotas, operational monitoring, dependency/security review, and the user's licensing decision. No paid infrastructure or Supabase changes have been created.

## Tests

```powershell
.venv/Scripts/python.exe -m pytest tests -q
```

From the toolkit directory:

```powershell
node tests/run-interactions.mjs
node tests/client-http.test.mjs
npm run build
npm run test:sites
```

The HTTP test needs the two local servers running and the generated `tmp/document-tools-http-input.pdf` fixture. Tests use generated documents and certificates only. They must not inspect customer uploads.
