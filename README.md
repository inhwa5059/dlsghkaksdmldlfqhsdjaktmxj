dlsghkdml dlfqhsdj gkrtmq

## JPOP 가사 갱신

`data/JPOP.xlsx`를 수정해 `main`에 푸시하면 배포 시 GitHub Actions가 `scripts/build_jpop.py`로 `public/jpop.json`을 자동 생성합니다.
형식: 곡 하나가 열 하나 / 1행 가수 / 2행 제목 / 3행부터 가사(한 셀 = 한 줄, 빈 셀 = 연 구분). 곡은 오른쪽 끝에 추가하세요.
로컬 확인: `pip install openpyxl && python scripts/build_jpop.py`
