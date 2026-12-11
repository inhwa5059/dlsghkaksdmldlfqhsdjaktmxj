dlsghkdml dlfqhsdj gkrtmq

## JPOP 가사 갱신

`data/JPOP.xlsx`를 수정해 `main`에 푸시하면 배포 시 GitHub Actions가 `scripts/build_jpop.py`로 `public/jpop.json`을 자동 생성합니다.
형식: 곡 하나가 열 하나 / 위에서부터 제목 → 가수 → 가사(한 셀 = 한 줄). 셀 사이 빈 칸 한 줄은 무시하고, 두 줄 이상 비우면 연 구분.
로컬 확인: `pip install openpyxl && python scripts/build_jpop.py`

## 문형 데이터 갱신

`data/Pattern.xlsx`를 수정해 `main`에 푸시하면 배포 시 `scripts/build_patterns.py`가 `public/patterns.json`을 자동 생성합니다.
열: No. | 문형 | 뜻 | 예시 | 예시 번역 | 분류 (1행은 머리글, 새 문형은 맨 아래에 추가).
예시 안에서 문형이 쓰인 위치를 자동으로 찾아 알맞은 문형 찾기의 빈칸으로 사용하며, 못 찾은 문형은 빌드 로그에 표시됩니다(알맞은 문형 찾기에서만 제외).
