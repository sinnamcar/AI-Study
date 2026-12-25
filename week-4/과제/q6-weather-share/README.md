# 경주 날씨 · 오늘 뭐 입지?

4주차 과제 6번. 수업에서 만든 날씨앱을 휴대폰용으로 업그레이드했어요.

## 배포 주소

👉 **https://q6-weather-share-tau.vercel.app**

## 무엇을 하나요

- **경주 날씨:** 지금 기온·날씨와 오늘 최고·최저 기온을 보여 줘요.
- **「오늘 뭐 입지?」:** 서버가 `내옷장.md`를 읽고 기온에 맞는 옷을 한 줄로 추천해요. 우산이 필요한지도 알려 줘요.
- **날씨 캐릭터:** 맑음·비·눈에 맞는 구름 캐릭터 그림(`images/`)을 보여 줘요. 그림은 ChatGPT로 만들었어요.
- **휴대폰 화면**에 맞춰 만들었어요.

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `index.html` | 화면. API 키 없이 우리 서버(`/api/today`)에만 물어봐요 |
| `server.js` | OpenWeather에서 날씨를 받고, 옷을 골라 줘요 |
| `내옷장.md` | 내 옷 목록 (`- 옷 이름 \| 종류 \| 최저~최고 기온`) |
| `images/` | 날씨 캐릭터 그림 3장 (`sunny.png`, `rain.png`, `snow.png`) |
| `vercel.json` | Vercel 배포 설정 |

## 내 컴퓨터에서 실행하기

1. `.env.example`을 복사해 `.env`를 만들고 `OPENWEATHER_API_KEY`에 키를 넣어요.
2. `npm install` 후 `npm start`
3. http://localhost:3011 을 열어요.

날씨 API 키는 코드에 넣지 않고 `.env`(내 컴퓨터)와 Vercel 환경변수(배포 서버)에만 넣어요.
