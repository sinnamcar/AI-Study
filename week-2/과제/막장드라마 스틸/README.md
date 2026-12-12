# 막장드라마 《공용 템플릿》 스틸 생성

레퍼런스(한국 드라마 공식 스틸 콜라주)와 같은 톤을 목표로, fal.ai에서 두 모델에 **같은 프롬프트**를 넣어 비교했다.

| 파일 | 모델 (fal endpoint) | 설정 | 크기 | 생성 시간 |
|---|---|---|---|---|
| `still_seedream-5.5.jpg` | Seedream 5.5 (`bytedance/seedream/v5.5/text-to-image`) | image_size 2304×1536 | 2304×1536 | 약 27초 |
| `still_nano-banana-3.jpg` | Nano Banana 3 (`google/nano-banana-3`) | aspect_ratio 3:2, resolution 2K | 2496×1664 | 약 18초 |

## 장면
1화 S#4 변형: 〈트렌디킹TV〉 유리 회의실. 오른쪽 강도윤 대표가 손바닥을 펴며 "그거 공용 템플릿인데요?" 하듯 여유롭게 웃고,
왼쪽 유채널은 노트북에 손을 얹은 채 차갑게 바라본다. 테이블 위엔 캡처 증거 파일철, 벽엔 500K 실버 버튼.

## 레퍼런스에서 뽑은 톤
- 큰 통유리창으로 들어오는 밝은 자연광(하이키), 부드럽고 대비 낮은 빛
- 깨끗한 흰색 + 검정 수트, 자연스러운 따뜻한 피부톤
- 얕은 심도, 얼굴에 선명한 초점, 85mm 눈높이 앵글
- 연출된 듯 자연스러운 대화 중 순간 (현장 스틸 작가 느낌)

레퍼런스 사진은 모델에 직접 넣지 않았다. 실제 배우 얼굴이 결과에 섞이지 않게 하려고, 톤만 글로 옮겨 프롬프트로 썼다.

## 프롬프트
```
Official press still from a premium Korean TV drama, photographed on set by a unit stills photographer. Bright high-key natural daylight pouring through floor-to-ceiling windows of a modern glass office tower, blurred green trees and city buildings outside. Soft diffused window light, low contrast, airy clean whites, deep but not crushed blacks, gentle warm natural skin tones, subtle film-like color grade, crisp focus on faces with shallow depth of field, shot on an 85mm lens at eye level, slightly candid mid-conversation moment. Polished, realistic, high-end K-drama look.

Scene: a tense meeting in the glass conference room of a successful YouTube production company. On the right, a confident Korean man in his early 40s, the company CEO, slicked-back black hair, tailored charcoal pinstripe three-piece suit, leans back in his chair with a smug half-smile and one open palm raised as if saying "it's just a common template". On the left, facing him across the long white meeting table, a calm Korean man in his late 20s, a video creator, wavy messy dark hair, thin round wire glasses, black hoodie under a simple black blazer, sits upright with a quiet, cold, determined expression, one hand resting on a closed silver laptop; a thick printed folder of screenshots lies on the table between them. Behind the CEO, a framed silver creator award plaque on the wall reading 500K. Neat notebooks, a tablet and pens on the table.

Both men are fictional characters and must not resemble any real celebrity. Single photograph, no collage, no captions, no subtitles, no logos, no watermark, no on-image text other than the small 500K plaque.
```

API 키는 `AI Study/.env`의 `FAL_API_KEY`에서 읽었다 (`.env`는 `.gitignore`로 Git 제외).
