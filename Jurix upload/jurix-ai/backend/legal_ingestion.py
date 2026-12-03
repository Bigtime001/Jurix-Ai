import re
import unicodedata
from pathlib import Path

import pymupdf

BASE_DIR = Path(__file__).resolve().parent
LEGAL_DATA_DIR = BASE_DIR / "legal_data"

CONSTITUTION_PATH = (
    LEGAL_DATA_DIR
    / "constitution"
    / "constitution_1999.pdf"
)

EXPECTED_SECTIONS = [
    str(number) for number in range(1, 321)
] + [
    "16A", "225A", "254A", "254B",
    "254C", "254D", "254E", "254F"
]

SCHEDULE_NAMES = [
    "First", "Second", "Third", "Fourth",
    "Fifth", "Sixth", "Seventh"
]


def clean_text(text):
    text = unicodedata.normalize("NFKC", text)

    text = text.replace("\u00ad", "")
    text = text.replace("\u200b", "")
    text = text.replace("\ufeff", "")

    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


def extract_pdf_text(file_path, start_page=23):
    pages = []
    in_schedules = False

    if not file_path.exists():
        raise FileNotFoundError(file_path)

    with pymupdf.open(file_path) as document:

        for page in document[start_page - 1:]:

            page_number = page.number + 1
            width = page.rect.width
            height = page.rect.height

            # Remove footer while retaining page body
            body = pymupdf.Rect(
                0, 0, width, height - 25
            )

            full_text = page.get_text(
                "text",
                clip=body,
                sort=True
            )

            # Schedules may contain wider tables
            if re.search(
                r"(?im)^\s*FIRST\s+SCHEDULE\s*$",
                full_text
            ):
                in_schedules = True

            if in_schedules:
                text = full_text

            else:
                # Alternating page margins
                if page_number % 2 == 1:
                    clip = pymupdf.Rect(
                        45, 0, 393, height - 25
                    )
                else:
                    clip = pymupdf.Rect(
                        width - 393,
                        0,
                        width - 45,
                        height - 25
                    )

                text = page.get_text(
                    "text",
                    clip=clip,
                    sort=True
                )

            pages.append(clean_text(text))

    return "\n\n".join(pages)


def section_sort_key(number):
    match = re.fullmatch(
        r"(\d+)([A-Z]?)", number
    )

    return int(match.group(1)), match.group(2)


def split_constitution(text):

    schedule_pattern = re.compile(
        r"(?im)^[ \t]*FIRST[ \t]+SCHEDULE[ \t]*$"
    )

    boundary = schedule_pattern.search(text)

    if not boundary:
        raise ValueError(
            "First Schedule could not be located."
        )

    main_text = text[:boundary.start()]
    schedule_text = text[boundary.start():]

    main_text = re.sub(
        r"(?im)^[ \t]*SCHEDULES[ \t]*$",
        "",
        main_text
    )

    section_pattern = re.compile(
        r"(?m)^[ \t]*(\d{1,3}[A-Z]?)"
        r"[ \t]*\.[ \t]*(?:\n[ \t]*)?"
        r"(?=\S)"
    )

    matches = [
        match
        for match in section_pattern.finditer(main_text)
        if match.group(1) in EXPECTED_SECTIONS
    ]

    sections = []
    seen = set()
    duplicates = []

    for index, match in enumerate(matches):

        number = match.group(1)

        start = match.start()

        end = (
            matches[index + 1].start()
            if index + 1 < len(matches)
            else len(main_text)
        )

        content = main_text[start:end].strip()

        if number in seen:
            duplicates.append(number)

        seen.add(number)

        sections.append({
            "section_number": number,
            "section_reference": f"Section {number}",
            "content": content,
            "type": "constitutional_section"
        })

    missing = sorted(
        set(EXPECTED_SECTIONS) - seen,
        key=section_sort_key
    )

    preamble = (
        main_text[:matches[0].start()].strip()
        if matches else ""
    )

    actual_order = [
        section["section_number"]
        for section in sections
    ]

    correct_order = (
        actual_order == sorted(
            actual_order,
            key=section_sort_key
        )
    )

    return {
        "preamble": preamble,
        "sections": sections,
        "schedule_text": schedule_text,
        "missing": missing,
        "duplicates": duplicates,
        "correct_order": correct_order
    }


def split_schedules(text):

    pattern = re.compile(
        r"(?im)^[ \t]*"
        r"(FIRST|SECOND|THIRD|FOURTH|FIFTH|"
        r"SIXTH|SEVENTH)"
        r"[ \t]+SCHEDULE[ \t]*$"
    )

    matches = list(pattern.finditer(text))
    schedules = []

    for index, match in enumerate(matches):

        start = match.start()

        end = (
            matches[index + 1].start()
            if index + 1 < len(matches)
            else len(text)
        )

        schedules.append({
            "section_reference": (
                f"{match.group(1).title()} Schedule"
            ),
            "content": text[start:end].strip(),
            "type": "constitutional_schedule"
        })

    return schedules


def diagnose_missing_sections(text, missing):

    for number in missing:

        print(f"\nLooking for Section {number}")

        pattern = re.compile(
            rf"(?<!\w){re.escape(number)}\s*\."
        )

        for match in list(pattern.finditer(text))[:3]:

            start = max(0, match.start() - 50)
            end = match.end() + 200

            print(repr(text[start:end]))


if __name__ == "__main__":

    print("Extracting Constitution...\n")

    text = extract_pdf_text(CONSTITUTION_PATH)

    result = split_constitution(text)

    sections = result["sections"]

    schedules = split_schedules(
        result["schedule_text"]
    )

    print("--- EXTRACTION SUMMARY ---")

    print("Characters extracted:", len(text))
    print("Expected sections:", len(EXPECTED_SECTIONS))
    print("Sections detected:", len(sections))
    print("Schedules detected:", len(schedules))

    print(
        "Preamble detected:",
        bool(result["preamble"])
    )

    print(
        "Missing sections:",
        result["missing"] or "None"
    )

    print(
        "Duplicate sections:",
        result["duplicates"] or "None"
    )

    print(
        "Correct section order:",
        result["correct_order"]
    )

    print("\n--- DETECTED SCHEDULES ---\n")

    for schedule in schedules:

        print(
            schedule["section_reference"],
            "| Characters:",
            len(schedule["content"])
        )

    print("\n--- SAMPLE SECTIONS ---\n")

    sample_numbers = [
        "1", "36", "76", "116", "132",
        "138", "145", "225A", "254A",
        "285", "312", "320"
    ]

    for section in sections:

        if section["section_number"] in sample_numbers:

            print(section["section_reference"])
            print(section["content"][:600])
            print("-" * 60)

    expected_schedules = [
        f"{name} Schedule"
        for name in SCHEDULE_NAMES
    ]

    actual_schedules = [
        schedule["section_reference"]
        for schedule in schedules
    ]

    print("\n--- VALIDATION ---\n")

    if (
        not result["missing"]
        and not result["duplicates"]
        and result["correct_order"]
        and actual_schedules == expected_schedules
        and result["preamble"]
    ):

        print("STRUCTURAL VALIDATION PASSED")

    else:

        print("VALIDATION FAILED")
        print("Do not generate embeddings yet.")

        diagnose_missing_sections(
            text,
            result["missing"]
        )