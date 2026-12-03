import pymupdf
from pathlib import Path

file_path = (
    Path(__file__).resolve().parent
    / "legal_data"
    / "constitution"
    / "constitution_1999.pdf"
)

with pymupdf.open(file_path) as document:
    for page in document:
        if "De-registration of political party" in page.get_text():

            if page.number < 22:
                continue

            print("PDF page:", page.number + 1)
            print("Page dimensions:", page.rect)

            for block in page.get_text("blocks"):
                x0, y0, x1, y1, text = block[:5]

                print(
                    f"\nCoordinates: "
                    f"{x0:.1f}, {y0:.1f}, "
                    f"{x1:.1f}, {y1:.1f}"
                )

                print(text[:400])

            break