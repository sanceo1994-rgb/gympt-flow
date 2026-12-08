# 새 PC 세팅

작업 폴더는 반드시 `C:\dev\gympt-flow`, 작업 브랜치는 `test1`.

1. Git, Node.js 24, Claude 데스크톱 앱 설치 후 GitHub/Claude 로그인
2. PowerShell에서 한 줄씩 실행

   ```powershell
   git clone -b test1 https://github.com/sanceo1994-rgb/gympt-flow.git C:\dev\gympt-flow
   cd C:\dev\gympt-flow
   npm.cmd install
   ```

3. 기존 PC의 이사 폴더(`gympt-flow-transfer`)를 USB 등으로 옮겨 그 안의
   `restore.ps1` 실행 (`.env`, 이전 대화 기록, `outputs/` 복원)
4. DB 작업용 Supabase 연결 (개발 DB)

   ```powershell
   npx.cmd supabase login
   npx.cmd supabase link --project-ref symnrjcgtltcgizwbaax
   npm.cmd run db:status
   ```

5. `npm.cmd run dev` 후 http://localhost:8080 확인

`.env`와 대화 기록에는 비밀키가 들어 있다. GitHub, 메신저, 공개 링크로 옮기지 말 것.
