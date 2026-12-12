# SokDak · 속닥

**학생이 채널톡으로 질문하면 속닥이 강의 자료를 바탕으로 답합니다. 교수자가 직접 확인할 질문은 따로 알려줍니다.**

🏆 **2025 Channel.io HACKY-TALKY 해커톤 2위** · 2025년 11월 · 팀 프로젝트

[English](README.en.md) · [질문 처리 코드](backend/app/services/openai_service.py#L180-L264) · [교수자 화면](frontend/src/LectureNotesScreen.jsx)

## 어떤 질문에 교수자가 답해야 할까?

머신러닝 수업에서 두 학생이 채널톡으로 질문합니다. 한 학생은 방금 들은 설명을 놓쳤고, 다른 학생은 과제 제출 기한을 연장하고 싶습니다.

| 학생의 질문 | 속닥이 하는 일 |
| --- | --- |
| “검증 데이터는 어디에 쓴다고 하셨죠?” | 강의 자료와 전사문을 바탕으로 답변을 생성합니다. 일반 질문으로 분류되면 질문 목록에만 추가합니다. |
| “이번 과제 제출 기한을 연장할 수 있나요?” | 수업 운영에 관한 질문으로 판단하면 교수자에게 별도 알림을 보내고, 화면에 확인할 질문 수를 표시합니다. |

두 질문 모두 AI 답변을 생성합니다. 교수자 확인 표시는 **추가 알림**이며, 답변 전송을 보류하거나 기한 연장을 승인하는 기능은 없습니다.

## 질문 한 건이 처리되는 과정

1. **강의 준비** — 교수자가 PDF를 올리고 강의를 시작합니다. 서버는 PDF에서 추출한 텍스트와 수업 중 들어온 전사문을 강의별로 저장합니다.
2. **질문 접수** — 채널톡의 `UserMessage` 웹훅이 들어오면 가장 최근에 시작한 활성 강의에 질문을 연결합니다.
3. **분류와 답변** — 먼저 `deadline`, `grading` 같은 영어 키워드를 확인합니다. 일치하는 단어가 없으면 언어 모델이 질문을 읽고 교수자의 판단이 필요한지 분류합니다. 답변 생성에는 강의 자료와 전사문을 함께 사용합니다.
4. **교수자 알림** — 질문과 답변을 SQLite에 저장한 뒤 WebSocket으로 화면을 갱신합니다. 교수자 화면에는 질문이 나온 시점의 강의 요약을 표시합니다. AI는 요약 전의 강의 맥락을 바탕으로 답변을 생성합니다.

```mermaid
sequenceDiagram
    participant S as 학생 (채널톡)
    participant B as FastAPI
    participant D as SQLite
    participant I as 교수자 (React)
    S->>B: 질문 전송
    B->>D: 질문 저장
    B->>B: 질문 분류 및 답변 생성
    B->>D: 답변과 교수자 확인 여부 저장
    alt 교수자 확인 요청
        B-->>I: important_question
    else 일반 질문
        B-->>I: new_question
    end
    B-->>S: AI 답변 전송
```

## 로컬에서 질문 두 개 보내기

Python과 pip를 준비하세요. 교수자 화면도 실행하려면 Node.js와 npm이 필요합니다.

채널톡 계정과 마이크 없이 FastAPI 문서 화면에서 질문 처리를 확인할 수 있습니다. 아래 예제는 가상의 강의 자료를 사용합니다. 실제 모델 호출에는 OpenAI API 키가 필요하며 요금이 발생할 수 있습니다.

### 1. 백엔드 실행

저장소 루트에서 시작합니다. 아래 명령은 macOS와 Linux 기준입니다.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Windows PowerShell에서는 `python -m venv .venv`로 환경을 만들고 `.\.venv\Scripts\Activate.ps1`로 활성화합니다.

백엔드를 실행할 터미널에 `OPENAI_API_KEY` 환경 변수를 설정하세요. 또는 `backend/.env`에 같은 이름으로 지정하고 파일은 커밋에서 제외하세요. 기본 SQLite 설정을 그대로 사용합니다.

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. 가상 강의 시작

[API 문서](http://127.0.0.1:8000/docs)에서 **POST `/api/lectures/start`** → **Try it out**을 선택합니다. 아래 내용을 입력하고 **Execute**를 누른 뒤 응답의 `id`를 기록합니다.

```json
{
  "professor_id": "demo",
  "title": "ML 101",
  "materials": "We use the validation set to choose hyperparameters. The test set is reserved for final evaluation."
}
```

### 3. 같은 강의에 질문 두 개 보내기

**POST `/api/webhooks/test-question`**의 `question_text`에 아래 문장을 하나씩 넣고 실행합니다.

| 입력 | 확인할 내용 |
| --- | --- |
| `What do we use the validation set for?` | `result.answer`가 강의 자료에 나온 하이퍼파라미터 선택을 설명하는지 확인합니다. 분류 결과는 모델에 따라 달라질 수 있습니다. |
| `Can I get an extension on the assignment deadline?` | 영어 키워드 규칙에 따라 `result.should_be_answered`가 `1`로 표시되는지 확인합니다. |

`0`은 일반 질문, `1`은 교수자 확인 요청입니다. 테스트 경로는 채널톡에 메시지를 보내지 않습니다. 마치면 **POST `/api/lectures/{lecture_id}/stop`**에 앞서 받은 강의 ID를 입력해 종료합니다.

### 4. 교수자 화면 살펴보기

별도 터미널에서 저장소 루트로 이동해 실행합니다.

```bash
cd frontend
npm ci
npm run dev
```

[교수자 화면](http://localhost:3000)에서 **Start Class** → PDF 선택 → **Start Lecture** 순으로 새 강의를 시작합니다. 강의 화면을 열어 둔 채 3단계의 두 질문을 다시 보내고, 질문 목록과 확인할 질문 수를 살펴보세요. 종료할 때는 새 강의의 ID를 사용하세요.

## 채널톡 연동

실제 채널톡과 연동하려면 백엔드에 `CHANNEL_TALK_ACCESS_KEY`와 `CHANNEL_TALK_SECRET`을 설정하고, `UserMessage` 이벤트가 `POST /api/webhooks/channeltalk`로 전달되도록 등록합니다. [웹훅 처리 코드](backend/app/api/webhooks.py#L66-L130)는 접수 결과를 먼저 반환하고 백그라운드에서 질문을 처리합니다.

## 시연 범위와 한계

- **동시 수업** — 채널톡 웹훅과 테스트 질문은 가장 최근에 시작한 활성 강의에 연결됩니다. 시연할 때는 강의를 하나만 열어 두세요.
- **음성 전사** — 현재 [녹음 컴포넌트](frontend/src/components/WhisperRecorder.jsx)는 영어 음성을 가정하고 브라우저에서 전사 API를 직접 호출합니다. 위 예제는 음성 입력을 사용하지 않습니다. 공개 배포 전에는 전사 요청과 API 키 처리를 서버로 옮겨야 합니다.
- **강의 분석** — [분석 화면](frontend/src/LectureAnalysisScreen.jsx)에 보이는 통계와 내보낸 PDF는 시연용 샘플 데이터입니다.
- **데이터** — 강의 자료와 질문은 답변 생성을 위해 외부 모델로 전송될 수 있습니다. 시연에는 가상 자료를 사용하세요.

## 라이선스

MIT License · 2025 채널톡 해커톤 프로젝트
