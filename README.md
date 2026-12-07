# 그저 직진 (Just Forward)

공부 타이머의 GitHub Pages용 소스입니다.

1. 저장소의 기본 브랜치를 main으로 설정합니다.
2. 압축을 풀고 프로젝트 파일과 숨김 폴더 `.github`를 저장소 루트에 업로드합니다.
3. Settings > Pages > Build and deployment > Source에서 GitHub Actions를 선택합니다.
4. Actions 탭에서 Deploy study timer to GitHub Pages를 실행하거나 main에 커밋합니다.

공부 기록은 브라우저 로컬 저장소에 저장됩니다. GitHub Pages에는 BAZE Worker/D1 서버 기능이 배포되지 않습니다.
동봉된 음악 및 앨범 이미지의 공개 재배포 권한을 먼저 확인하고, 권한이 없다면 해당 파일을 직접 만든 또는 사용 허가된 자산으로 교체하세요.

로컬 프리뷰: `npm ci` 후 `npx vite --host 0.0.0.0` 실행.
