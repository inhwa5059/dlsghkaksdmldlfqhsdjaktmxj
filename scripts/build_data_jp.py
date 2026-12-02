#!/usr/bin/env python3
"""JLPT 일본어 단어/예문 엑셀을 난독화 DAT로 변환.

기본 사용법:
    python scripts/build_data_jp.py
    python scripts/build_data_jp.py --pretty
    python scripts/build_data_jp.py --words-input data/words_jp.xlsx

기본 입력은 data/word_jp.xlsx (없으면 data/words_jp.xlsx)와
data/example_jp.xlsx이며, 출력은 public/words_jp.dat 및
public/examples_jp.dat입니다. 입력 열은 헤더 이름으로 읽습니다.
DAT는 gzip 압축 후 반복 키 XOR로 가볍게 난독화합니다.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
WORD_INPUTS = [ROOT / "data" / "word_jp.xlsx", ROOT / "data" / "words_jp.xlsx"]
EXAMPLE_INPUT = ROOT / "data" / "example_jp.xlsx"
WORDS_OUTPUT = ROOT / "public" / "words_jp.dat"
EXAMPLES_OUTPUT = ROOT / "public" / "examples_jp.dat"
OBFUSCATION_KEY = b"iinwha-jlpt-data-v1"


def clean(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    value = unicodedata.normalize("NFC", str(value))
    value = value.replace("\u00a0", " ").replace("\u200b", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def as_id(value, row_number: int, errors: list[str]) -> int | None:
    text = clean(value)
    if re.fullmatch(r"\d+", text):
        return int(text)
    errors.append(f"  [오류] {row_number}행: 번호가 없거나 숫자가 아닙니다 ({value!r})")
    return None


def read_table(path: Path, required: list[str]):
    wb = load_workbook(path, data_only=True, read_only=True)
    ws = wb.worksheets[0]
    iterator = ws.iter_rows(values_only=True)
    try:
        header = [clean(value) for value in next(iterator)]
    except StopIteration:
        wb.close()
        raise ValueError(f"빈 시트입니다: {path}")
    missing = [column for column in required if column not in header]
    if missing:
        wb.close()
        raise ValueError(f"필수 열이 없습니다: {', '.join(missing)} (현재 헤더: {header})")
    indexes = {name: index for index, name in enumerate(header) if name}
    return wb, ws.title, indexes, iterator


def get(row, indexes, column):
    index = indexes.get(column)
    return row[index] if index is not None and index < len(row) else None


def build_words(path: Path):
    errors: list[str] = []
    wb, sheet, indexes, rows = read_table(path, ["No.", "단어", "발음", "뜻"])
    words = []
    seen = set()
    try:
        for row_number, row in enumerate(rows, start=2):
            if not any(clean(value) for value in row):
                continue
            uid = as_id(get(row, indexes, "No."), row_number, errors)
            word = clean(get(row, indexes, "단어"))
            if uid is None:
                continue
            if uid in seen:
                errors.append(f"  [오류] {row_number}행: 번호 {uid} 중복")
                continue
            seen.add(uid)
            if not word:
                errors.append(f"  [오류] {row_number}행: 단어가 비어 있습니다")
                continue
            importance = as_id(get(row, indexes, "중요도"), row_number, [])
            words.append({
                "id": uid,
                "word": word,
                "reading": clean(get(row, indexes, "발음")),
                "meaning": clean(get(row, indexes, "뜻")),
                "partOfSpeech": clean(get(row, indexes, "품사")),
                "source": clean(get(row, indexes, "출처")),
                "category": clean(get(row, indexes, "분류")),
                "importance": importance,
            })
    finally:
        wb.close()
    words.sort(key=lambda item: item["id"])
    return sheet, words, errors


def build_examples(path: Path):
    errors: list[str] = []
    wb, sheet, indexes, rows = read_table(path, ["번호", "단어", "예문", "예문 뜻"])
    examples = []
    seen = set()
    try:
        for row_number, row in enumerate(rows, start=2):
            if not any(clean(value) for value in row):
                continue
            uid = as_id(get(row, indexes, "번호"), row_number, errors)
            word = clean(get(row, indexes, "단어"))
            example = clean(get(row, indexes, "예문"))
            if uid is None:
                continue
            if uid in seen:
                errors.append(f"  [오류] {row_number}행: 번호 {uid} 중복")
                continue
            seen.add(uid)
            if not example:
                errors.append(f"  [오류] {row_number}행: 예문이 비어 있습니다")
                continue
            examples.append({
                "id": uid,
                "word": word,
                "example": example,
                "meaning": clean(get(row, indexes, "예문 뜻")),
            })
    finally:
        wb.close()
    examples.sort(key=lambda item: item["id"])
    return sheet, examples, errors


def write_dat(path: Path, records: list[dict], pretty: bool):
    body = json.dumps(records, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    version = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
    result = {"version": version, "count": len(records), "items": records}
    path.parent.mkdir(parents=True, exist_ok=True)
    if pretty:
        payload = json.dumps(result, ensure_ascii=False, indent=2).encode("utf-8")
    else:
        payload = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    packed = bytearray(gzip.compress(payload, mtime=0))
    for index in range(len(packed)):
        packed[index] ^= OBFUSCATION_KEY[index % len(OBFUSCATION_KEY)]
    path.write_bytes(packed)
    return version


def main() -> int:
    parser = argparse.ArgumentParser(description="일본어 단어/예문 엑셀 -> gzip 압축 DAT")
    parser.add_argument("--words-input", type=Path, help="단어 엑셀 (기본: data/word_jp.xlsx)")
    parser.add_argument("--examples-input", type=Path, default=EXAMPLE_INPUT, help="예문 엑셀")
    parser.add_argument("--words-output", type=Path, default=WORDS_OUTPUT, help="단어 DAT 파일")
    parser.add_argument("--examples-output", type=Path, default=EXAMPLES_OUTPUT, help="예문 DAT 파일")
    parser.add_argument("--pretty", action="store_true", help="들여쓰기 JSON 출력")
    args = parser.parse_args()

    word_input = args.words_input or next((path for path in WORD_INPUTS if path.exists()), WORD_INPUTS[0])
    for path in (word_input, args.examples_input):
        if not path.exists():
            print(f"오류: 입력 파일이 없습니다: {path}")
            return 1

    try:
        word_sheet, words, word_errors = build_words(word_input)
        example_sheet, examples, example_errors = build_examples(args.examples_input)
    except (ValueError, OSError, KeyError) as error:
        print(f"오류: {error}")
        return 1

    errors = word_errors + example_errors
    if errors:
        print("\n".join(errors))
        print(f"\n변환 실패: 오류 {len(errors)}건. JSON을 만들지 않았습니다.")
        return 1

    words_version = write_dat(args.words_output, words, args.pretty)
    examples_version = write_dat(args.examples_output, examples, args.pretty)
    print(f"완료: '{word_sheet}' -> {args.words_output} | 단어 {len(words)}개, gzip+XOR, version {words_version}")
    print(f"완료: '{example_sheet}' -> {args.examples_output} | 예문 {len(examples)}개, gzip+XOR, version {examples_version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
