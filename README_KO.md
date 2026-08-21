# 농작 발주몰 완성형 웹앱

이 파일은 GitHub Pages + Supabase 무료 플랜으로 운영할 수 있도록 제작한 B2B 발주몰입니다.

## 실제 포함 기능
- 공개 상품목록
- 로그인 전 공급가 비공개
- 이메일 회원가입 / 로그인
- 사업자·담당자 정보 저장
- 로그인 후 대시보드
- 상품 상세 / 발주 수량 / 주문 저장
- 주문관리
- CS 접수·조회
- 정산 조회
- 공지사항
- CSV(엑셀 호환) 상품목록 다운로드
- 관리자 권한 기반 DB 구조
- 모바일 대응

## 1. Supabase 만들기
1) https://supabase.com 에서 무료 계정 생성
2) New project 생성
3) SQL Editor 열기
4) 이 폴더의 `schema.sql` 전체 붙여넣기 후 Run
5) Project Settings > API 에서
   - Project URL
   - anon public key
   를 확인

## 2. config.js 수정
`config.js`에서 아래 두 값을 바꾸세요.

SUPABASE_URL: "프로젝트 URL"
SUPABASE_ANON_KEY: "anon public key"

주의: service_role 키는 절대 넣지 마세요.

## 3. GitHub 업로드
저장소 루트에 아래 파일을 올리세요.
- index.html
- styles.css
- app.js
- config.js

GitHub Pages: Settings > Pages > Deploy from a branch > main / root.

## 4. 관리자 지정
회원가입을 한 번 한 뒤 Supabase SQL Editor에서 아래 실행:
update public.profiles
set role='admin', approved=true
where id=(select id from auth.users where email='관리자이메일@example.com');

## 참고
기존 발주오라의 로고/문구/소스코드 복제가 아니라, 동일한 유형의 B2B 발주 흐름을 농작용으로 재구성한 시스템입니다.
