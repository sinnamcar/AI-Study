# skill-frame: 이미지 여러 장을 한 장의 액자로

여러 장의 사진이나 그림을 한 장으로 합쳐, 벽에 걸린 액자처럼 꾸며 주는 Claude 스킬입니다.
`skill-creator` 스킬을 사용해 만들었습니다.

![결과 예시: 1, 3, 4번 사진을 금색 액자에 합친 모습](액자_134.png)

## 한눈에 보기

| | |
|---|---|
| **스킬이 하는 일** | 이미지를 액자 안에 넣는다 |
| **설치하는 법** | Claude에게 "skill-frame 스킬을 설치해줘"라고 말한다 |
| **잘 되는 말** | "어느 폴더에 있는 이미지를 합쳐줘" |

## 스킬 설치하는 법

Claude Code에서 설치하고 싶은 프로젝트를 열고, 아래 문장을 복사해서 Claude에게 그대로 보내면 됩니다.
코드 상자 오른쪽 위의 복사 버튼을 누르면 한 번에 복사돼요.

```
https://github.com/sinnamcar/AI-Study 저장소의 week-3/과제/q2-my-skill/skill-frame 에 있는 스킬을 이 프로젝트 .claude/skills 에 설치해줘
```

스킬 폴더 주소만 필요하면 이 링크를 복사하세요.

```
https://github.com/sinnamcar/AI-Study/tree/main/week-3/과제/q2-my-skill/skill-frame
```

설치가 끝나면 프로젝트에 `.claude/skills/skill-frame/` 폴더가 생깁니다. 새 대화를 열고 "마이스킬 폴더에 있는 이미지를 액자에 넣어줘"처럼 말하면 바로 써요.
Windows 전용입니다. Windows에 기본으로 있는 PowerShell로 동작해서 따로 설치할 프로그램은 없어요.

## 무엇을 하나요

- 이미지 여러 장을 격자, 가로 한 줄, 세로 한 줄로 배치합니다.
- 사진 둘레에 흰 매트를 두르고, 바깥에 액자 테를 그립니다.
- 액자 테는 나무, 짙은 나무, 검정, 흰색, 금, 은 중에서 고를 수 있습니다.
- 아래쪽 금색 명판에 제목을 넣을 수 있습니다. 한글도 됩니다.
- 벽 배경색과 그림자를 넣어 실제로 벽에 걸린 느낌을 냅니다.

## 폴더 구성

```
q2-my-skill/
├── README.md               이 문서
├── skill-frame/            스킬 본체
│   ├── SKILL.md            Claude가 읽는 스킬 설명서 (언제, 어떻게 쓰는지)
│   └── scripts/
│       └── frame_collage.ps1   실제로 이미지를 합치는 스크립트
├── 1.png ~ 4.png           테스트용 원본 사진
├── 액자.png                결과 1: 4장, 검정 액자, 2×2
├── 액자_134.png            결과 2: 1·3·4번, 금색 액자, 가로 한 줄
└── 에이전트 대화캡쳐.png    작업 대화 캡처
```

## 설치 없이 동작하는 이유

이 컴퓨터에는 Python이 없어서, Windows에 기본으로 들어 있는 PowerShell과 .NET 그림 기능(System.Drawing)만으로 만들었습니다.
따로 설치할 프로그램이 없고, Windows라면 바로 실행됩니다.

## 사용 방법

### 1. Claude에게 말로 부탁하기

`skill-frame` 폴더를 프로젝트의 `.claude/skills/` 안에 복사해 두면, Claude가 이런 말에 이 스킬을 자동으로 씁니다.

- "마이스킬 폴더에 있는 이미지 4개를 액자에 넣어줘"
- "사진 중에 1, 3, 4번만 합쳐줘"
- "금색 액자로 바꿔줘"

### 2. 직접 실행하기

PowerShell에서 아래처럼 실행합니다.

```powershell
powershell -ExecutionPolicy Bypass -File .\skill-frame\scripts\frame_collage.ps1 -Images ".\1.png,.\3.png,.\4.png" -Layout row -Style gold -Wall "#D9D4CC" -Title "Supercar Collection" -Output ".\액자_134.png"
```

폴더 안의 이미지를 전부 쓰려면 `-Images` 대신 `-Folder .\사진폴더`를 씁니다.

## 주요 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `-Images` | | 합칠 파일들, 쉼표로 구분. 적은 순서대로 배치 |
| `-Folder` | | 폴더 안 이미지 전부, 파일 이름 순서 |
| `-Output` | (꼭 필요) | 결과 파일 경로, `.png` 또는 `.jpg` |
| `-Layout` | `auto` | `auto`, `grid`(격자), `row`(가로 한 줄), `column`(세로 한 줄) |
| `-Columns` | 자동 | 격자일 때 열 수 |
| `-Style` | `wood` | `wood`, `walnut`, `black`, `white`, `gold`, `silver` |
| `-Fit` | `cover` | `cover`는 칸을 꽉 채우게 가장자리를 자르고, `contain`은 자르지 않고 전체를 보여줌 |
| `-Title` | 없음 | 명판에 넣을 문구 |
| `-Wall` | 없음 | 벽 배경색. 비우면 배경이 투명 |
| `-CellWidth` | 600 | 사진 한 칸의 가로 크기(px) |
| `-MatWidth` | 80 | 흰 매트 폭. 0이면 매트 없음 |
| `-FrameWidth` | 70 | 액자 테 두께 |

## 결과물

| 4장, 검정 액자, 2×2 | 1·3·4번, 금색 액자, 가로 한 줄 |
|---|---|
| ![액자](액자.png) | ![액자_134](액자_134.png) |

## 만들면서 고친 문제

- `-File`로 실행하면 쉼표로 적은 이미지 목록이 한 덩어리로 넘어와서, 스크립트 안에서 쉼표로 다시 나누도록 고쳤습니다.
- PowerShell은 변수 이름의 대소문자를 구분하지 않아, 글꼴 변수(`$font`)가 글꼴 이름 옵션(`$Font`)을 덮어쓰는 문제가 있었습니다. 변수 이름을 `$titleFont`로 바꿨습니다.
- 한글 제목이 깨지지 않도록 스크립트를 UTF-8(BOM 포함)으로 저장했습니다. Windows PowerShell 5.1은 BOM이 없으면 한글을 잘못 읽습니다.
- 명판 글씨가 작아 보여서 크기를 키웠습니다.

## 참고

- `.webp` 이미지는 읽지 못합니다. png나 jpg로 바꿔서 넣어 주세요.
- 경로에 공백이나 한글이 있으면 큰따옴표로 감싸야 합니다.
