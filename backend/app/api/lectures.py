from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, Request
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel
from app.database import get_db
from app.models.lecture import Lecture, LectureStatus
from app.models.transcription import Transcription
from app.models.question import Question
import asyncio
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# WebSocket connections manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[int, List[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, lecture_id: int):
        await websocket.accept()
        if lecture_id not in self.active_connections:
            self.active_connections[lecture_id] = []
        self.active_connections[lecture_id].append(websocket)
        logger.info(f"🔌 WebSocket connected for lecture {lecture_id}. Total connections: {len(self.active_connections[lecture_id])}")
    
    def disconnect(self, websocket: WebSocket, lecture_id: int):
        if lecture_id in self.active_connections:
            self.active_connections[lecture_id].remove(websocket)
            logger.info(f"🔌 WebSocket disconnected for lecture {lecture_id}. Remaining connections: {len(self.active_connections[lecture_id])}")
    
    async def broadcast(self, message: dict, lecture_id: int):
        if lecture_id in self.active_connections:
            connection_count = len(self.active_connections[lecture_id])
            logger.info(f"📡 Broadcasting to {connection_count} connections for lecture {lecture_id}: {message.get('type')}")
            for connection in self.active_connections[lecture_id]:
                try:
                    await connection.send_json(message)
                    logger.info(f"✅ Sent to connection")
                except Exception as e:
                    logger.warning(f"⚠️ Failed to send to connection: {e}")
        else:
            logger.warning(f"⚠️ No active connections for lecture {lecture_id}")

manager = ConnectionManager()


# Pydantic models
class LectureCreate(BaseModel):
    professor_id: str
    title: str
    description: Optional[str] = None
    materials: Optional[str] = None


class LectureResponse(BaseModel):
    id: int
    professor_id: str
    title: str
    description: Optional[str]
    start_time: datetime
    end_time: Optional[datetime]
    status: str
    materials: Optional[str]
    
    class Config:
        from_attributes = True


class TranscriptionResponse(BaseModel):
    id: int
    lecture_id: int
    text: str
    timestamp: datetime
    start_time: float
    end_time: float
    
    class Config:
        from_attributes = True


@router.post("/start", response_model=LectureResponse)
async def start_lecture(lecture: LectureCreate, db: Session = Depends(get_db)):
    """Start a new lecture session"""
    new_lecture = Lecture(
        professor_id=lecture.professor_id,
        title=lecture.title,
        description=lecture.description,
        materials=lecture.materials,
        status=LectureStatus.ACTIVE
    )
    db.add(new_lecture)
    db.commit()
    db.refresh(new_lecture)
    
    # Register lecture with Whisper service
    from app.services.whisper_service import whisper_service
    whisper_service.start_lecture(new_lecture.id)
    print(f"✅ Lecture {new_lecture.id} ready to receive audio from frontend")
    
    return new_lecture


@router.post("/{lecture_id}/stop", response_model=LectureResponse)
async def stop_lecture(lecture_id: int, db: Session = Depends(get_db)):
    """Stop an active lecture session"""
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    lecture.status = LectureStatus.ENDED
    lecture.end_time = datetime.utcnow()
    db.commit()
    db.refresh(lecture)
    
    # Stop Whisper transcription service
    from app.services.whisper_service import whisper_service
    whisper_service.stop_lecture(lecture_id)
    print(f"✅ Stopped transcription for lecture {lecture_id}")
    
    # Notify connected clients
    await manager.broadcast({
        "type": "lecture_ended",
        "lecture_id": lecture_id
    }, lecture_id)
    
    return lecture


@router.get("/{lecture_id}", response_model=LectureResponse)
async def get_lecture(lecture_id: int, db: Session = Depends(get_db)):
    """Get lecture details"""
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return lecture


@router.get("/{lecture_id}/transcriptions", response_model=List[TranscriptionResponse])
async def get_transcriptions(lecture_id: int, db: Session = Depends(get_db)):
    """Get all transcriptions for a lecture"""
    transcriptions = db.query(Transcription).filter(
        Transcription.lecture_id == lecture_id
    ).order_by(Transcription.start_time).all()
    return transcriptions


@router.post("/{lecture_id}/transcription")
async def receive_transcription(
    lecture_id: int,
    transcription_data: dict,
    db: Session = Depends(get_db)
):
    """
    Receive transcription from frontend (use-whisper library)
    """
    try:
        text = transcription_data.get('text', '')
        segments = transcription_data.get('segments', [])
        
        if not text:
            return {"status": "skipped", "reason": "empty_text"}
        
        # Calculate timing (use segment timing if available)
        lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
        if not lecture:
            raise HTTPException(status_code=404, detail="Lecture not found")
        
        elapsed = (datetime.utcnow() - lecture.start_time).total_seconds()
        
        # If we have segments with timing, use them
        if segments and len(segments) > 0:
            for segment in segments:
                seg_text = segment.get('text', '').strip()
                if seg_text:
                    start_time = segment.get('start', elapsed - 2.0)
                    end_time = segment.get('end', elapsed)
                    
                    # Create transcription
                    transcription = Transcription(
                        lecture_id=lecture_id,
                        text=seg_text,
                        start_time=start_time,
                        end_time=end_time
                    )
                    db.add(transcription)
                    db.commit()
                    db.refresh(transcription)
                    logger.info(f"📝 Transcription saved: ID={transcription.id}, text='{seg_text[:30]}...'")
                    
                    # Broadcast via WebSocket
                    await manager.broadcast({
                        "type": "transcription",
                        "data": {
                            "id": transcription.id,
                            "lecture_id": lecture_id,
                            "text": seg_text,
                            "start_time": start_time,
                            "end_time": end_time
                        }
                    }, lecture_id)
                    logger.info(f"📡 Broadcasted transcription {transcription.id}")
        else:
            # No segments, save as single block
            start_time = max(0, elapsed - 2.0)
            end_time = elapsed
            
            transcription = Transcription(
                lecture_id=lecture_id,
                text=text,
                start_time=start_time,
                end_time=end_time
            )
            db.add(transcription)
            db.commit()
            db.refresh(transcription)
            logger.info(f"📝 Transcription saved: ID={transcription.id}, text='{text[:30]}...'")
            
            # Broadcast via WebSocket
            await manager.broadcast({
                "type": "transcription",
                "data": {
                    "id": transcription.id,
                    "lecture_id": lecture_id,
                    "text": text,
                    "start_time": start_time,
                    "end_time": end_time
                }
            }, lecture_id)
            logger.info(f"📡 Broadcasted transcription {transcription.id}")
        
        return {"status": "success", "lecture_id": lecture_id}
        
    except Exception as e:
        logger.error(f"Error receiving transcription: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{lecture_id}/audio-raw")
async def upload_audio_raw(lecture_id: int, request: Request, db: Session = Depends(get_db)):
    """Receive raw audio data from frontend"""
    try:
        audio_data = await request.body()
        
        if not audio_data:
            raise HTTPException(status_code=400, detail="No audio data received")
        
        from app.services.whisper_service import whisper_service
        await whisper_service.process_audio_chunk(lecture_id, audio_data)
        
        return {"status": "success", "size": len(audio_data)}
    except Exception as e:
        logger.error(f"Error receiving audio: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.websocket("/{lecture_id}/ws")
async def websocket_endpoint(websocket: WebSocket, lecture_id: int):
    """WebSocket endpoint for real-time updates"""
    await manager.connect(websocket, lecture_id)
    try:
        while True:
            # Keep connection alive and receive any client messages
            data = await websocket.receive_text()
            logger.debug(f"📨 WebSocket received from client: {data}")
            # Echo back for heartbeat
            await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        logger.info(f"🔌 WebSocket disconnect event for lecture {lecture_id}")
        manager.disconnect(websocket, lecture_id)
    except Exception as e:
        logger.error(f"❌ WebSocket error for lecture {lecture_id}: {e}")
        manager.disconnect(websocket, lecture_id)


@router.get("/", response_model=List[LectureResponse])
async def list_lectures(db: Session = Depends(get_db)):
    """List all lectures"""
    lectures = db.query(Lecture).order_by(Lecture.start_time.desc()).all()
    return lectures

