# START HERE: 픽짐피티 작업 환경 한 장 요약

Claude Code, Codex 등 어떤 AI 도구든 이 폴더에서 일을 시작하면 이 문서를 먼저 읽는다.
자세한 내용은 맨 아래 문서들에 있고, 여기서는 "어디가 테스트이고 어디가 진짜인지"만 정리한다.

## 1. 한눈에 보기

| 이름 | 주소 | 코드 | DB | 용도 |
|---|---|---|---|---|
| **실서비스** | www.pickgympt.kr | `main` 브랜치 (Vercel `pickgympt`) | **운영 DB** | 실제 회원. 직접 테스트 금지 |
| **온라인 테스트 사이트** | gympt-flow.vercel.app | `test1` 브랜치 (Vercel `pickgympt_dev`) | 개발 DB | push 후 공식 확인 장소 |
| **테스트 사이트 (로컬)** | localhost:8080 | `C:\dev\gympt-flow`, `npm run test-site` | 개발 DB | 작업 중 확인 |
| **실서비스 확인 사이트 (로컬)** | localhost:8081 | `C:\dev\gympt-live-test`, `npm run live-site` | **운영 DB** | 꼭 필요할 때만 최종 확인 |

| DB | Supabase ref | 화면 왼쪽 아래 표시 |
|---|---|---|
| 개발 DB (dev/test, 테스트 계정만) | `symnrjcgtltcgizwbaax` | 노란 "테스트 DB" |
| 운영 DB (prod, 실제 데이터) | `fgmnwsaecuuwylstlkcs` | 로컬에서는 빨간 "실서비스 DB · 실제 데이터", pickgympt.kr에서는 표시 없음 |

- 이름은 바뀔 수 있으니 Supabase 프로젝트는 항상 **ref로** 구분한다.
- 어느 DB에 붙는지는 각 폴더의 `.env`(로컬)와 Vercel 프로젝트 변수가 정한다. 
  `C:\dev\gympt-flow\.env`는 개발 DB, `C:\dev\gympt-live-test\.env`는 운영 DB다.
- 8080과 8081은 로그인 리다이렉트 주소로 등록돼 있다. 포트를 바꾸지 말고, 다른 프로젝트에 쓰지 않는다.

## 2. 코드가 실서비스까지 가는 길

```
test1에서 작업 → localhost:8080 확인 → 커밋
  → (DB 변경이 있으면) npm run db:push          # 개발 DB에 적용
  → git push origin test1 → gympt-flow.vercel.app에서 확인
  → 주인 승인 후: npm run db:push:prod:dry
                   npm run db:push:prod -- pickgympt-live   # 운영 DB에 적용
  → test1을 main에 합침 → www.pickgympt.kr 배포
```

- **운영 DB는 main 코드보다 뒤처지면 안 된다.** main에 합치기 전에 운영 DB 마이그레이션부터 한다.
- 운영 DB 적용, main 병합, 실서비스 배포는 **주인(사용자)이 직접 승인한 때만** 한다.
- push는 백업과 온라인 테스트 사이트 배포용이다. 도구 사이의 이어받기는 같은 폴더를 쓰므로 커밋만으로 된다.

## 3. DB를 바꿀 때 (자세히: `docs/DATABASE_WORKFLOW.md`)

```
npm run db:status                    # 시작 전후 항상
npm run db:new -- 설명_이름            # 새 마이그레이션 파일 만들기 (직접 파일명 만들지 않기)
npm run db:push:dry                  # 개발 DB 미리보기
npm run db:push                      # 개발 DB 적용
npm run db:push:prod:dry             # 운영 DB 미리보기 (바꾸지 않음)
npm run db:push:prod -- pickgympt-live   # 운영 DB 적용 (승인 필요)
```

- 저장소는 항상 **개발 DB에 연결**돼 있다. 운영용 연결은 `tmp/supabase-prod/`에 따로 있다. 저장소 자체를 운영 DB로 다시 연결하지 않는다.
- 금지: `supabase db push` 직접 실행, Supabase Studio SQL 편집기에서 테이블·정책·함수 변경, 이유 없는 `migration repair`.
- 이메일 템플릿(비밀번호 재설정 등)은 코드 배포로 바뀌지 않는다. `supabase/templates/`의 HTML을 두 프로젝트 대시보드에 각각 붙여넣는다.

## 4. 지금 상태 (2026-12-17 기준, 바뀌면 고칠 것)

- **개발 DB:** 모든 마이그레이션 적용됨 (`npm run db:status`로 확인).
- **운영 DB에 아직 없는 마이그레이션 5개** (`npm run db:push:prod:dry`로 확인):
  `20261211041609` 이메일 로그인 방식, `20261211063623` 회원 이름,
  `20261211170401` 관리자 구독 탭, `20261211171928` 결제 자동화·알림톡 한도,
  `20261211180909` 초대 링크. → `test1`을 `main`에 합치기 전에 운영 DB에 먼저 적용해야 한다.
- **`main`(실서비스)은 아직 옛 코드**다. 최근 기능(새 랜딩페이지, 초대 링크, 관리자 구독 탭 등)은 모두 `test1`에만 있다.
- **결제(PG)는 아직 실제 연동 전**이다. 테스트 사이트는 PG 테스트 키만 쓴다.
- 기능별 진행 상황, 주의할 점은 `docs/AI_HANDOFF.md`에 있다.

## 5. 도구를 넘나들 때 규칙

**시작할 때**
1. `git status`, `git diff` — 이전 도구가 남긴 커밋 안 된 변경이 있는지 본다. 이해하기 전엔 지우거나 덮어쓰지 않는다.
2. 이 문서와 `docs/AI_HANDOFF.md`를 읽는다.
3. DB 작업이면 `npm run db:status`.

**작업 중**
- 작은 단위로 자주 커밋한다. 세션이 끊겨도 커밋은 남는다.
- 같은 폴더에서 다른 세션이 동시에 일할 수 있다. **`git add .` 대신 내가 바꾼 파일만 골라 커밋**한다. `outputs/`는 커밋하지 않는다.
- 8080에 다른 세션의 서버가 이미 떠 있으면 끄지 말고 그대로 브라우저로 연다.

**끝낼 때 / 넘길 때**
- 작업이 덜 끝났거나, DB 상태가 바뀌었거나, 다음 도구가 알아야 할 것이 있으면 `docs/AI_HANDOFF.md` 맨 위에 적는다.
- 위 4번 "지금 상태"가 바뀌었으면 함께 고친다.

**절대 커밋하지 않는 것:** `.env`, `supabase/.temp/`, `tmp/`, `.claude/settings.local.json`, 키·토큰·DB 비밀번호.

## 6. 자주 쓰는 확인 명령

```
npx tsc --noEmit          # 타입 검사
npm run build             # 빌드 (라우트 파일을 새로 만들면 routeTree.gen.ts도 갱신됨)
npm run test:scheduling   # 일정 계산 테스트
npm run lint
```

## 더 자세한 문서

- `AGENTS.md` — 작업 규칙 원문
- `docs/ENVIRONMENTS.md` — 환경 변수, 실서비스 전환 기록, 결제 테스트 목록
- `docs/DATABASE_WORKFLOW.md` — 마이그레이션 절차, 비상 복구
- `docs/AI_HANDOFF.md` — 기능별 진행 상황과 인수인계 메모
- `docs/NEW_PC_SETUP.md`, `docs/KAKAO_LOGIN_SETUP.md` — 새 PC, 카카오 로그인 설정
