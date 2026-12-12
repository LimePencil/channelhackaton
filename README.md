# SokDak · 속닥

**Students ask questions in Channel Talk. SokDak answers using the lecture materials and alerts instructors when a question needs their attention.**

🏆 **2nd place · 2025 Channel.io HACKY-TALKY Hackathon** · November 2025 · Team project

[한국어](README.ko.md) · [Question processing](backend/app/services/openai_service.py#L180-L264) · [Instructor view](frontend/src/LectureNotesScreen.jsx)

## Which questions need the instructor?

Two students send messages during a machine learning lecture. One missed a definition. The other needs a decision about an assignment.

| Student question | What SokDak does |
| --- | --- |
| “What do we use the validation set for?” | Uses the lecture materials and transcript to generate an answer. If classified as routine, the question appears in the list without a separate alert. |
| “Can I get an extension on the assignment deadline?” | Flags the request for the instructor and updates the number of questions that need attention. |

SokDak generates an AI response in both cases. **The flag is an alert.** It does not hold the reply for approval or grant an extension.

## How a question moves through the system

1. **Prepare the lecture.** The instructor uploads a PDF and starts a session. The backend stores extracted text and incoming transcript segments with the lecture.
2. **Receive a question.** A Channel Talk `UserMessage` webhook links the question to the most recently started active lecture.
3. **Classify and answer.** English keywords such as `deadline` and `grading` trigger instructor review. For other questions, a language model assesses whether the instructor should weigh in. A separate generation step uses the lecture materials and transcript to answer the question.
4. **Notify the instructor.** The backend saves the result in SQLite before sending a WebSocket event. The instructor sees a short summary of the discussion. Answer generation uses the lecture context before summarization.

```mermaid
sequenceDiagram
    participant S as Student (Channel Talk)
    participant B as FastAPI
    participant D as SQLite
    participant I as Instructor (React)
    S->>B: Ask a question
    B->>D: Save the question
    B->>B: Classify and generate an answer
    B->>D: Save the answer and review flag
    alt Instructor review requested
        B-->>I: important_question
    else Routine question
        B-->>I: new_question
    end
    B-->>S: Send the AI response
```

## Try two questions locally

You’ll need Python with pip. The optional instructor view also requires Node.js and npm.

Use the interactive FastAPI docs to try the question flow with fictional course material. You can skip Channel Talk and the microphone. Live model calls require an OpenAI API key and may incur charges.

### 1. Start the backend

From the repository root on macOS or Linux, run the following commands.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

On Windows PowerShell, create the environment with `python -m venv .venv` and activate it with `.\.venv\Scripts\Activate.ps1`.

Set `OPENAI_API_KEY` in the backend terminal or in an untracked `backend/.env` file. Keep the default SQLite settings.

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Start a sample lecture

Open the [interactive API docs](http://127.0.0.1:8000/docs). Select **POST `/api/lectures/start`** → **Try it out**. Paste the following request body, click **Execute**, and save the returned `id`.

```json
{
  "professor_id": "demo",
  "title": "ML 101",
  "materials": "We use the validation set to choose hyperparameters. The test set is reserved for final evaluation."
}
```

### 3. Submit two questions

Open **POST `/api/webhooks/test-question`** and submit each example separately in the `question_text` field.

| Input | What to check |
| --- | --- |
| `What do we use the validation set for?` | Check whether `result.answer` mentions choosing hyperparameters. The review decision can vary with the model. |
| `Can I get an extension on the assignment deadline?` | The keyword rule should set `result.should_be_answered` to `1`. |

A value of `0` means a routine question. A value of `1` requests instructor review. The test endpoint does not send a Channel Talk message. Finish with **POST `/api/lectures/{lecture_id}/stop`**, using the ID from step 2.

### 4. Explore the instructor view

In another terminal, run these commands from the repository root.

```bash
cd frontend
npm ci
npm run dev
```

Open the [instructor dashboard](http://localhost:3000), choose **Start Class**, select a PDF, and click **Start Lecture**. With this new lecture open, send the two test questions again. Check the question list and the review count. Use the new lecture ID when stopping this session.

## Channel Talk integration

For a live integration, configure `CHANNEL_TALK_ACCESS_KEY` and `CHANNEL_TALK_SECRET` on the backend. Send `UserMessage` events to `POST /api/webhooks/channeltalk`. The [webhook handler](backend/app/api/webhooks.py#L66-L130) acknowledges the event before processing the question in the background.

## Demo scope and limitations

- **Concurrent classes** — Both the webhook and the test endpoint use the most recently started active lecture. Keep one lecture active during the demo.
- **Transcription** — The [recorder](frontend/src/components/WhisperRecorder.jsx) assumes English audio and calls the transcription API directly from the browser. The walkthrough skips audio. Move transcription requests and key handling to the server before deploying publicly.
- **Analytics** — The [analysis screen](frontend/src/LectureAnalysisScreen.jsx) and its PDF export use sample data.
- **Data handling** — Lecture content and questions may be sent to an external model. Use fictional material for the demo.

## License

MIT License · Built for the 2025 Channel Talk Hackathon.
