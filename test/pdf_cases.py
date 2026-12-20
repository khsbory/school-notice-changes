"""Small offline fixtures using PDF's standard Korean CID font and CMap."""


def korean_pdf(pages):
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R"
        b" /OpenAction << /S /URI /URI (https://example.invalid/pdf-action) >> >>",
        b"",
        b"<< /Type /Font /Subtype /Type0 /BaseFont /HYSMyeongJo-Medium"
        b" /Encoding /UniKS-UCS2-H /DescendantFonts [4 0 R] >>",
        b"<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HYSMyeongJo-Medium"
        b" /CIDSystemInfo << /Registry (Adobe) /Ordering (Korea1) /Supplement 1 >>"
        b" /FontDescriptor 5 0 R /DW 1000 >>",
        b"<< /Type /FontDescriptor /FontName /HYSMyeongJo-Medium /Flags 6"
        b" /FontBBox [0 -150 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -150"
        b" /CapHeight 700 /StemV 80 >>",
    ]
    page_ids = []
    for lines in pages:
        page_id = len(objects) + 1
        page_ids.append(f"{page_id} 0 R")
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]"
            f" /Resources << /Font << /F1 3 0 R >> >> /Contents {page_id + 1} 0 R >>".encode()
        )
        # Tuples lay out one row of separate cells and draw a table grid around it.
        commands = []
        for row, line in enumerate(lines):
            y = 785 - row * 28
            cells = line if isinstance(line, tuple) else (line,)
            for column, cell in enumerate(cells):
                x = 50 + column * 144
                if isinstance(line, tuple):
                    commands.append(f"{x - 5} {y - 8} 144 28 re S")
                encoded = cell.encode("utf-16-be").hex()
                commands.append(f"BT /F1 13 Tf {x} {y} Td <{encoded}> Tj ET")
        stream = "\n".join(commands).encode()
        objects.append(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")
    objects[1] = f"<< /Type /Pages /Count {len(page_ids)} /Kids [{' '.join(page_ids)}] >>".encode()
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, data in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf.extend(f"{number} 0 obj\n".encode() + data + b"\nendobj\n")
    xref = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        pdf.extend(f"{offset:010} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


CASES = [
    (
        "paragraph",
        [["2학년 1반은 강당에서 모입니다."]],
        [["2학년 1반은 체육관에서 모입니다."]],
        "2학년 1반은 강당에서 모입니다.",
        "2학년 1반은 체육관에서 모입니다.",
    ),
    (
        "heading and table",
        [["[2학년 1반 준비물]", ("준비물", "수량"), ("공책", "2권")]],
        [["[2학년 1반 준비물]", ("준비물", "수량"), ("공책", "3권")]],
        "[2학년 1반 준비물]\n준비물 수량\n공책 2권",
        "[2학년 1반 준비물]\n준비물 수량\n공책 3권",
    ),
    (
        "multiple pages",
        [["[독서 행사]", "2학년은 책을 읽습니다."], ["비가 오면 강당에서 모입니다."]],
        [["[독서 행사]", "2학년은 책을 읽습니다."], ["비가 오면 도서관에서 모입니다."]],
        "[독서 행사]\n2학년은 책을 읽습니다.\n\n비가 오면 강당에서 모입니다.",
        "[독서 행사]\n2학년은 책을 읽습니다.\n\n비가 오면 도서관에서 모입니다.",
    ),
]
