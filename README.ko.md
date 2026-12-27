# muse-ai-usage-widget · 0.1.5

Muse, GPT, Claude의 남은 한도를 위젯 하나와 화면 하나에서 봅니다. 라이트·다크 모드와 한국어·영어를 지원합니다. Muse만 있으면 되고, 다른 앱이나 에이전트, 계정은 필요 없습니다. [English](README.md)

**새 Space 전용입니다.** 0.1.3과 서버 요청 형식과 DB 키가 다릅니다. 기존 앱에 덮어쓰지 마세요. 기본은 직접 입력이며, 공식 사용량 자동 조회는 확인되지 않았습니다.

<img src="docs/widget-light.png" width="235" alt="Light widgets"> <img src="docs/widget-dark.png" width="235" alt="Dark widgets">

<details><summary>모바일 화면</summary>

<img src="docs/page-mobile-light.png" width="225" alt="Light dashboard"> <img src="docs/page-mobile-dark.png" width="225" alt="Dark dashboard">

</details>

## Muse에 설치하기

**1. 내 Muse와의 채팅에 아래 글을 붙여 넣으세요.** 이 저장소의 링크나 ZIP 파일도 함께 보내세요.

```text
이 저장소로 AI 사용량 Space를 새로 만들어 줘.
1) widget 디바이스 타깃을 포함한 새 fullstack Space를 만들어. 이미 있는 Space는 바꾸지 마.
2) README의 파일 표대로 프로젝트 파일만 추가하고, 템플릿 파일은 그대로 둬.
3) UsageWidget을 보여 주는 읽기 전용 위젯을 small, medium, large로 선언해 줘. 버튼은 넣지 마.
4) docs/DATA.md에 따라 로그인한 소유자만 읽고 쓸 수 있는 Space별 트랜잭션 저장소와 서버 액션을 연결해. getdashboard로 읽은 scope와 revision으로 빈 저장소에서만 startdemo를 한 번 실행해. demo/mock.json을 shiftMock으로 불러와. 본문과 세 위젯을 두 테마로 보여 줘.
   수동 입력과 삭제는 세 서비스 모두 켜고, 실제 제공 함수가 없는 새로고침과 실제 일정이 없는 자동 업데이트는 숨겨. 위젯은 읽기 전용으로 최신 서버 값을 읽어.
5) 예시 데이터만 써. 계정, 백그라운드 에이전트, 예약 작업은 만들지 마. 실제 사용량은 내가 요청할 때만 연결해.
6) 공개 공유 링크는 만들지 마.
막히는 단계가 있으면 추측하지 말고, 어느 단계가 왜 막혔는지 알려 줘.
```

**2. 파일 배치는 Muse에게 맡기세요.** Space 템플릿마다 경로가 달라서, 표는 역할 기준으로 적었습니다.

| Space에서의 역할 | 추가할 프로젝트 파일 | 템플릿 그대로 둘 것 |
|---|---|---|
| 본문 화면 | `src/` (`src/react.js`의 `UsageMeter` 표시, `src/styles.css` 불러오기) | 앱 시작 파일, API 클라이언트, 빌드 설정 |
| 위젯 | `src/` (`UsageWidget`을 `fill`로 표시) | 위젯 UI kit, 호스트 설정 |
| 서버 액션 | `server/usage-core.js`와 [서버 계약](docs/DATA.md)에 맞춘 어댑터 | 액션 프레임워크 |
| 데이터 | `server/schema.sql`의 테이블 하나 | 데이터베이스 설정 |
| 예시 데이터 | `demo/mock.json`, `demo/mock.js` | |

**3. 예시 화면을 확인하세요.** 지어낸 숫자로 세 서비스가 보이면 됩니다.

**4. 위젯을 추가하세요.** 홈 화면에 Muse 앱의 위젯을 추가하고 이 Space를 고릅니다.

**5. 준비되면 실제 숫자를 쓰세요.** 먼저 Muse에게 `enddemo`를 실행해 달라고 하세요. 예시 데이터만 지워지고 DEMO 표시가 꺼집니다. 데모 중에 입력한 숫자도 예시로 취급해 함께 지우니, 실제 숫자는 그다음에 입력하세요.

| 서비스 | 숫자를 넣는 방법 |
|---|---|
| Muse | 설정에서 직접 입력합니다. 공식 접근이 확인될 때만 `readMuseUsage`로 연결하세요. 그러면 새로고침 버튼도 동작합니다. |
| GPT, Claude | 설정에서 직접 입력합니다. 자동으로 바꾸려면 사용이 허용된 출처의 값을 `savegptusage`나 `saveclaudeusage`로 보내세요. |

연결하지 않은 값은 `—`로 보입니다. 이 패키지는 사용량을 수집하지 않으며 로그인, 토큰, 스크래핑 코드가 없습니다.

> Space의 공개 공유 링크에는 저장된 데이터가 포함될 수 있습니다. 대신 이 저장소를 공유하세요.

**설치 확인** · 데모 종료 후 모든 화면을 다시 열고 DEMO가 사라졌는지 확인합니다. 새 저장소에서 세 서비스의 직접 입력·새로 열기·삭제를 시험하세요. 날짜 입력은 기기 시간 기준입니다. 저장이 불확실하면 다시 조회하고, 화면이 바뀌었으면 새로 엽니다. 자동화 없이 정기 작업과 후보는 비어 있을 수 있습니다. 컴퓨터 데모는 메모리에만 기록하며 새로 열면 초기화됩니다.

## 컴퓨터에서 미리 보기

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

<http://127.0.0.1:8080/demo/>를 여세요. 주소 뒤에 `?view=widget`, `?theme=dark`, `?state=empty`를 붙이면 다른 화면이 보입니다.

## 직접 연결하기

서버는 [docs/DATA.md](docs/DATA.md)의 소유자 확인과 저장소 계약을 따릅니다. 템플릿의 인증된 `call(name, input)`이 JSON 결과를 반환하고 실패하면 예외를 던지도록 연결하세요. 아래 예제의 자바스크립트는 모듈로 불러오세요. 새로고침은 기본으로 제외합니다. 서버에서 선언한 액션만 available에 남기세요.

```html
<link rel="stylesheet" href="./src/styles.css">
<div id="page"></div><div id="widget"></div>
```

```js
import { createActions, fromDashboard, renderUsageMeter, renderUsageWidget } from "./src/index.js";

const available = ["updateusage", "clearusage", "savegptusage", "cleargptusage",
  "saveclaudeusage", "clearclaudeusage", "updatesettings",
  "requestscript", "completescript", "resetcandidate"];
const first = await call("getdashboard", {});
const actions = createActions(call, { scope: first.scope, revision: first.revision, available });
const widget = document.getElementById("widget");
const updateWidget = d => renderUsageWidget(widget, fromDashboard(d), { size: "medium", locale: "ko" });
updateWidget(first);
const meter = renderUsageMeter(document.getElementById("page"), first,
  { actions, locale: "ko", onDashboard: updateWidget });
```

화면을 닫을 때 `meter.destroy()`를 호출하세요. 데모 종료·시작 뒤에는 이전 탭을 닫고 처음부터 다시 조회해 바인딩하세요. 별도 홈 위젯은 표시할 때마다 자체적으로 getdashboard를 조회하고 고정 크기의 부모 안에 fill을 사용하세요. 사용량 데이터에서 SVG를 만들지 말고 신뢰할 수 있는 아이콘만 넣으세요.

React 18 이상에서는 위와 같은 first와 actions를 한 번 만들어 사용합니다. 전환 시 새 값으로 `<Page key={first.scope} first={first} actions={actions} />`를 마운트하세요.

```jsx
import { useState } from "react";
import { UsageMeter, UsageWidget } from "./src/react.js";
import "./src/styles.css";

function Page({ first, actions }) {
  const [data, setData] = useState(first);
  return <>
    <UsageMeter dashboard={data} actions={actions} onDashboard={setData} locale="ko" />
    <UsageWidget dashboard={data} size="medium" theme="light" locale="ko" />
  </>;
}
```

## 검증 범위 및 안전한 사용

0.1.5는 합성 데이터만 사용하는 새 Muse Space에서 설치, 데모 전환, 수동 입력·삭제 및 위젯 렌더링을 확인했습니다. Muse 호스트의 소유자 인증 및 실제 트랜잭션 중간 장애 롤백은 독립 검증하지 못했습니다. 설치 환경에서 이 두 조건을 검증할 수 없으면 데모·읽기 전용으로 유지하고 실제 기록을 연결하지 마세요. `scope`와 `revision`은 인증 자격 증명이 아닙니다.

홈 화면 위젯은 호스트가 최신 데이터를 읽고 다시 렌더링할 때만 갱신됩니다. 리셋 직후에도 이전 캡처가 잠시 남을 수 있으며 실기기 iOS 갱신 주기는 확인하지 못했습니다. 특정 갱신 간격을 보장하지 않습니다.

## 알아 둘 점

- 모르는 값은 추측하지 않고 `—`로 표시합니다. 확인한 지 90분이 넘은 값에는 '오래됨'이 붙습니다.
- 위젯은 새로 고칠 때 찍은 화면이라, 리셋까지 남은 시간이 본문보다 늦을 수 있습니다.
- 색상은 `src/styles.css` 맨 위에서 바꿉니다.

## 내 아이콘 쓰기

글자 아이콘은 임시 아이콘입니다. 로고 사용 조건은 각 회사가 정하므로 서비스 로고는 넣지 않았습니다. 예를 들어 [OpenAI 로고는 허가가 필요합니다](https://openai.com/brand/). 사용 권리가 있는 로고라면 SVG를 이 패키지가 아닌 내 Space에 두고, 본문과 위젯에 같은 객체를 넘기세요.

```jsx
// my-icons.js, 내 Space에만 두세요. 키는 muse, gpt, claude이고 빠진 키는 글자 아이콘으로 보입니다.
export const icons = { muse: `<svg aria-hidden="true" viewBox="0 0 24 24">…</svg>` };

<UsageMeter dashboard={data} actions={actions} onDashboard={setData} icons={icons} />
<UsageWidget dashboard={data} size="medium" icons={icons} />
```

`renderUsageMeter`와 `renderUsageWidget`에도 같은 `icons` 옵션이 있습니다. SVG는 화면에 그대로 삽입되므로 믿을 수 있는 파일만 쓰고, 사용자 입력이나 네트워크에서 받은 글은 넣지 마세요. 설치하는 에이전트가 로고를 알아서 내려받게 하지 마세요. `currentColor`는 라이트·다크 글자색을 따릅니다.

## 테스트

기본 테스트는 Node 내장 모듈만 사용합니다. 브라우저 검사는 개발 의존성과 Chromium이 필요합니다. 별도 폴더를 CAPTURE_DIR로 지정하면 화면을 저장합니다.

```sh
npm install   # Node 22.13 이상
npx playwright install chromium
npm test
npm run test:browser
```

MIT 라이선스입니다. [LICENSE](LICENSE)와 [NOTICE.md](NOTICE.md)를 확인하세요.
