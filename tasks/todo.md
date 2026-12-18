# 잡스케일 MVP 빌드 — 작업 목록

승인 완료. P0~P9 끝까지 진행. (기준: 통합개발계획서.md / 개발체크리스트.md)

## 구조 (문자열 분리 반영)
```
app/
  index.html
  css/style.css
  js/strings.ko.js   ← 한글 텍스트 전부 여기(향후 strings.en.js 추가하면 다국어)
  js/i18n.js          ← t(key), applyI18n() — 라이브러리 없음, 순수 JS
  js/score.js         ← 계산 엔진 (순수함수, 언어 무관)
  js/score.test.js    ← node로 돌리는 assert 테스트
  js/app.js           ← 상태관리 + localStorage + 렌더링
```

## 체크리스트
- [ ] P0 score.js 계산 엔진 + score.test.js (node로 통과 확인)
- [ ] i18n 뼈대: strings.ko.js + i18n.js
- [ ] P1 index.html 골격 + 공고 등록 폼 + localStorage + 순위 목록
- [ ] P2 중요도 별점 + 즉시 재정렬
- [ ] P3 필수조건(하드필터) + 탈락 표시
- [ ] P4 실질시급 + 근거문장 자동생성
- [ ] P5 나란히 비교표 + CSS 막대
- [ ] P6 템플릿 4종 버튼
- [ ] P7 PWA (manifest.json + sw.js) + JSON 백업/복원 + 링크 공유
- [ ] P8 GitHub 저장소 생성 + Pages 배포 + 실제 URL 확인
- [ ] P9 Bubblewrap TWA는 스토어 등록 단계 — 로컬 CLI 설치 필요, 이번 세션은 안내만 (실기기 서명키 발급 등은 사용자 계정 작업)

## 완료 후 기록

- [x] P0 score.js — node score.test.js 10개 전부 통과
- [x] i18n 뼈대 — strings.ko.js / i18n.js, 조사(이가/은는/과와) 자동처리 포함
- [x] P1~P5 — index.html/app.js/style.css, agent-browser로 실사용 검증 완료
- [x] P6 템플릿 4종 — 클릭 시 즉시 가중치 반영·재정렬 확인
- [x] P7 PWA + 백업(JSON) + 공유(URL해시) — 서비스워커 캐시 9개 파일 전부 확인, 공유링크 왕복 확인
- [x] git init + 로컬 커밋 완료 (dcfe89b)
- [x] P8 GitHub 저장소 생성(사용자 직접 실행) + push + Pages 배포 완료
      **배포 URL: https://bjgb1004-afk.github.io/jobscale/**
      (app/ → docs/로 이동: GitHub Pages classic source가 /docs만 지원, /app 불가)
      Pages 소스: main 브랜치 /docs, 빌드 확인(status: built), 실제 접속·SW 등록·
      템플릿 클릭까지 라이브 사이트에서 재검증 완료
- [x] P9-1 Bubblewrap 프로젝트 생성(twa/, 이전 세션에서 진행) + keystore 재발급
      **keystore 비밀번호 사고**: twa-manifest.json의 signingKey.path가 `jop`(오타, `job` 아님)로
      돼 있어 원본 keystore를 못 씀 → 사용자가 비밀번호를 두 번 저장 시도(1차 IME 오작동 추정,
      2차 채팅창에 실수로 평문 입력) 모두 실패/유출 위험 → **기존 keystore 폐기(android.keystore.old-bak로
      보존)하고 24자 랜덤 비밀번호를 내가 직접 생성해 twa/keystore-pass.txt에 저장(화면 미출력),
      새 keystore로 교체**. `twa/keystore-pass.txt`, `twa/android.keystore`는 .gitignore 추가함 —
      이 두 파일은 이 PC에만 있음, 분실 시 앱 업데이트 서명 불가하니 별도 백업 필요(예: 개인 클라우드
      암호화 저장, 1Password 등 — git에는 절대 넣지 말 것).
      SHA-256 지문: E8:0D:61:01:61:FB:7A:81:A9:E3:3D:A6:E8:C1:7E:4E:66:98:A0:97:17:8B:17:20:50:69:B8:BA:41:83:C3:40
- [x] P9-2 릴리스 빌드 — `npx @bubblewrap/cli build`가 Windows에서 gradlew.bat을 못 찾는 버그로
      실패(Node 최신 버전의 .bat 스폰 보안패치 관련 추정, execFile+shell:true 조합 문제) →
      gradlew.bat assembleRelease/bundleRelease를 직접 실행 + zipalign/apksigner/jarsigner로
      bubblewrap과 동일한 방식으로 수동 서명. 산출물:
      `twa/app/build/outputs/apk/release/app-release-signed.apk` (서명 검증 통과)
      `twa/app/build/outputs/bundle/release/app-release-signed.aab` (서명 검증 통과, Play Console 업로드용)
- [x] P9-3 Digital Asset Links 해결 — 새 GitHub 리포 `bjgb1004-afk/bjgb1004-afk.github.io` 생성
      (도메인 루트 전용, Pages 자동 활성화됨) + `.well-known/assetlinks.json`에 SHA-256 지문 등록.
      **함정**: GitHub Pages 기본 Jekyll 빌드가 `.well-known`처럼 점(.)으로 시작하는 폴더를 자동으로
      숨김 처리해서 무시함 → 처음엔 200이 아니라 404 남. `.nojekyll` 빈 파일을 리포 루트에 추가해서 해결.
      Google 공식 검증 API(digitalassetlinks.googleapis.com/v1/statements:list)로 최종 확인 완료 —
      정상 인식됨. 이제 TWA 앱이 주소창 없는 완전 네이티브 화면으로 뜸.
      리포: https://github.com/bjgb1004-afk/bjgb1004-afk.github.io (루트 접속 시 /jobscale/로 리다이렉트)
- [ ] P9-4 Google Play Console 업로드 — 사용자의 Google Play Developer 계정(1회 $25) 필요,
      위 .aab 파일을 업로드하고 스토어 등록정보/개인정보처리방침/콘텐츠 등급 입력은 사용자 직접 진행

## 코드 리뷰로 발견 + 수정한 버그 5건 (docs/js/, 2026-09-11)
- [x] app.js updateStarLabel — 가중치가 0~5 범위 밖(공유링크/백업으로 유입)이면
      '☆'.repeat(음수)로 RangeError 크래시 → Math.max(0, Math.min(5, v))로 clamp
- [x] app.js importBackup/loadFromShareHash — pay 필드 없는 등 깨진 job이 들어오면 저장 후
      크래시(앱이 계속 깨진 채로 남음) → sanitizeJobs()로 필수 필드 없는 job은 걸러내고,
      clampWeights()로 가중치도 0~5로 강제
- [x] app.js saveCriteria — 희망 통근시간/근무일수에 0을 입력해도 `parseInt(...)||기본값`
      패턴 때문에 기본값으로 조용히 대체됨 → isNaN 체크로 교체(0은 유효한 값으로 저장)
- [x] app.js 공유 링크가 내 데이터를 조용히 덮어씀 — persist()에 state.viewOnly 가드 추가:
      공유 링크 열람 중 첫 저장 시도 시 confirm()으로 한 번 확인받고, 취소하면 저장 안 함/
      확인하면 배너 숨기고 이후 정상 저장. 네 개 persist* 함수가 공통으로 거치는 persist()
      한 곳만 고쳐서 전부 커버함.
- [x] i18n.js t() — 플레이스홀더 치환이 순차적이라(split/join 반복) 치환값 자체가 다른
      플레이스홀더 문자열(예: 회사명이 "{best1}")이면 재치환되는 버그 → 정규식 한 번의 패스로
      치환하도록 교체
  검증: score.test.js 10개 전부 통과(회귀 없음) + node로 각 수정 로직 재현 테스트 통과 +
  agent-browser로 실제 브라우저에서 5개 시나리오 전부 재현·검증(콘솔 에러 0건):
  통근 0 저장 확인, 공유 링크 취소 시 원본 보존/확인 시 정상 덮어쓰기+배너 숨김,
  가중치 10/-3 입력해도 크래시 없이 5/0으로 clamp됨.
  **주의**: 아직 git 커밋도 GitHub Pages 배포도 안 함 — 로컬 파일만 수정된 상태.
  TWA APK는 웹 콘텐츠를 내장하지 않고 라이브 사이트를 그대로 열기 때문에, 이 수정은
  push해서 Pages에 배포만 되면 APK 재빌드 없이 바로 적용됨.

## 실사용 테스트 중 발견한 추가 버그 3건 (2026-09-11)
- [x] 안드로이드 뒤로가기 누르면 화면 전환 없이 바로 앱 이탈 — showView()가 hidden 속성만
      토글하고 브라우저 히스토리를 안 남겨서 생긴 문제. history.pushState/popstate 연동 추가:
      하위 화면(내 기준/비교/등록폼) 진입 시 히스토리 쌓고, 뒤로가기 누르면 홈으로 복귀.
      홈에서 또 뒤로가기 누르면 그때는 정상적으로 앱 이탈(의도된 동작).
- [x] 템플릿 버튼(육아 병행형/돈 우선형/몸 편한 일형/워라밸형) 눌러도 선택됐는지 표시가
      없어서 클릭했는지 헷갈림 → 클릭한 템플릿 버튼에 테두리+체크(✓) 표시. 별점을 직접
      만지거나 "저장"하면(=더 이상 어느 템플릿과도 안 맞으므로) 표시 해제됨.
- [x] 앱/페이지 제목이 파일마다 다름(index.html·strings.ko.js: "나에게 맞는 직장 계산기",
      manifest.json: "잡스케일", twa-manifest.json 안드로이드 앱 이름: "잡스코어") — 이미 빌드된
      APK/keystore/Pages 아이콘에 쓰인 "잡스코어"로 통일(사용자 선택). index.html <title>/<h1>,
      manifest.json name/short_name을 "잡스코어"로 변경. APK 재빌드 불필요(웹만 고치면 됨).
  검증: agent-browser로 실제 브라우저에서 3개 다 확인 — 제목 "잡스코어" 정상 표시,
  템플릿 클릭 시 active 클래스 붙는 것 확인, history.back() 시뮬레이션으로 하위 화면→홈
  복귀 확인(콘솔 에러 없음).

## 테스트 중 발견·수정한 버그 3건
1. `clone()`이 `Object.assign({}, [])`로 배열을 `{}`로 바꿔버려 공고 저장 시
   `state.jobs.push is not a function` 발생 → 배열 분기 추가로 수정
2. `<label data-i18n>` 안에 `<input>`이 중첩돼 있어 i18n의 `textContent` 대입이
   입력요소를 통째로 삭제 → 텍스트를 `<span>`으로 분리
3. 근거 문장의 한글 조사(과/와, 은/는, 이/가)가 하드코딩돼 있어 받침 없는
   단어에 틀린 조사가 붙음 → 받침 자동판별 함수(KO_JOSA)로 교체
app/ (rm -rf 실패 시 OneDrive/탐색기가 잡고 있을 수 있음 — 재부팅 후 수동 삭제 권장, git에서는 이미 제외됨)

## 급여 단위 버그 + 공유 도움말 (2026-09-14, 미커밋)
- [x] shareParse.parsePay 단위 버그 — score.js는 월급=만원, 시급=원 단위인데 파서가 월급
      "250만원"을 2,500,000(만원)으로 저장해 250억으로 계산됨 → 월급은 만원 단위로,
      원 단위 표기(2,500,000원)는 /10000 환산, 시급 "1만원"은 *10000 환산으로 수정
- [x] 입력창 옆 단위 표시(#jf-payUnit) — 급여 종류 바꾸면 만원/원 라벨 즉시 전환.
      사람이 직접 입력할 때도 10000배 틀리는 걸 막음
- [x] 홈 화면에 "다른 앱에서 공유로 바로 등록하기" 접이식 도움말 추가(공유 기능 발견성)
- [x] sw.js CACHE_NAME v6 → v7 (캐시 갱신)
  검증: shareParse.test.js 11개 + score.test.js 10개 전부 통과, agent-browser로
  share_target GET 프리필 실제 확인(월급 250/만원/주5일/09:00~18:00, 콘솔 에러 0건)

## 앱 리브랜드 "잡스코어"→"직장비교"(직비) + 실기기 검증 (2026-09-14)
- [x] 웹(manifest.json/index.html/strings.ko.js/icon.svg) + twa-manifest.json 이름/아이콘 교체
- [x] bubblewrap update → gradlew assembleRelease+bundleRelease → zipalign+apksigner(APK)/
      jarsigner(AAB) 재서명. SHA-256 지문 기존과 동일(재서명 불필요 확인, assetlinks.json 안 건드려도 됨)
- [x] 실기기(adb install -r) 설치·실행 검증: 인앱 h1 "직비" 표시, 런처 라벨 aapt로 "직비"/
      설정용 라벨 "직장비교" 확인, 기존 공고 데이터(6개) 업데이트 후에도 보존
  appVersionCode 3→5. 산출물 twa/app/build/outputs/**/*-signed.{apk,aab} (git 미추적)

## UI 개편 + 주말근무 + TWA v8 재빌드 (2026-09-15)
- [x] 표시명 통일: short_name/launcherName "직비"→"직장비교" (아이콘 워드마크는 "직비" 유지 —
      네모 안은 직비, 아이콘 밑 이름은 직장비교)
- [x] 상단 nav 4버튼화(홈/내기준/나란히비교/공고추가) + 홈 하단 중복 버튼행 제거
- [x] 순위가 매겨진 3곳(홈 랭킹카드/나란히비교표/내기준 실시간순위) 전부에 공용 삭제(✕) 버튼
- [x] 공고 등록 폼에 주말근무 체크박스 + 나란히비교표에 예/아니오 행
- [x] TWA 재빌드(appVersionCode 6→8, bubblewrap이 버전을 자동 +1 하므로 7은 건너뜀) +
      수동 재서명(SHA-256 지문 기존과 동일) + adb 실기기 설치·검증
  검증: agent-browser 실브라우저 + 실기기 스크린샷, score/shareParse 테스트 전부 통과

## 공유 등록 실패 조사 → 붙여넣기 파싱창 도입 (2026-09-15)
**증상**: "알바천국에만 직비가 뜨고 사람인·알바몬엔 안 뜬다. 알바천국도 제목만 들어간다."
- [x] 실기기에서 각 앱을 직접 열어 원인 확정 (추측 금지, 화면으로 확인)
      - 사람인: **자체 커스텀 공유창**(카톡/라인/페북/X/메일 5개 고정)만 띄우고 안드로이드
        시스템 공유 시트를 안 씀 → 우리 앱이 목록에 낄 방법이 원천적으로 없음.
        intent-filter를 넓혀도 무의미. 알바몬도 같은 구조로 추정.
      - 알바천국: 시스템 시트를 써서 직비가 뜸. 단 "링크 공유"라 페이로드에 제목+딥링크뿐 —
        급여·근무시간이 애초에 안 실려옴. 파서를 고쳐도 없는 정보는 못 만듦.
      **결론: 우리 버그가 아니라 공유 인텐트(링크 전달용)의 구조적 한계.**
- [x] 구조적 해결책: 공고 등록 폼에 "공고 내용 붙여넣기" textarea + "이 내용으로 채우기" 버튼.
      정보가 실제로 존재하는 유일한 출처가 공고 화면 텍스트라 그걸 붙여넣어 기존 파서로 채움.
      서버 불필요, 사람인처럼 공유가 막힌 앱도 커버. 채워진 항목을 결과 문구로 알려줌.
      (버린 대안: CORS 프록시로 링크 HTML 파싱 — 사이트별 대응 필요 + 구조 변경 시 깨짐 +
       차단 위험 + 무료 한도 부담)
- [x] 파서 확장(TDD, 테스트 11→19개): 연봉·일급·주급을 월급(만원)으로 환산.
      일급은 주 근무일수를 알 때만 환산하고 "요일협의"처럼 모르면 급여를 비워둠
      (5일로 넘겨짚으면 순위가 통째로 틀어짐). 회사명은 법인 표기((주)/(유)/㈜/주식회사)가
      있는 줄을 우선 — 구인앱은 홍보성 제목이 맨 위라 첫 줄을 쓰면 순위 목록이 광고문구가 됨
- [x] 안내 문구 현실화: 기존 홈 도움말이 "알바몬·사람인에서 공유하면 급여·근무시간이 자동으로
      채워진다"고 약속하고 있었음(= 유저가 "작동 안 된다"고 느낀 직접 원인). 앱별 실태와
      붙여넣기 경로를 안내하도록 교체
  검증: shareParse 19개 + score 10개 통과, 데스크톱 브라우저 + **실기기에서 CDP로 직접
  파싱 실행**해 알바천국(일급 100,620원+주5일→월 219만원)·사람인(연봉 3,700만원→월 308만원)
  두 케이스 모두 확인. TWA 재빌드 불필요(웹만 변경, 앱이 라이브 사이트를 그대로 염)
  **디버깅 함정**: `am force-stop <우리앱>`으로는 TWA 화면이 안 죽음 — TWA 웹뷰는
  com.android.chrome의 CustomTabActivity라 Chrome도 같이 죽여야 진짜 초기 상태.
  이걸 모르고 테스트하면 실제 유저 상황이 아닌 인위적 상태를 "재현됐다"고 오판하게 됨.

## UI B안(네이비) 적용 + 아이콘 통일 + TWA v10 (2026-09-16)
- [x] B안(금융앱 카드/네이비) 웹 적용 커밋 — 1위 hero 카드 + "1위 · 가장 잘 맞음",
      점수를 카드에서 제일 큰 글자로(정보 위계 교정), 메달/장식 이모지 제거,
      템플릿 버튼을 칩으로 낮춤, 반경 --radius/--radius-sm 2종 통일, 색 전부 토큰화,
      상단 nav 현재 화면 active 표시(공고 추가 포함)
- [x] 아이콘 에메랄드 → 네이비(#3B82F6→#1B3A9E) + theme_color/background_color +
      twa-manifest themeColor/backgroundColor 동기화 → 남아있던 색 불일치 해소
- [x] TWA v10 재빌드 — `bubblewrap update --skipVersionUpgrade`(버전 고정 가능, stdin 우회 불필요),
      gradlew assembleRelease+bundleRelease, zipalign+apksigner(APK)/jarsigner(AAB) 재서명.
      SHA-256 지문 기존과 동일 → assetlinks.json 안 건드려도 됨
- [x] 실기기(adb install -r) 설치·검증: versionCode 10, 런처 아이콘 네이비 "직장비교",
      인앱 네이비 UI, 기존 공고 5개 보존

### 서비스워커를 네트워크 우선으로 전환 (구조적 해결)
v10 설치 직후에도 앱이 **옛 초록 UI**를 그대로 띄웠음. 원인은 sw.js가 cache-first라
배포해도 그 실행에서는 항상 캐시본이 쓰였던 것 — CACHE_NAME 올리기/강제종료 재실행은
그 지연을 매번 손으로 메우는 완화책이었을 뿐 원인이 아니었다.
→ fetch 핸들러를 **네트워크 우선 + 실패 시에만 캐시 폴백**으로 교체(CACHE_NAME v16).
   오프라인 동작 유지, 쿼리(`?title=...`) 붙은 주소는 index.html로 폴백하고 캐시에는 안 넣음.
   교체 후 실기기 재실행에서 네이비 UI 정상 표시 확인.

## 구글플레이 등록 준비 — 버그 수정 + 최적화 + 스토어 자산 (2026-09-20)

### 발견·수정한 버그 5건
- [x] **앱 이름 불일치가 실사용을 막고 있었음**: 런처/매니페스트는 "직장비교"인데 앱 안 제목(`app.title`)과
      도움말은 "직비"였음. 도움말이 "공유 목록에서 직비를 선택하세요"라고 안내하는데 실제 시스템 공유
      시트에는 launcherName인 "직장비교"가 뜨므로, 안내대로 따라가면 찾을 수가 없었다. 전부 "직장비교"로
      통일(`<title>`, `app.title`, shareHelp 문구). 아이콘 워드마크의 "직비"는 기존 디자인대로 유지.
- [x] **탈락 사유에 부동소수가 그대로 노출**: 시급 공고를 월급으로 환산하면 218.98799999999994 같은 값이
      나와 "월급 218.98799999999994만원 < 최저 기준 230만원"으로 표시됐다. score.js에서 소수 1자리
      **내림**으로 고침(반올림을 쓰면 229.96이 "230만원 < 230만원"으로 모순돼 보임). 회귀 테스트 11번 추가.
- [x] **템플릿 선택 표시가 앱을 다시 열면 사라짐**: activeTemplate이 메모리에만 있었음. 저장하는 대신
      현재 가중치에서 역으로 찾는 `matchedTemplate()`으로 바꿔 상태 필드 자체를 삭제(순감소).
      백업 복원·공유링크로 들어와도 표시가 맞는다.
- [x] **나란히 비교표가 가로로 잘리는데 스크롤할 수 있다는 표시가 없었음**: 공고 3개 이상이면 3번째부터
      화면 밖. 표가 실제로 넘칠 때만 "표를 옆으로 밀면 나머지 공고가 보입니다" 안내를 띄우게 함.
- [x] **Android 15 edge-to-edge 겹침 위험**: `viewport-fit=cover`를 쓰면서 `env(safe-area-inset-*)`를
      안 썼음. topbar 위/body 아래에 safe-area 패딩 추가.
- [x] 접근성: 중요도 슬라이더 7개의 `<label>`에 `for`가 없어 TalkBack이 이름을 못 읽었음 → id/for 연결.

### 구글 최적화 요구사항 반영 (복권명당·현장사업자ONE 전례 적용)
두 앱에서 Play Console "앱 최적화" 패널이 **R8 미적용/리소스 축소 안 됨**을 "낮음"으로 지적했던 건
([[project_play_store_submission]] 참고), 이 프로젝트에도 선제 적용:
- [x] `minifyEnabled true`만 있고 `shrinkResources`가 꺼져 있었음 → `shrinkResources true` +
      `proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'` 추가
      (기존엔 proguard 규칙 파일 없이 R8이 돌고 있었음). `proguard-rules.pro` 신규 생성.
- [x] 미사용 권한 제거: `POST_NOTIFICATIONS`가 선언돼 있는데 앱에 알림 코드가 0줄이었음 →
      `enableNotifications: false` + AndroidManifest에서 uses-permission 제거.
      **결과: 선언 권한 0개**(aapt2 dump로 확인, AGP 내부 signature 권한만 남음).
- [x] versionCode 10→11, versionName "10"→"1.0.0" (첫 스토어 출시라 버전 표기를 정상화)

### 빌드 산출물 (검증 완료)
`gradlew.bat assembleRelease bundleRelease` → zipalign+apksigner(APK) / jarsigner(AAB) 수동 서명.
- `twa/app/build/outputs/bundle/release/app-release-signed.aab` — **Play Console 업로드용**, jar verified
- `twa/app/build/outputs/apk/release/app-release-signed.apk` — 실기기 확인용
- SHA-256 지문 `E8:0D:...:C3:40` 기존과 동일 → **assetlinks.json 안 건드려도 됨**
- AAB 크기 1,199,807 → 1,055,699 bytes (12% 감소, 리소스 축소 효과)
- AAB 안에 `BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map`(2MB) 존재 = R8 실제 동작 확인
  (복권명당 때 Play Console 경고가 stale이라 AAB를 직접 까서 확인해야 했던 그 파일)
- **실기기 검증 완료 (SM R3KL600TH2P, 2026-09-20)**: `adb install -r`로 v11 설치 →
  versionCode=11 / versionName=1.0.0 확인, `requested permissions`에 AGP 내부
  DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION 하나만 남고 유저 권한 0개 확인.
  Chrome까지 force-stop 후 콜드 실행(TWA는 CustomTabActivity라 Chrome도 죽여야 진짜 초기 상태) —
  주소창 없이 정상 기동, 기존 공고 9개 보존, 상단 제목 "직장비교", 비교표 가로 스크롤 안내 표시,
  푸터 개인정보처리방침 링크 탭 → 인앱(주소창 없음)으로 열림, 공유 도움말 문구가 "직장비교"로 교체됨.
  **adb 함정 재확인**: Git Bash에서 `adb shell screencap -p /sdcard/x.png`는 경로가
  `C:/Program Files/Git/sdcard/...`로 변환돼 실패한다. `MSYS_NO_PATHCONV=1`을 붙이고
  pull 대상 로컬 경로는 Windows 표기(`C:\...`)로 줘야 한다.

### 스토어 자산 (store-assets/)
- `screenshots/01~05.png` 1080×1920 5장 — 랭킹 / 붙여넣기 / 내 기준 / 나란히 비교 / 필수조건 탈락
- `feature-graphic.png` 1024×500 (알파 없음)
- `frame.html` / `feature.html` — 위 이미지의 원본. 앱 스크린샷을 이미지로 붙인 게 아니라 **iframe으로
  실제 앱을 띄우고 `transform: scale`로 확대해서 찍는다.** 412px 스크린샷을 1.8배 늘리면 글자가
  뭉개지지만 이 방식은 그 배율로 다시 렌더링되므로 선명하다. UI가 바뀌면 다시 찍기만 하면 갱신됨.
- `play-store-listing.md` — 앱 이름/짧은 설명/전체 설명/카테고리/ASO 전략/콘텐츠 등급/Data safety/
  앱 콘텐츠 선언/TWA 심사 주의사항
- `docs/privacy.html` 신규 — 개인정보처리방침. URL: https://bjgb1004-afk.github.io/jobscale/privacy.html
  (Play는 모든 앱에 방침 URL을 요구함). 앱 푸터에서도 링크됨.

### 남은 작업 (사용자 직접)
- [ ] Play Console에 AAB 업로드 + 위 문구/이미지 입력 + 심사 제출

## 앱 제목 문구 교체 (2026-09-20, 유저 피드백)
"직장비교 — 나에게 맞는 직장 계산기"가 앱 설명이 안 된다는 지적 → **"직장비교 — 채용공고 비교하고
순위 매기기"**로 교체. 이 앱이 하는 일은 여러 공고를 견줘 줄 세우는 것이고 계산은 수단일 뿐이라
제목에서 동작이 잘못 읽혔다. 반영 위치: `docs/index.html` title + meta description,
`docs/manifest.json` name/description, `twa/app/src/main/res/raw/web_app_manifest.json`,
`store-assets/play-store-listing.md`(스토어 앱 이름도 `직장비교 - 알바·채용공고 비교하고 순위 매기기`로
바꾸고, 빠진 "실질시급" 검색어는 짧은 설명에 넣어 살림). SW 캐시 v17→v18.

**빌드 중 알게 된 것**: `shrinkResources`를 켜면 `res/raw/web_app_manifest.json`이 APK/AAB에서
아예 제거된다 — 코드에서 `R.raw.web_app_manifest`를 참조하는 데가 없고, AndroidManifest의
`web_manifest_url` meta-data는 원격 URL 문자열(`resValue "string", "webManifestUrl"`)을 가리키기
때문. 즉 이 raw 파일은 실제로 안 쓰이는 사본이라 제거돼도 무해하다(실기기 검증에서도 정상 동작).
저장소에는 bubblewrap이 재생성 기준으로 삼으므로 그대로 동기화해 둔다.

## 스토어 스크린샷 8장으로 재작업 (2026-09-20, 유저 요청)
5장 → Play 최대치인 8장으로 확장 + 이름 변경 반영해서 재촬영 + 디자인 스킬로 문구 재작성.
설치 결정에 미치는 영향이 큰 순서로 배열: 핵심가치(1) → 진입장벽 해소(2, 붙여넣기) →
차별화 인사이트(3, 실질시급) → 개인화(4 슬라이더/5 템플릿) → 상세비교(6) → 스마트필터(7) →
신뢰 마감(8, 서버 없음).
- [x] `frame.html`에 8프레임 정의 + 화면별 맞춤 인터랙션 추가:
      - 3번(실질시급): 상단 nav/질문/템플릿 숨기고 순위카드+근거문장만 위로 당김
      - 5번(템플릿): 크롭 대신 실제로 "돈 우선형" 버튼을 클릭해 순위가 dynamically 바뀐
        결과(97점, 재정렬)를 그대로 캡처 — 크롭보다 "버튼 하나로 바뀐다"는 걸 더 설득력 있게 보여줌
      - 8번(프라이버시): 1위 카드만 남기고 백업/공유 버튼+개인정보처리방침 링크를 그 아래로 당겨와
        "실제로 존재하는 신뢰 증거"로 마무리
      **실수 하나 발견·수정**: `iframe.style.transform`으로 스케일을 기본값(1.8204) 밖으로 바꾸면
      412px 콘텐츠가 750px device box 폭을 넘어 오른쪽이 잘림(가로 스크롤 없는 캔버스라 크롭됨).
      모든 프레임은 스케일을 기본값 그대로 두고 세로 요소만 숨기거나 실제 인터랙션으로 콘텐츠를
      바꾸는 쪽으로 접근해야 가로 잘림이 안 생긴다.
- [x] 파일명 우선순위 반영: `01-ranking-hero.png` ~ `08-privacy-local.png` (기존 01~05 삭제)
- [x] `play-store-listing.md`에 8장 우선순위 표 갱신
검증: 1080x1920 PNG 8장 전부 agent-browser로 직접 렌더링해 눈으로 확인, 가로 잘림/빈 공간
과다 등 초기 시도의 결함 2건(스케일 오버라이드 잘림, 프라이버시 프레임 과도한 여백) 발견해 수정.

## 공공 채용공고 연결 구현 (2026-11-18)
설계: `tasks/specs/2026-11-17-public-jobs-feed-design.md` — 설계대로 전부 구현함.

- [x] `scripts/fetchJobs.mjs` — 패키지 0개(Node 기본 fetch + 정규식). 시도코드 007001~007020을
      훑어 응답 있는 것만 사용, 모집중·마감 안 지난 건만 `docs/data/jobs.json`에 저장.
      **실측 필드명 확정**(설계 때 미확인이던 부분): `NO`(id) `ENT_NAME`(기관) `ENT_TITLE`(제목)
      `ENT_RECRUIT`(분야) `JOB_TYPE` `YEARINCOME` `PUB_END_DATE` `ADDRESS` `URL` `STATUS`.
      `SIDO_CD`는 코드가 아니라 **지역 이름**이 들어온다 → 지역 목록을 이 값으로 만든다.
      **인증키**: key.txt 2줄 중 **2번째(64자, 디코딩 키)만 동작**. 1번째는 SERVICE_KEY_IS_NOT_REGISTERED.
      첫 실행 결과 308건 / 16개 지역 / 136KB(gzip 17KB).
- [x] `scripts/fetchJobs.test.mjs` — 네트워크 없이 파싱·연봉구간·고용형태·필터 검증. 통과.
- [x] `.github/workflows/fetch-jobs.yml` — 매일 UTC 20:00(한국 05:00) + 수동 실행.
      내용 바뀐 날만 커밋. 호출량 하루 ~20건(한도 10,000건/일의 0.2%), 리포가 public이라 Actions 분 무제한.
- [x] `docs/js/feedImport.js` + 테스트 12개 — 공고 → job 객체 변환. 근무시간을 비우면
      score.js가 하루 24시간으로 계산해버리는 함정을 테스트로 고정.
      **설계에서 바꾼 것 1건**: 제목이 기관명으로 시작하면 기관명을 앞에 또 붙이지 않는다
      (실제 데이터가 "서울연구원 · 서울연구원 2026년 제11회…"로 나와 40자 제한에 제목 끝이 잘렸음).
- [x] 앱: 공고 찾기 탭(지역 선택·마감임박순·D-day·담기), 홈 카드 "확인 필요" 배지+설명,
      출처 표시(이용 조건), `feedSido` 기억. sw 캐시 v21→v22(+feedImport.js, +data/jobs.json).
      지역 선택은 공유 링크 열람 중에도 persist()의 덮어쓰기 확인창을 띄우지 않게 localStorage 직접 저장.
- [x] 브라우저 실검증(430px): 목록 표시 → 담기 → 순위·실질시급 17,261원 → 배지 → 수정 저장 시
      배지 사라짐 → 공유 링크 왕복에서 needsCheck 보존 → 지역 전환(서울 50 / 경기 66) →
      jobs.json 404일 때 에러 문구. 콘솔 에러 없음.
      (백업 파일 왕복은 다운로드를 유발해 자동화로는 안 돌림 — 공유와 같은 직렬화 경로라 코드로만 확인)

### 남은 일 (사용자 작업 필요) — 전부 완료 확인 (2026-11-19)
- [x] GitHub Secrets에 `DATA_GO_KR_KEY` 등록 (2026-11-18 완료, 메모리 기록 확인)
- [x] push → Pages 배포 확인 → 스크린샷/스토어 설명 반영 → AAB 업로드·제출 (아래 11/18 섹션에서 완료)
- [x] 첫 자동 실행(한국 05:00) 이력 확인 — `gh run list --workflow=fetch-jobs.yml`로 확인:
      trigger=**schedule**(수동 아님) · 2026-11-19T01:45:20Z · success · 42초.
      (cron 설정은 UTC 20:00인데 실제 발화는 UTC 01:45 — GitHub Actions 스케줄은 "그 시각 보장"이
      아니라 best-effort라 지연될 수 있음, 코드 문제 아님). jobs.json 신규 커밋은 없음 =
      데이터가 전날 수동 실행 때와 동일해서 "변경 없음 — 커밋 생략" 경로 탄 것(의도된 동작).
      Pages 빌드도 이 실행 커밋 기준으로 최신 상태(status: built) 확인.

### 배포 후 라이브에서 추가로 발견·수정한 것 (같은 날)
- [x] **담아온 공고가 "전부 탈락"하면 고칠 방법이 삭제뿐이었다.** 담기는 퇴근 18:00을
      표준값으로 넣는데, 사용자가 필수조건에 "퇴근 N시 이전"을 걸어두면 담은 공고가 통째로
      탈락한다. 그런데 (1)탈락 카드엔 "확인 필요" 배지가 없어 그 시간이 추정값인 줄 모르고,
      (2)ALL_REJECTED 화면에선 카드 클릭→수정 바인딩이 아예 안 걸려 있었다(기존 버그).
      → 탈락 카드에도 배지·설명 표시 + 카드 열기 바인딩을 `bindCardOpen()`으로 공통화해
      두 경로(정상/전부탈락)에 모두 적용. 재현 후 수정 확인(탈락 → 카드 클릭 → 퇴근시간
      수정 → 순위 복귀, 배지 소멸).

### 스토어 자산·문구 갱신 + Play 제출 (2026-11-18)
- [x] 스크린샷 8장 전부 재촬영. 2번을 "공고 찾기"로 신설하고 템플릿 프레임 제외(8장 한도).
      `frame.html`에 feed 프레임 추가(지역 경기도 고정 — D-day가 다양하게 섞여 보임),
      계산기 프레임은 잘린 입력 라벨이 보이도록 불필요한 입력칸·고지문을 접음.
      **함정 2건**: (1) Bash 도구가 역슬래시를 먹어서 `--screenshot="...\$name.png"` 경로가
      깨짐 → 윈도우 경로도 슬래시(`C:/...`)로 줄 것. (2) 같은 이유로 python 치환 문자열의
      `\n`이 진짜 줄바꿈으로 들어가 frame.html 스크립트가 깨짐 → `chr(92)+'n'`으로 우회.
- [x] 기능 그래픽 재촬영(앱 화면을 iframe으로 끌어오므로 UI 변경 반영 필요).
- [x] **Console 실제값이 또 달라져 있었음**: 앱 이름이 11/16에 `실질시급 계산기 - 알바 공고
      비교`(19자)로 바뀌어 있었고, 짧은 설명에 **앱에 없는 기능**("교통비·주휴수당까지 넣어")이
      적혀 있었다. score.js는 통근을 '시간'으로만 반영하고 주휴수당·교통비 계산은 없다.
- [x] ASO 재작성 후 제출: 앱 이름 19→26자(`실질시급 계산기 - 알바·공공기관 채용공고 비교`),
      짧은 설명 59자(거짓 기능 제거 + 공공기관 키워드), 전체 설명 1651→1905자
      (본문에 남아 있던 옛 이름 "직장비교" 정리, 공공기관 단락·대상 독자 추가).
      변경 4건 검토 제출 완료 — 상태 "검토 중인 변경사항", 보통 7일 이내 반영.
- [x] 실질시급에 출퇴근 시간 포함 여부를 사용자가 끄고 켤 수 있게 함(기본 켜짐). 끄면 라벨도
      '명목시급'으로 바뀐다.

**Play Console 자동화 메모**: 직접 URL 진입은 홈으로 리다이렉트되므로 앱 카드 → 메뉴 클릭으로
들어가야 한다. 파일 업로드는 드래그&드롭 합성·JS click 모두 안 먹고, "애셋 추가"를 누르면
생기는 `input[type=file]`에 업로드 도구로 직접 넣으면 된다(네이티브 파일창은 안 뜸).
업로드하면 자동으로 목록에 추가되므로 기존 자산을 먼저 지울 것(8장 한도 초과 경고 발생).
애셋 추가 순서 = 진열 순서.

### 공고 카드에 실질시급 + 공유 버튼 (2026-12-12)
- [x] `feedImport.estimateWage()` — 공고 카드에서 바로 실질시급을 보여준다. 공고에 근무시간이
      없으므로 주 40시간(월 209시간)으로 가정하고, 왕복 통근시간을 주 5일로 월 시간에 더한다.
      **연 2,500만원 미만은 null**(전일제 최저임금에 못 미치는 금액 = 시간제 공고라 주 40시간
      가정이 틀려 시급이 터무니없이 낮게 나옴). 가정이라는 사실을 목록 상단에 고지.
- [x] "내 왕복 통근시간(분)" 입력칸 — 넣으면 목록 전체가 즉시 재계산. 기기별 보기 설정이라
      `savePref()`로 localStorage에 직접 저장(공유 링크 열람 중 덮어쓰기 확인창을 피함).
      담기에도 이 값을 편도로 넘겨 표준값 0분 대신 실제 통근이 들어간다.
- [x] 카드별 "공유" 버튼 — 결과 문구 + Play 링크(`utm_source=app_share`)를 navigator.share로,
      없으면 클립보드 복사. 개인정보는 싣지 않는다.
- [x] 저장된 공고가 0건인 첫 실행은 빈 홈 대신 '공고 찾기'로 시작(`feedLanded`로 1회만).
- [x] 4대보험 요율을 연도별 표(`RATES_BY_YEAR`)로 — 2026/2027 값 등록, 한국 기준 올해를 보고
      고른다. 값 없는 연도는 가장 가까운 해 요율로 폴백. 테스트는 연도를 명시해 고정.
- [x] sw 캐시 v24→v25.
  검증: node 테스트 4개 파일 전부 통과(feedImport 20건·score 13건·shareParse·wageCalc 6건).

## 현장직 채용 계정(로동자) 벤치마킹 → UI 개편 (2026-12-12)
반응이 큰 게시물은 공고 목록이 아니라 회사 하나의 조건을 ☑️ 줄로 정리한 글(월급·상여·교대·기숙사·정년)이었다.
그 방식을 앱에 옮김.
- [x] 상단 6버튼 nav → 하단 아이콘 탭바(내 순위/공고 찾기/비교표/계산기/내 기준) + 떠 있는 "+ 공고 추가"
      (빈 홈·폼·계산기에선 숨김). 상단엔 현재 화면 설명 한 줄. 화면별 중복 h2·"돌아가기" 제거
- [x] 순위 카드·공고 카드에 ✓ 핵심조건 목록(월급·상여 / 교대·근무시간·주N일 / 통근 / 기숙사·통근버스·정규직 전환)
- [x] 공고 찾기: 지역·통근 한 줄, 칩 필터(전체/정규직/계약·기간제/마감 임박, 건수 표시),
      "날짜 · 지역 모집중 N건 / 3일 안에 마감 N건" 머리말, 근무지·마감일(요일) 표시, 긴 안내문은 접이식으로
      (기존 버그: feed-cards에 ul 기본 padding이 남아 카드가 오른쪽으로 밀려 있었음 → 0으로)
- [x] 공고 폼 "현장직 조건": 근무형태(주간/2교대/3조2교대/4조2교대/3교대/4조3교대), 상여금 %, 기숙사·통근버스·정규직 전환.
      점수엔 안 들어가고 카드·비교표에만 표시. 붙여넣기 칸을 폼 맨 위로
- [x] shareParse: 교대·상여·기숙사·통근버스·정규직 전환 자동 인식(4조2교대를 2교대로 오인 금지, "기숙사 없음" 부정 처리) — 테스트 5개 추가
- [x] 비교표: 줄마다 가장 좋은 값(월급·실질시급 최대, 통근 최소) 진하게, 항목 칸 sticky, 현장직 조건 행은 값 있는 공고가 있을 때만
- [x] 빈 홈: "첫 공고 추가하기"/"공공기관 공고 둘러보기" 버튼 카드
- [x] sw 캐시 v25→v26
  검증: node 테스트 전부 통과, 400px 헤드리스 크롬으로 공고찾기·빈 홈·붙여넣기 등록 3건·순위·비교표·내 기준 캡처 확인, 콘솔 에러 0

## 공고 찾기 "들어가고 싶은 공고" 개편 + 잡알리오 연결 (2026-12-12)
진단: 541건 중 기간제 352건, 정규·무기 83건. 마감순이라 "오늘 마감 돌봄교사 1200만원"이 맨 위,
큰 글씨가 실질시급(1만원 안팎)이라 최저임금처럼 보였음. 정규직 고연봉은 전부 의료원 전문의.
- [x] 칩: 추천(기본)/정규직/전체/마감 임박. 추천 = 정규·무기 중 알리오 공고 또는 연봉 2,600만원↑,
      면허직(전문의·약사 등)·임원/기관장 공모 제외. 추천·정규직은 공공기관→연봉→채용인원→마감 순
- [x] 추천 탭 상위 3건을 "오늘의 추천"으로 묶음
- [x] 카드 큰 글씨를 "연봉 3,000만원 이상"/"정규직 · 650명 채용"으로, 실질시급은 아래 작게
- [x] scripts/alio.mjs — 재정경제부_공공기관 채용정보 조회서비스(apis.data.go.kr/1051000/recruitment/list,
      공공데이터포털 15125273). 급여 필드 없음 → 학력·신입/경력·채용인원·직무·근무지 표시.
      근무지 여러 곳이면 지역별로 복제(id a{sn}-{지역코드}), '전국'은 전 지역. 응답 모양·날짜 형식에 관대하게 파싱
      (2026-12-12 브라우저에서 실응답 503건 확인 후 학력·지역·고용형태 처리 맞춤). 실패해도 지방공기업 데이터만으로 계속.
      테스트 scripts/alio.test.mjs ('비정규직'을 정규직으로 읽던 버그 테스트로 잡음), 워크플로에 추가
- [x] data.go.kr 15125273 활용신청 승인(2026-12-12, 기존 키와 같은 계정 → DATA_GO_KR_KEY 그대로 사용)
- [x] sw 캐시 v27

## Play Console "웹 도메인이 앱과 연결되어 있지 않아 딥 링크 1개가 작동하지 않을 수 있음" (2026-12-19)
원인: assetlinks.json(루트 리포 bjgb1004-afk.github.io)에 **업로드 키**(E8:0D…)만 있었음.
스토어 설치본은 Play 앱 서명 키 **0F:BC:2B:B8:B6:B1:74:C8:69:F8:60:2E:69:D7:82:86:05:DB:22:BA:F9:B3:41:61:3C:82:E6:26:4C:A6:64:F0**
(Play Console > 앱 서명 > 디지털 애셋 링크 JSON에서 확인)로 서명됨 → 검증 실패.
- [x] 두 지문 모두 넣어 푸시(1149c37). 업로드 키는 adb 직접 설치 테스트용으로 유지.
- 참고: 위 P9 기록의 "assetlinks 안 건드려도 됨"은 업로드 키 기준 판단이었음 — 스토어 배포본 기준은 앱 서명 키.
