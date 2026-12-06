dlsghkdml dlfqhsdj gkrtmq

## JPOP 가사 갱신

`data/JPOP.xlsx`를 수정해 `main`에 푸시하면 배포 시 GitHub Actions가 `scripts/build_jpop.py`로 `public/jpop.json`을 자동 생성합니다.
형식: 곡 하나가 열 하나 / 위에서부터 제목 → 가수 → 가사(한 셀 = 한 줄). 셀 사이 빈 칸 한 줄은 무시하고, 두 줄 이상 비우면 연 구분.
로컬 확인: `pip install openpyxl && python scripts/build_jpop.py`
