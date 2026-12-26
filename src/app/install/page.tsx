import type { Metadata } from "next";
import { Icon, Logo } from "@/components/icons";
import { downloads } from "@/lib/downloads";
import styles from "./install.module.css";

export const metadata: Metadata = {
  title: "다운로드와 설치 | 오늘도 한 알",
  description: "윈도우 PC에 기록을 저장하고, 아이폰과 연결해 단축어 위젯으로 오늘의 습관을 체크하세요.",
};

const home = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/";

function Device({ phone = false }: { phone?: boolean }) {
  return (
    <svg aria-hidden="true" width="112" height="100" viewBox="0 0 112 100" fill="none">
      <ellipse cx="56" cy="88" rx={phone ? 34 : 47} ry="5" fill={phone ? "#edd1d7" : "#ddd2ef"}/>
      {phone ? <g transform="rotate(8 56 50)">
        <rect x="30" y="4" width="51" height="84" rx="12" fill="#a74b74"/>
        <rect x="33" y="7" width="45" height="77" rx="9" fill="#fffaf8"/>
        <path d="M50 11h11M50 80h11" stroke="#a74b74" strokeWidth="3" strokeLinecap="round"/>
        <rect x="37" y="18" width="37" height="34" rx="7" fill="#ffe2ea"/>
        <circle cx="55.5" cy="35" r="11" fill="#e47198"/>
        <path d="m50 35 4 4 7-8" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M42 61h27m-27 8h16" stroke="#ecc4d0" strokeWidth="5" strokeLinecap="round"/>
      </g> : <>
        <path d="M48 62h16l4 21H44Z" fill="#b99bdb"/>
        <rect x="35" y="81" width="42" height="6" rx="3" fill="#8a62bc"/>
        <rect x="7" y="12" width="98" height="59" rx="9" fill="#8056b0"/>
        <rect x="11" y="16" width="90" height="47" rx="6" fill="#fffaff"/>
        <g transform="translate(37 19)"><Logo/></g>
        <circle cx="56" cy="67" r="1.6" fill="#ecdcff"/>
      </>}
      <path d="M91 10q0 9 8 10-8 1-8 10-1-9-9-10 8-1 9-10M18 65q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8" fill="#f7b950"/>
    </svg>
  );
}

export default function Install() {
  return (
    <>
      <header className="site-head">
        <div className={"bar " + styles.bar}>
          <a className={"brand " + styles.brand} href={home}><Logo/>오늘도 한 알</a>
          <a className={styles.back} href={home}><Icon name="back" size={16}/>습관 달력으로</a>
        </div>
      </header>
      <main className={styles.page}>
        <div className={styles.intro}>
          <h1>다운로드와 설치</h1>
          <p>윈도우 PC에 기록을 저장하고 아이폰에서 체크해요.</p>
        </div>
        <div className={styles.cards}>
          <section>
            <div><h2>윈도우 프로그램</h2><p>Windows 10·11 (x64) · ZIP 약 34MB</p></div>
            <Device/>
            <a href={downloads.windows} download><Icon name="download"/>윈도우용 다운로드</a>
          </section>
          <section>
            <div><h2>아이폰 단축어</h2><p>홈 화면에서 습관 체크 · 약 22KB</p></div>
            <Device phone/>
            <a href={downloads.shortcut} download><Icon name="download"/>단축어 다운로드</a>
          </section>
        </div>
        <div className={styles.steps}>
          <h2>처음이라면 이 순서로 따라 하세요</h2>
          <p>먼저 윈도우 프로그램을 열고 아이폰을 연결한 뒤 단축어를 추가하세요. 두 기기는 같은 집 Wi-Fi를 사용해야 해요. PC는 같은 공유기에 유선으로 연결해도 됩니다.</p>
          <aside>
            <strong>이미 기록한 습관이 있나요?</strong>
            <p>먼저 <a href={home}>기존 달력</a>에서 <b>설정 → 백업 저장</b>을 눌러 파일을 보관하세요. 두 기기에 각각 기록했다면 두 곳 모두 백업하세요. 새 PC 화면에서 <b>설정 → 파일 불러오기 → 기록 합치기</b>를 눌러 백업을 하나씩 가져오세요.</p>
          </aside>
          <section>
            <h3>윈도우에서 프로그램 열기</h3>
            <ol>
              <li>PC에서 <a download href={downloads.windows}>윈도우용 ZIP</a>을 받으세요. 파일 탐색기의 <b>다운로드</b> 폴더에서 파일을 오른쪽 클릭해 <b>모두 압축 풀기</b>를 선택하세요.</li>
              <li>압축을 푼 폴더에서 <b>OneGrape → windows → start.cmd</b>를 두 번 클릭하세요. 파일 이름이 둘 다 <b>start</b>로 보이면 유형이 <b>Windows 명령 스크립트</b>인 파일을 고르세요.</li>
              <li>네트워크 선택 화면이 나오면 집 공유기에 연결된 Wi-Fi 또는 이더넷을 고르세요. 방화벽은 신뢰하는 <b>개인 네트워크</b>만 허용하세요.</li>
              <li>브라우저에 새 달력이 열리면 성공입니다. 동기화하려면 실행 창을 열어 두세요. PC를 다시 켜면 <b>start.cmd</b>를 다시 실행하세요.</li>
            </ol>
          </section>
          <section>
            <h3>아이폰에서 PC 인증서 확인하기</h3>
            <ol>
              <li>방금 열린 <b>PC 달력 → 설정 → QR 만들기</b>를 누르세요. 첫 번째 QR을 아이폰 카메라로 찍고 Safari에서 인증서 다운로드를 허용하세요.</li>
              <li>아이폰 <b>설정 → 일반 → VPN 및 기기 관리</b>에서 다운로드한 프로파일의 세부 사항을 여세요. <b>OneGrape</b> 인증서의 SHA-256 지문을 PC 화면과 한 글자씩 비교하세요.</li>
              <li>모두 일치할 때만 설치하세요. <b>설정 → 일반 → 정보 → 인증서 신뢰 설정</b>에서 방금 확인한 인증서의 전체 신뢰를 켜세요. <a href="https://support.apple.com/ko-kr/102390">Apple 안내 보기</a></li>
            </ol>
            <p className={styles.caution}>신뢰 설정은 아이폰 전체에 적용됩니다. 지문이 다르거나 확인할 수 없으면 설치를 중단하세요. 이 공개 페이지에서는 인증서를 배포하지 않습니다.</p>
          </section>
          <section>
            <h3>두 기기의 번호를 맞춰 연결하기</h3>
            <ol>
              <li>PC에서 <b>인증서 확인 완료</b>를 누르고 두 번째 QR을 촬영하세요. 아이폰에서 열린 PC 주소에 인증서 경고가 없으면 <b>연결 요청</b>을 누르세요.</li>
              <li>아이폰과 PC의 <b>6자리 확인 번호</b>가 같을 때만 PC에서 <b>연결 승인</b>을 누르세요. 요청은 한 번만 쓸 수 있고 5분 뒤에 만료됩니다.</li>
              <li>아이폰에 <b>동기화 완료</b>가 보이면 습관을 하나 만들어 보세요. PC 화면에도 같은 습관이 나타납니다.</li>
            </ol>
            <details>
              <summary>홈 화면에 앱을 추가해서 쓰려면?</summary>
              <p>Safari에서 PC 주소를 연 뒤 공유 → 홈 화면에 추가를 누르세요. 새 아이콘을 열고 설정에서 PC의 <b>8자리 연결 번호</b>를 입력하면 QR 대신 연결을 요청할 수 있어요. Safari에서 이미 승인했다면 PC에서 새 QR을 만들어 새 번호를 사용하세요.</p>
            </details>
          </section>
          <section>
            <h3>아이폰에 단축어 위젯 추가하기</h3>
            <ol>
              <li>PC와 연결된 아이폰 달력에서 <b>설정 → 아이폰 단축어 위젯</b>을 열고 습관을 선택한 다음 <b>단축어 키 만들기</b>를 누르세요. 설정 창은 열어 두세요.</li>
              <li>아이폰으로 <a download href={downloads.shortcut}>단축어 파일</a>을 받으세요. 바로 열리지 않으면 <b>파일 → 다운로드</b>에서 <b>grape-check.shortcut</b>을 누르세요.</li>
              <li>첫 질문에는 <b>PC 주소</b>, 두 번째에는 <b>습관 키</b>를 붙여 넣고 추가하세요. 이 키로 습관을 체크할 수 있으니 다른 사람에게 공유하지 마세요.</li>
              <li>아이폰 홈 화면의 빈 곳을 길게 누르고 <b>편집 → 위젯 추가 → 단축어</b>를 고르세요. 위젯을 길게 눌러 <b>위젯 편집</b>에서 만든 단축어를 선택하세요. <a href="https://support.apple.com/ko-kr/guide/shortcuts/apd029b36d05/ios">Apple 안내 보기</a></li>
            </ol>
            <p className={styles.tip}>위젯을 누르면 오늘 기록이 한 번만 채워져요. PC가 꺼져 있거나 외출 중이라면 미리 연결한 웹 앱에 기록하고 집에 돌아와 앱을 다시 여세요.</p>
          </section>
        </div>
        <section className={styles.help}>
          <h2>설치가 잘 안 되나요?</h2>
          <details><summary>PC에서 QR 만들기가 안 보여요</summary>
            <p>공개 사이트는 다운로드와 브라우저 기록용이에요. 압축을 푼 뒤 <b>start.cmd</b>를 실행해서 열린 PC 달력에서 설정을 누르세요. PC 전용 주소는 다른 사람에게 보내지 마세요.</p>
          </details>
          <details><summary>윈도우에서 실행을 차단했어요</summary>
            <p>출처가 확실하지 않으면 중단하세요. 이 프로그램은 Windows용 서명이 없는 스크립트를 포함합니다. 회사나 학교 PC는 관리자에게 확인하세요. 보안 설정을 끄지 마세요.</p>
          </details>
          <details><summary>연결 시간이 지났거나 PC가 안 보여요</summary>
            <p>PC가 절전 상태인지, 두 기기가 같은 집 공유기에 연결돼 있는지 확인하세요. 아이폰의 로컬 네트워크 접근을 허용하고 PC에서 새 QR을 만드세요. 게스트 Wi-Fi에서는 연결이 제한될 수 있어요.</p>
          </details>
          <details><summary>기록과 연결을 관리하려면?</summary>
            <p>PC 파일은 <code>%LOCALAPPDATA%\OneGrape\journal.json</code>에 저장됩니다. 설정에서 연결된 기기와 단축어 키를 해제할 수 있어요. 사용을 중단할 때는 아이폰에서도 해당 OneGrape 인증서 신뢰를 끄고 프로파일을 제거하세요.</p>
          </details>
        </section>
        <footer className={styles.footer}>
          <a href={home}>달력으로 돌아가기</a>
          <a href={downloads.checksums}>파일 무결성 확인용 SHA-256</a>
        </footer>
      </main>
    </>
  );
}
