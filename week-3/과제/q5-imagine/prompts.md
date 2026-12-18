# 「이미지 개 잘만드는 AI」로 만든 그림 프롬프트

세 그림 모두 아래 설정으로 만들었습니다.

- 이미지 모델: Fal `fal-ai/flux/schnell` (4단계, 한 번에 4장)
- 영어 프롬프트 변환: Claude `claude-opus-5-5`. 한국어 프롬프트를 FLUX용 영어 프롬프트로 바꾼 뒤 보냄
- 비율 1:1 (1024×1024), 스타일 「기본」 (프롬프트 뒤에 붙는 스타일 문구 없음)

각 그림의 「한국어 프롬프트」는 화면 입력창에 적은 문장이고, 「영어 프롬프트」는 FLUX에 실제로 보낸 문장입니다.

---

## 1. ILCA 7 요트 레이스

> 2026-12-18 오후 2:44 생성

**한국어 프롬프트**

```text
바다에서 ilca7요트를 타는데 파도도 높고, 강풍이 불어서 배 주변으로 물이 역동적으러 튀는 이미지, 주변에는 수십척의 ILCA7 보트가 경쟁을 하고있음
```

**영어 프롬프트 (FLUX에 보낸 문장)**

```text
Dramatic action photograph of a sailor hiking hard on an ILCA 7 dinghy racing through high waves and strong gale winds, spray exploding dynamically around the hull, dozens of ILCA 7 sailboats competing nearby in a crowded regatta, low-angle shot from water level, Canon EOS R5, 70-200mm lens, fast shutter freezing water droplets, overcast stormy sky, intense competitive mood
```

**같이 만들어진 4장**

- https://v3b.fal.media/files/b/0ab6e0d5/KXIBj10MOFfiKU0D7hsOZ.jpg
- https://v3b.fal.media/files/b/0ab6e0d5/cbExIEWqwWk3FuDsAMTes.jpg
- https://v3b.fal.media/files/b/0ab6e0d5/noIExgoY42KVTJeXv_fD5.jpg
- https://v3b.fal.media/files/b/0ab6e0d5/ynfL8BkW7CEH13tB4dZqt.jpg

---

## 2. UFC 링에서 싸우는 슈나우저와 고양이

> 2026-12-18 오후 2:48 생성 (두 번째 시도. 오후 2:30에 만든 첫 번째 시도는 서버를 다시 켤 때 사라짐)

**한국어 프롬프트**

```text
강아지와 고양이가 사람의 몸처럼 서서 싸우고있다. UFC링에서. 이기는쪽은 강아지이고, 고양이가 넉다운 직전이다. 강아지가 주먹을 휘두르는 장면. 강아지는 털이 짧은 슈나우저. 역동적인 액션씬으로 구성
```

**영어 프롬프트 (FLUX에 보낸 문장)**

```text
A short-haired schnauzer and a cat standing upright like human fighters inside a UFC octagon cage, the schnauzer throwing a powerful punch that connects with the staggering cat on the verge of being knocked out. Dynamic action scene, low-angle shot, motion blur, flying sweat droplets, harsh overhead arena spotlights, dark roaring crowd in the background, intense high-energy atmosphere, cinematic composition.
```

**같이 만들어진 4장**

- https://v3b.fal.media/files/b/0ab6e0e9/g9koRBavu9iRwEWEyMVsz.jpg
- https://v3b.fal.media/files/b/0ab6e0e9/946is6D3gfH_Xwpv2y-Co.jpg
- https://v3b.fal.media/files/b/0ab6e0e9/j9myoQ6vJIZ8SYnvPTThy.jpg
- https://v3b.fal.media/files/b/0ab6e0e9/oi_zrikHuWU67CpurzELA.jpg

---

## 3. 고속도로에서 수퍼카와 나란히 달리는 골든 리트리버

> 2026-12-18 오후 2:22 생성 (영어 변환을 넣은 뒤의 두 번째 시도. 첫 시도는 한국어 그대로 보내져 엉뚱한 그림이 나옴)

**한국어 프롬프트**

```text
고속도로에서 수퍼카들과 나란히 달리는 리트리버 이미지를 사실적으로 그려줘
```

**영어 프롬프트 (FLUX에 보낸 문장)**

```text
Photorealistic action photograph of a golden retriever sprinting at full speed in the lane beside sleek supercars on an open highway, ears flapping, fur rippling in the wind, low tracking shot from a camera car, motion-blurred asphalt and background, warm golden-hour sunlight glinting off the glossy car bodies, energetic joyful mood, shot on Canon EOS R5, 70-200mm lens, f/4, fast shutter, sharp focus on the dog
```

**같이 만들어진 4장**

- https://v3b.fal.media/files/b/0ab6e055/3zrM_fteMD8LHXwzDPlB5.jpg
- https://v3b.fal.media/files/b/0ab6e055/d7y6k_ELm2iLUJt3Ml4vB.jpg
- https://v3b.fal.media/files/b/0ab6e055/Gl9sq8NgR1-doHbeQreCA.jpg
- https://v3b.fal.media/files/b/0ab6e055/aBCDBCSVDr_2JOvoC1g3A.jpg

---

## 다시 그릴 때 참고

- FLUX schnell은 같은 프롬프트라도 매번 다른 그림을 만듭니다. 똑같은 그림이 다시 나오지는 않습니다.
- 영어 프롬프트를 입력창에 그대로 붙여 넣으면 Claude 변환을 건너뛰고 바로 FLUX로 보냅니다. 조금 더 빠르고, 매번 같은 문장으로 그릴 수 있습니다.
- 그림 주소는 Fal 서버에 있는 파일이라, Fal이 파일을 지우면 열리지 않을 수 있습니다.
