"""data/JPOP.xlsx -> public/jpop.json

엑셀 형식: 곡 하나가 '열' 하나.
  위에서부터 비어 있지 않은 셀을 차례로  1) 곡 제목  2) 가수  3) 가사(한 셀 = 한 줄)  로 읽는다.
  셀 사이의 빈 칸 한 줄은 줄 간격으로 보고 무시하고, 빈 칸이 두 줄 이상 이어지면 연(절) 구분으로 빈 줄 하나를 넣는다.
곡 id는 열 순서대로 jpop-001, jpop-002 ... 로 붙는다.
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
    cells = [str(value).rstrip() if value is not None and str(value).strip() else '' for value in cells]
    if not any(cells):
        continue
    filled = [i for i, text in enumerate(cells) if text]
    if len(filled) < 3:
        sys.exit(f'{col}번째 열: 제목, 가수, 가사가 모두 필요해요.')
    title, artist = cells[filled[0]].strip(), cells[filled[1]].strip()
    lyrics, blanks = [], 0
    for text in cells[filled[1] + 1:]:
        if not text:
            blanks += 1
            continue
        if blanks >= 2 and lyrics:
            lyrics.append('')
        blanks = 0
        lyrics.append(text)
    songs.append({'id': f'jpop-{len(songs) + 1:03d}', 'artist': artist, 'title': title, 'lyrics': lyrics})

dst.write_text(json.dumps({'version': 1, 'songs': songs}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{len(songs)}곡 -> {dst.relative_to(root)}')
for song in songs:
    print(f"  {song['id']} | {song['artist']} | {song['title']} | {len(song['lyrics'])}줄")
