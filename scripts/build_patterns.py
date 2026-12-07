"""data/Pattern.xlsx -> public/patterns.json

엑셀 형식(1행은 머리글): No. | 문형 | 뜻 | 예시 | 예시 번역 | 분류
- 행 순서대로 문형 id가 정해지므로, 새 문형은 항상 맨 아래에 추가하세요.
- 문형 퀴즈 2(빈칸 맞추기)를 위해 예시 안에서 문형이 쓰인 위치(spans)를 계산해 함께 저장한다.
  찾지 못한 문형은 spans 가 null 이 되어 퀴즈 2에서만 제외된다(문형 학습·퀴즈 1에는 그대로 나온다).
사용: python scripts/build_patterns.py
"""
import itertools, json, re, sys
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parent.parent
src, dst = root / 'data' / 'Pattern.xlsx', root / 'public' / 'patterns.json'

# 예시에서 활용된 형태가 문형 표기와 달라 자동으로 못 찾는 문형 -> 예시 안의 실제 형태(순서대로 빈칸 처리, 'A|B'는 둘 중 예시에 있는 것)
OVERRIDES = {
    '～きる': ['きっ'], '～てならない': ['でならない'], '～に欠(か)かせない': ['欠かせない'],
    '～抜(ぬ)く': ['抜い'], '～のだ': ['のです|のだ'], '～くていらっしゃる': ['でいらっしゃい'],
    'あがる': ['上がり|あがっ'], '伺(うかが)う': ['伺い'], 'うけたまわる': ['承り'], 'おる': ['おり'],
    '～とおらず': ['ておらず'], '頂戴(ちょうだい)する / 頂戴(ちょうだい)いたす': ['頂戴し'],
    '拝見(はいけん)する': ['拝見し'], '拝借(はいしゃく)する': ['拝借し'], '申(もう)す': ['申し'],
    '～直(なお)す': ['直し'], '～てやる': ['やっ'],
}


def normalize(text):
    text = str(text if text is not None else '').replace('（', '(').replace('）', ')').replace('~', '～').replace('　', ' ')
    text = re.sub(r'\s+', ' ', text).strip()
    return re.sub(r'^/\s*', '', text)


def variants(part):
    """괄호 안 글자(읽기·생략 가능한 글자)를 넣은 경우와 뺀 경우를 모두 만든다."""
    pieces = re.split(r'(\([^)]*\))', part)
    options = [['', p[1:-1]] if p.startswith('(') and p.endswith(')') else [p] for p in pieces]
    return {''.join(c) for c in itertools.product(*options) if ''.join(c)}


def forms(part):
    """문형 한 조각이 예시에서 쓰일 수 있는 형태들(긴 것부터). 끝 글자가 활용되는 경우도 포함한다."""
    out = set()
    for v in variants(part):
        out.add(v)
        if v.endswith('する') and len(v) >= 2:
            out.add(v[:-2] + 'し')
        if len(v) >= 3:
            out.add(v[:-1])
    return sorted(out, key=len, reverse=True)


def find(parts, example):
    spans, pos = [], 0
    for part in parts:
        hit = None
        for cand in forms(part):
            i = example.find(cand, pos)
            if i >= 0:
                hit = (i, i + len(cand)); break
        if not hit:
            return None
        spans.append(hit); pos = hit[1]
    return spans


def find_spans(pattern, example):
    if pattern in OVERRIDES:
        spans, pos = [], 0
        for choices in OVERRIDES[pattern]:
            hit = next(((example.find(t, pos), t) for t in choices.split('|') if example.find(t, pos) >= 0), None)
            if not hit:
                return None
            spans.append((hit[0], hit[0] + len(hit[1]))); pos = hit[0] + len(hit[1])
        return spans
    for alt in [a.strip() for a in pattern.split(' / ')]:
        honorific = re.match(r'^お/ご\s*～?(.+)$', alt)  # お/ご～いたす 처럼 앞에 お・ご가 붙는 경구 문형
        if honorific:
            for rest in honorific.group(1).split('/'):
                found = find([rest], example)
                if not found:
                    continue
                start = found[0][0]
                before = [m.start() for m in re.finditer('[おご]', example[:start]) if not re.search('[。、]', example[m.start():start])]
                if before:
                    return [(before[-1], before[-1] + 1), found[0]]
            continue
        parts = [p for p in re.split(r'[～\s]+', alt) if p]
        spans = find(parts, example) if parts else None
        if spans:
            return spans
    return None


ws = openpyxl.load_workbook(src, data_only=True).active
patterns, missing = [], []
for row in range(2, ws.max_row + 1):
    values = [ws.cell(row, col).value for col in range(1, 7)]
    if all(v is None or not str(v).strip() for v in values):
        continue
    _, pattern, meaning, example, example_ko, category = [str(v).strip() if v is not None else '' for v in values]
    pattern = normalize(pattern)
    if not pattern or not meaning:
        sys.exit(f'{row}행: 문형과 뜻이 필요해요.')
    spans = find_spans(pattern, example) if example else None
    if example and not spans:
        missing.append(f'{row}행 {pattern}')
    patterns.append({'pattern': pattern, 'meaning': meaning, 'example': example, 'exampleKo': example_ko, 'category': category or '미분류',
                     'spans': [list(s) for s in spans] if spans else None})

dst.write_text(json.dumps({'version': 1, 'patterns': patterns}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{len(patterns)}개 문형 -> {dst.relative_to(root)} (빈칸 위치 확인 {sum(1 for p in patterns if p["spans"])}개)')
if missing:
    print('빈칸 위치를 못 찾아 문형 퀴즈 2에서 제외되는 문형:', *missing, sep='\n  ')
