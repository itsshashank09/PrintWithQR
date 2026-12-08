# Local test image. Publishing remains blocked on the user's license review.
FROM maven:3.9-eclipse-temurin-25 AS java-bridges
WORKDIR /build
COPY java/pom.xml ./
COPY java/src ./src
RUN mvn --batch-mode --no-transfer-progress package -DskipTests

FROM python:3.13-slim-trixie
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOME=/tmp XDG_CACHE_HOME=/tmp/cache
RUN apt-get update && apt-get install -y --no-install-recommends \
    qpdf ghostscript tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin tesseract-ocr-kan \
    libreoffice-writer libreoffice-calc libreoffice-impress \
    libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b fonts-dejavu-core fonts-noto-core \
    nodejs npm git ca-certificates curl xz-utils \
    build-essential autoconf automake pkg-config libwxgtk3.2-dev libpoppler-glib-dev \
    && rm -rf /var/lib/apt/lists/*
COPY --from=java-bridges /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk PATH="/opt/java/openjdk/bin:${PATH}"
COPY --from=java-bridges /build/target/classes /opt/bridges/classes
COPY --from=java-bridges /build/target/dependency /opt/bridges/lib
RUN printf '#!/bin/sh\nexec java -Xmx512m -cp "/opt/bridges/classes:/opt/bridges/lib/*" in.printwithqr.PdfExtract "$@"\n' > /usr/local/bin/pdfsam \
    && printf '#!/bin/sh\nexec java -Xmx512m -cp "/opt/bridges/classes:/opt/bridges/lib/*" in.printwithqr.OfficeConvert "$@"\n' > /usr/local/bin/jodconverter \
    && chmod 755 /usr/local/bin/pdfsam /usr/local/bin/jodconverter
WORKDIR /opt/document-tools
COPY requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock
COPY js ./js
RUN cd js && npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY document_tools ./document_tools
# pdfcpu's release executable is installed by the checksum-verifying setup step below.
COPY scripts/setup_linux.py ./scripts/setup_linux.py
RUN python scripts/setup_linux.py
COPY vendor/pdf-toolkit/watermark_pdf.py ./vendor/pdf-toolkit/watermark_pdf.py
RUN git clone --depth=1 --branch=v0.5.3 https://github.com/vslavik/diff-pdf /tmp/diff-pdf \
    && cd /tmp/diff-pdf && ./bootstrap && ./configure && make -j2 && make install
RUN useradd --uid 10001 --create-home processor
USER processor
ENTRYPOINT ["python", "-m", "document_tools.worker"]
CMD ["/job"]
