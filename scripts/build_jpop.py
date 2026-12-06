"""data/JPOP.xlsx -> public/jpop.json

엑셀 형식: 곡 하나가 '열' 하나. 1행=가수, 2행=제목, 3행부터 가사(한 셀=한 줄, 빈 셀=연 구분).
곡 id는 열 순서대로 jpop-001, jpop-002 ... 로 붙는다. (곡을 중간에 끼워 넣지 말고 오른쪽 끝에 추가하세요.)
사용: python scripts/build_jpop.py
"""
import json, sys
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parent.parent
src, dst = root / 'data' / 'JPOP.xlsx', root / 'public' / 'jpop.json'

ws = openpyxl.load_workbook(src, data_only=True).active
songs = []
for col in range(1, ws.max_column + 1):
    cells = [ws.cell(row, col).value for row in range(1, ws.max_row + 1)]
    if all(value is None or not str(value).strip() for value in cells):
        continue
    artist, title = (str(cells[0] or '').strip(), str(cells[1] or '').strip())
    if not artist or not title:
        sys.exit(f'{col}번째 열: 1행(가수)과 2행(제목)이 필요해요.')
    lyrics = [str(value).rstrip() if value is not None else '' for value in cells[2:]]
    while lyrics and not lyrics[-1]:
        lyrics.pop()
    if not lyrics:
        sys.exit(f'{col}번째 열({title}): 가사가 비어 있어요.')
    songs.append({'id': f'jpop-{len(songs) + 1:03d}', 'artist': artist, 'title': title, 'lyrics': lyrics})

dst.write_text(json.dumps({'version': 1, 'songs': songs}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{len(songs)}곡 -> {dst.relative_to(root)}')
