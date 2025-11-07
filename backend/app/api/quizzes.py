from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel, Field
from app.database import get_db
from app.models.quiz import Quiz
from app.models.lecture import Lecture
import logging

logger = logging.getLogger(__name__)

router = APIRouter()


# Pydantic models
class QuizCreate(BaseModel):
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    correct_answer: str = Field(..., pattern="^[A-D]$", description="Must be A, B, C, or D")


class QuizResponse(BaseModel):
    id: int
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    correct_answer: str
    
    class Config:
        from_attributes = True


class QuizResponseWithoutAnswer(BaseModel):
    """Quiz response without the correct answer (for students)"""
    id: int
    lecture_id: int
    question: str
    choice_a: str
    choice_b: str
    choice_c: str
    choice_d: str
    
    class Config:
        from_attributes = True


@router.get("/lecture/{lecture_id}", response_model=List[QuizResponseWithoutAnswer])
async def get_quizzes_by_lecture(
    lecture_id: int, 
    include_answer: bool = False,
    db: Session = Depends(get_db)
):
    """
    Get all quizzes for a specific lecture.
    By default, does not include correct answers (for students).
    Set include_answer=true to include answers (for professors).
    """
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # Get all quizzes for this lecture
    quizzes = db.query(Quiz).filter(Quiz.lecture_id == lecture_id).all()
    
    if include_answer:
        # Return with answers (for professors)
        return [QuizResponse.model_validate(quiz) for quiz in quizzes]
    else:
        # Return without answers (for students)
        return quizzes


@router.get("/{quiz_id}", response_model=QuizResponse)
async def get_quiz(quiz_id: int, db: Session = Depends(get_db)):
    """Get a specific quiz by ID (includes correct answer)"""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


@router.post("/generate", response_model=QuizResponse)
async def generate_quiz(lecture_id: int, db: Session = Depends(get_db)):
    """
    Generate a quiz for a lecture using AI.
    
    This is currently a dummy implementation.
    The actual AI generation logic will be implemented later.
    """
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # TODO: Implement actual quiz generation logic using AI
    # For now, return a dummy quiz
    logger.info(f"📝 Generating dummy quiz for lecture {lecture_id}")
    
    dummy_quiz = Quiz(
        lecture_id=lecture_id,
        question="This is a dummy quiz question. What is the main topic of this lecture?",
        choice_a="Topic A",
        choice_b="Topic B",
        choice_c="Topic C",
        choice_d="Topic D",
        correct_answer="A"
    )
    
    db.add(dummy_quiz)
    db.commit()
    db.refresh(dummy_quiz)
    
    logger.info(f"✅ Dummy quiz created with ID {dummy_quiz.id}")
    
    return dummy_quiz


@router.post("/", response_model=QuizResponse)
async def create_quiz(quiz: QuizCreate, db: Session = Depends(get_db)):
    """Create a new quiz manually"""
    # Check if lecture exists
    lecture = db.query(Lecture).filter(Lecture.id == quiz.lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    # Create the quiz
    new_quiz = Quiz(
        lecture_id=quiz.lecture_id,
        question=quiz.question,
        choice_a=quiz.choice_a,
        choice_b=quiz.choice_b,
        choice_c=quiz.choice_c,
        choice_d=quiz.choice_d,
        correct_answer=quiz.correct_answer.upper()
    )
    
    db.add(new_quiz)
    db.commit()
    db.refresh(new_quiz)
    
    logger.info(f"✅ Quiz created with ID {new_quiz.id} for lecture {quiz.lecture_id}")
    
    return new_quiz


@router.delete("/{quiz_id}")
async def delete_quiz(quiz_id: int, db: Session = Depends(get_db)):
    """Delete a quiz"""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    
    db.delete(quiz)
    db.commit()
    
    return {"message": "Quiz deleted successfully", "quiz_id": quiz_id}

