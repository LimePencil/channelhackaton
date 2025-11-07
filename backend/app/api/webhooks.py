from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app.models.question import Question
from app.models.lecture import Lecture, LectureStatus
from app.services.openai_service import process_question
from app.services.channeltalk_service import send_message_to_channel_talk
from datetime import datetime
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

# Import WebSocket manager from lectures module
def get_ws_manager():
    from app.api.lectures import manager
    return manager


@router.post("/test-websocket/{lecture_id}")
async def test_websocket_broadcast(lecture_id: int):
    """
    Test endpoint to manually trigger a WebSocket broadcast
    Use this to verify WebSocket connections are working
    """
    manager = get_ws_manager()
    
    logger.info(f"🧪 Testing WebSocket broadcast for lecture {lecture_id}")
    
    # Check active connections
    if lecture_id in manager.active_connections:
        count = len(manager.active_connections[lecture_id])
        logger.info(f"   Found {count} active connections")
    else:
        logger.warning(f"   No active connections for lecture {lecture_id}")
        return {
            "status": "no_connections",
            "message": f"No active WebSocket connections for lecture {lecture_id}"
        }
    
    # Send test broadcast
    await manager.broadcast({
        "type": "new_question",
        "question_id": 9999,
        "lecture_id": lecture_id,
        "test": True,
        "message": "This is a test broadcast"
    }, lecture_id)
    
    logger.info(f"✅ Test broadcast sent")
    
    return {
        "status": "success",
        "connections": len(manager.active_connections.get(lecture_id, [])),
        "message": "Test broadcast sent to all connections"
    }


class ChannelTalkWebhook(BaseModel):
    """Channel Talk webhook payload structure"""
    event: str
    entity: dict


@router.post("/channeltalk")
async def channel_talk_webhook(
    webhook: ChannelTalkWebhook,
    db: Session = Depends(get_db)
):
    """
    Receive webhooks from Channel Talk when students ask questions
    """
    try:
        logger.info(f"Received Channel Talk webhook: {webhook.event}")
        
        # Handle user message event
        if webhook.event == "UserMessage":
            entity = webhook.entity
            
            # Extract message details
            message_text = entity.get("plainText", "")
            user_id = entity.get("userId", "unknown")
            user_name = entity.get("userName", "Student")
            chat_id = entity.get("chatId")
            
            # Find active lecture (for MVP, use the most recent active lecture)
            lecture = db.query(Lecture).filter(
                Lecture.status == LectureStatus.ACTIVE
            ).order_by(Lecture.start_time.desc()).first()
            
            if not lecture:
                # Send error message back to student
                await send_message_to_channel_talk(
                    chat_id,
                    "Sorry, there is no active lecture right now. Please try again when a lecture is in progress."
                )
                return {"status": "no_active_lecture"}
            
            # Calculate lecture time
            lecture_time = (datetime.utcnow() - lecture.start_time).total_seconds()
            
            # Create question record
            question = Question(
                lecture_id=lecture.id,
                student_id=user_id,
                student_name=user_name,
                question_text=message_text,
                lecture_time=lecture_time
            )
            db.add(question)
            db.commit()
            db.refresh(question)
            
            # Process question with LLM (async task)
            # This will also broadcast WebSocket notification when processing completes
            from app.services.openai_service import process_question_async
            import asyncio
            asyncio.create_task(
                process_question_async(question.id, chat_id, db)
            )
            
            return {"status": "processing", "question_id": question.id}
        
        return {"status": "event_ignored"}
        
    except Exception as e:
        logger.error(f"Error processing webhook: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/test-question")
async def test_question(
    question_text: str,
    student_name: str = "Test Student",
    db: Session = Depends(get_db)
):
    """
    Test endpoint to simulate a student question without Channel Talk
    """
    # Find active lecture
    lecture = db.query(Lecture).filter(
        Lecture.status == LectureStatus.ACTIVE
    ).order_by(Lecture.start_time.desc()).first()
    
    if not lecture:
        raise HTTPException(status_code=404, detail="No active lecture found")
    
    # Calculate lecture time
    lecture_time = (datetime.utcnow() - lecture.start_time).total_seconds()
    
    # Create question record
    question = Question(
        lecture_id=lecture.id,
        student_id="test_user",
        student_name=student_name,
        question_text=question_text,
        lecture_time=lecture_time
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    
    # Process question with LLM (this will also broadcast WebSocket notification)
    result = await process_question(question.id, db)
    
    return {
        "status": "success",
        "question_id": question.id,
        "result": result
    }


class StudentQuestionRequest(BaseModel):
    """Request body for student question submission"""
    lecture_id: int
    student_name: str
    question_text: str


@router.post("/student-question")
async def submit_student_question(
    request: StudentQuestionRequest,
    db: Session = Depends(get_db)
):
    """
    Endpoint for students to submit questions via HTTP POST with JSON body
    """
    # Verify lecture exists and is active
    lecture = db.query(Lecture).filter(
        Lecture.id == request.lecture_id,
        Lecture.status == LectureStatus.ACTIVE
    ).first()
    
    if not lecture:
        raise HTTPException(status_code=404, detail="No active lecture found with this ID")
    
    # Calculate lecture time
    lecture_time = (datetime.utcnow() - lecture.start_time).total_seconds()
    
    # Create question record
    question = Question(
        lecture_id=lecture.id,
        student_id=f"student_{request.student_name.lower().replace(' ', '_')}",
        student_name=request.student_name,
        question_text=request.question_text,
        lecture_time=lecture_time
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    
    # Process question with LLM (this will also broadcast WebSocket notification)
    result = await process_question(question.id, db)
    
    logger.info(f"✅ Question submitted: {question.id} from {request.student_name}")
    
    return {
        "status": "success",
        "question_id": question.id,
        "result": result
    }

