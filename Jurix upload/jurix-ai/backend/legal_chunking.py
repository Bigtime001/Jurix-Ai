from legal_ingestion import (
    CONSTITUTION_PATH,
    extract_pdf_text,
    split_constitution,
    split_schedules
)

MAX_WORDS = 350
OVERLAP_WORDS = 50


def chunk_text(text):
    words = text.split()

    if len(words) <= MAX_WORDS:
        return [text]

    chunks = []
    start = 0

    while start < len(words):
        end = min(start + MAX_WORDS, len(words))

        chunks.append(" ".join(words[start:end]))

        if end == len(words):
            break

        start = end - OVERLAP_WORDS

    return chunks


def prepare_constitution_chunks():
    text = extract_pdf_text(CONSTITUTION_PATH)
    result = split_constitution(text)

    schedules = split_schedules(result["schedule_text"])

    if (
        result["missing"]
        or result["duplicates"]
        or not result["correct_order"]
        or len(schedules) != 7
        or not result["preamble"]
    ):
        raise ValueError("Constitution validation failed.")

    documents = [
        {
            "section_reference": "Preamble",
            "content": result["preamble"],
            "type": "constitutional_preamble"
        }
    ]

    documents.extend(result["sections"])
    documents.extend(schedules)

    chunks = []

    for document in documents:

        passages = chunk_text(document["content"])

        for index, passage in enumerate(passages):

            chunks.append({
                "chunk_index": len(chunks),
                "section_reference": document["section_reference"],
                "content": passage,
                "metadata": {
                    "type": document["type"],
                    "part": index + 1,
                    "total_parts": len(passages),
                    "jurisdiction": "Nigeria",
                    "document_type": "constitution"
                }
            })

    return chunks


if __name__ == "__main__":

    chunks = prepare_constitution_chunks()

    print("Total chunks:", len(chunks))

    print(
        "Largest chunk:",
        max(len(chunk["content"].split()) for chunk in chunks),
        "words"
    )

    print("\n--- SAMPLE CHUNKS ---\n")

    for chunk in chunks[:5]:
        print("Index:", chunk["chunk_index"])
        print("Reference:", chunk["section_reference"])
        print("Content:", chunk["content"][:300])
        print("-" * 50)

    print("\nChunk preparation complete.")