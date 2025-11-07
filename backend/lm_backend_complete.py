"""
LM Backend Complete - 모든 기능을 포함한 단일 클래스
이 파일 하나로 전체 시스템이 동작합니다.

사용법:
    from lm_backend_complete import LMBackend
    
    backend = LMBackend()
    result = await backend.process_question("머신러닝이 무엇인가요?")
    print(result["response"])
"""

import os
import json
import uuid
from typing import Dict, List, Optional, AsyncGenerator
from datetime import datetime
from dataclasses import dataclass

# SQLAlchemy
from sqlalchemy import create_engine, Column, String, Text, DateTime, ForeignKey, Boolean, Float
from sqlalchemy.orm import sessionmaker, relationship
from sqlalchemy.ext.declarative import declarative_base

# OpenAI
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    OpenAI = None

# Sentence Transformers
try:
    from sentence_transformers import SentenceTransformer
    import numpy as np
    EMBEDDING_AVAILABLE = True
except ImportError:
    EMBEDDING_AVAILABLE = False
    SentenceTransformer = None
    np = None

# Environment
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


# ============================================================================
# Database Models
# ============================================================================

Base = declarative_base()


class Question(Base):
    """Model for storing questions."""
    __tablename__ = "questions"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    question_text = Column(Text, nullable=False)
    user_id = Column(String, nullable=True)
    course_id = Column(String, nullable=True)
    status = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    answers = relationship("Answer", back_populates="question", cascade="all, delete-orphan")


class Answer(Base):
    """Model for storing answers to questions."""
    __tablename__ = "answers"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    question_id = Column(String, ForeignKey("questions.id"), nullable=False)
    answer_text = Column(Text, nullable=False)
    model_used = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    question = relationship("Question", back_populates="answers")


class Context(Base):
    """Model for storing context information for LM requests."""
    __tablename__ = "contexts"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    content = Column(Text, nullable=False)
    course_id = Column(String, nullable=True)
    source = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


# ============================================================================
# Context Item Type
# ============================================================================

@dataclass
class ContextItem:
    """Context 항목을 나타내는 모델"""
    id: str
    type: str  # "document", "qa_pair"
    content: str
    similarity_score: Optional[float] = None
    source: Optional[str] = None
    question_id: Optional[str] = None
    answer_id: Optional[str] = None


# ============================================================================
# Main LM Backend Class
# ============================================================================

class LMBackend:
    """
    전체 LM Backend 기능을 포함한 통합 클래스.
    Request를 받아서 Response를 반환하는 모든 기능을 제공합니다.
    """
    
    def __init__(
        self,
        database_url: Optional[str] = None,
        openai_api_key: Optional[str] = None,
        model: Optional[str] = None,
        auto_init_db: bool = True
    ):
        """
        LM Backend 초기화
        
        Args:
            database_url: 데이터베이스 URL (기본값: sqlite:///./lm_backend.db)
            openai_api_key: OpenAI API 키 (기본값: 환경변수에서 읽음)
            model: 사용할 LLM 모델 (기본값: gpt-4o)
            auto_init_db: 자동으로 DB 초기화 여부
        """
        # Database 설정
        self.database_url = database_url or os.getenv("DATABASE_URL", "sqlite:///./lm_backend.db")
        self.engine = create_engine(
            self.database_url,
            connect_args={"check_same_thread": False} if self.database_url.startswith("sqlite") else {}
        )
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        
        # OpenAI 설정
        self.openai_api_key = openai_api_key or os.getenv("OPENAI_API_KEY", "")
        self.model = model or os.getenv("LM_MODEL", "gpt-4o")
        self.client = None
        if OPENAI_AVAILABLE and self.openai_api_key:
            self.client = OpenAI(api_key=self.openai_api_key)
        
        # Embedding 모델 설정
        self.embedding_model = None
        if EMBEDDING_AVAILABLE:
            try:
                self.embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
            except Exception as e:
                print(f"Warning: Could not load embedding model: {e}")
        
        # 설정
        self.max_context_items = 5
        self.similarity_threshold = 0.3
        self.qa_similarity_threshold = 0.25
        self.store_similarity_threshold = 0.8
        
        # 교수 키워드
        self.professor_keywords = [
            "grade", "grading", "exam", "test", "assignment", "deadline",
            "extension", "attendance", "participation", "plagiarism",
            "academic integrity", "appeal", "complaint", "disciplinary"
        ]
        
        # 데이터베이스 초기화
        if auto_init_db:
            self.init_database()
    
    def init_database(self):
        """데이터베이스 테이블 초기화"""
        Base.metadata.create_all(bind=self.engine)
    
    def reset_database(self):
        """데이터베이스 완전 초기화"""
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)
    
    def get_db_session(self):
        """데이터베이스 세션 가져오기"""
        return self.SessionLocal()
    
    # ========================================================================
    # Context Retrieval (RAG)
    # ========================================================================
    
    async def get_context(
        self,
        question: str,
        course_id: Optional[str] = None
    ) -> List[ContextItem]:
        """
        RAG를 사용하여 관련 컨텍스트 가져오기
        
        Returns:
            List[ContextItem]: 관련 컨텍스트 항목들
        """
        if not EMBEDDING_AVAILABLE or not self.embedding_model:
            return []
        
        db = self.get_db_session()
        try:
            context_items = []
            
            # 1. Context documents 가져오기
            context_query = db.query(Context)
            if course_id:
                context_query = context_query.filter(Context.course_id == course_id)
            
            all_contexts = context_query.all()
            
            if all_contexts:
                question_embedding = self.embedding_model.encode([question])[0]
                
                context_scores = []
                for ctx in all_contexts:
                    ctx_embedding = self.embedding_model.encode([ctx.content])[0]
                    similarity = np.dot(question_embedding, ctx_embedding) / (
                        np.linalg.norm(question_embedding) * np.linalg.norm(ctx_embedding)
                    )
                    if similarity >= self.similarity_threshold:
                        context_scores.append((similarity, ctx))
                
                context_scores.sort(reverse=True, key=lambda x: x[0])
                for similarity, ctx in context_scores[:3]:
                    context_items.append(ContextItem(
                        id=ctx.id,
                        type="document",
                        content=ctx.content,
                        similarity_score=float(similarity),
                        source=ctx.source,
                        question_id=None,
                        answer_id=None
                    ))
            
            # 2. 이전 Q&A 쌍 가져오기
            qa_contexts = await self._get_relevant_qa_context(question, course_id, db)
            context_items.extend(qa_contexts)
            
            # 유사도 순으로 정렬
            context_items.sort(key=lambda x: x.similarity_score or 0.0, reverse=True)
            
            return context_items[:self.max_context_items]
            
        finally:
            db.close()
    
    async def _get_relevant_qa_context(
        self,
        question: str,
        course_id: Optional[str],
        db
    ) -> List[ContextItem]:
        """이전 Q&A 쌍에서 관련 항목 가져오기"""
        if not EMBEDDING_AVAILABLE or not self.embedding_model:
            return []
        
        query = db.query(Question, Answer).join(
            Answer, Question.id == Answer.question_id, isouter=True
        ).filter(Question.status == "meaningful")
        
        if course_id:
            query = query.filter(Question.course_id == course_id)
        
        qa_pairs = query.order_by(Question.created_at.desc()).limit(50).all()
        qa_with_answers = [(q, a) for q, a in qa_pairs if a and a.answer_text]
        
        if not qa_with_answers:
            return []
        
        question_embedding = self.embedding_model.encode([question])[0]
        qa_scores = []
        
        for q, a in qa_with_answers:
            q_embedding = self.embedding_model.encode([q.question_text])[0]
            similarity = np.dot(question_embedding, q_embedding) / (
                np.linalg.norm(question_embedding) * np.linalg.norm(q_embedding)
            )
            
            if similarity >= self.qa_similarity_threshold:
                qa_scores.append((similarity, q, a))
        
        qa_scores.sort(reverse=True, key=lambda x: x[0])
        
        context_items = []
        for similarity, q, a in qa_scores[:3]:
            content = f"이전 질문: {q.question_text}\n이전 답변: {a.answer_text}"
            context_items.append(ContextItem(
                id=f"qa_{q.id}_{a.id}",
                type="qa_pair",
                content=content,
                similarity_score=float(similarity),
                source=None,
                question_id=q.id,
                answer_id=a.id
            ))
        
        return context_items
    
    # ========================================================================
    # LM Request
    # ========================================================================
    
    def _build_prompt(self, question: str, context: Optional[List[str]]) -> str:
        """프롬프트 생성"""
        prompt_parts = []
        
        if context and len(context) > 0:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            
            if is_korean:
                prompt_parts.append("다음 정보들을 참고해서 답변해주세요:")
                prompt_parts.append("")
                for ctx in context:
                    prompt_parts.append(ctx)
                    prompt_parts.append("")
                prompt_parts.append("---")
                prompt_parts.append("")
                prompt_parts.append(f"학생 질문: {question}")
                prompt_parts.append("")
                prompt_parts.append("위 정보들을 바탕으로 짧고 핵심적인 답변을 제공해주세요. 컨텍스트 출처나 번호는 언급하지 말고, 최대 2-3문장으로 핵심만 전달해주세요.")
            else:
                prompt_parts.append("Please answer based on the following information:")
                prompt_parts.append("")
                for ctx in context:
                    prompt_parts.append(ctx)
                    prompt_parts.append("")
                prompt_parts.append("---")
                prompt_parts.append("")
                prompt_parts.append(f"Student's Question: {question}")
                prompt_parts.append("")
                prompt_parts.append("Please answer as a professor would, keeping it SHORT and CONCISE. Do NOT mention context sources, numbers, or references. Provide a brief answer in 2-3 sentences maximum, focusing only on key points.")
        else:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            if is_korean:
                prompt_parts.append(f"학생 질문: {question}")
                prompt_parts.append("")
                prompt_parts.append("교수님의 전문성을 보여주며 짧고 핵심적인 답변을 최대 2-3문장으로 제공해주세요.")
            else:
                prompt_parts.append(f"Student's Question: {question}")
                prompt_parts.append("")
                prompt_parts.append("Please answer as a professor would, keeping it SHORT and CONCISE. Provide a brief answer in 2-3 sentences maximum, focusing only on key points.")
        
        return "\n".join(prompt_parts)
    
    async def request_lm(
        self,
        question: str,
        context: Optional[List] = None
    ) -> Dict:
        """
        LM에 요청하여 답변 받기
        
        Returns:
            Dict with answer, model, and contexts_used
        """
        context_strings = []
        context_items = []
        
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_strings.append(item.content)
                    context_items.append(item)
                else:
                    context_strings.append(str(item))
                    context_items.append(ContextItem(
                        id=f"legacy_{len(context_items)}",
                        type="unknown",
                        content=str(item)
                    ))
        
        if not self.client:
            return {
                "answer": "죄송합니다. OpenAI API가 설정되지 않았습니다.",
                "model": "fallback",
                "contexts_used": [{"id": item.id, "type": item.type} for item in context_items]
            }
        
        prompt = self._build_prompt(question, context_strings)
        
        try:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            has_context = context_strings and len(context_strings) > 0
            
            if not is_korean:
                if has_context:
                    system_prompt = (
                        "You are a professor teaching a student in a chat format. "
                        "Keep your answers SHORT and CONCISE - focus on the key points only. "
                        "Speak in a professional, educational, and respectful tone. "
                        "IMPORTANT: Answer based primarily on the provided context information. "
                        "Do NOT mention context sources, numbers, or references. "
                        "Be warm but maintain authority. "
                        "Respond in 2-3 sentences maximum. "
                        "Respond in the same language as the question."
                    )
                else:
                    system_prompt = (
                        "You are a professor teaching a student in a chat format. "
                        "Keep your answers SHORT and CONCISE - focus on the key points only. "
                        "Speak in a professional, educational, and respectful tone. "
                        "Be warm but maintain authority. "
                        "Respond in 2-3 sentences maximum. "
                        "Respond in the same language as the question."
                    )
            else:
                if has_context:
                    system_prompt = (
                        "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                        "답변을 짧고 핵심적으로 작성하세요 - 중요한 포인트만 포함하세요. "
                        "전문적이고 교육적이며 존중하는 톤을 유지하세요. "
                        "중요: 반드시 제공된 컨텍스트 정보를 우선적으로 참고하여 답변하세요. "
                        "컨텍스트 출처나 번호는 언급하지 마세요. "
                        "따뜻하되 권위를 유지하세요. "
                        "최대 2-3문장으로 답변하세요. "
                        "질문과 같은 언어로 답변하세요."
                    )
                else:
                    system_prompt = (
                        "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                        "답변을 짧고 핵심적으로 작성하세요 - 중요한 포인트만 포함하세요. "
                        "전문적이고 교육적이며 존중하는 톤을 유지하세요. "
                        "따뜻하되 권위를 유지하세요. "
                        "최대 2-3문장으로 답변하세요. "
                        "질문과 같은 언어로 답변하세요."
                    )
            
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=200
            )
            
            answer = response.choices[0].message.content.strip()
            
            return {
                "answer": answer,
                "model": self.model,
                "contexts_used": [
                    {
                        "id": item.id,
                        "type": item.type,
                        "similarity_score": item.similarity_score,
                        "source": item.source,
                        "question_id": item.question_id,
                        "answer_id": item.answer_id
                    }
                    for item in context_items
                ]
            }
            
        except Exception as e:
            return {
                "answer": f"죄송합니다. 오류가 발생했습니다: {str(e)}",
                "model": "error_fallback",
                "contexts_used": [{"id": item.id, "type": item.type} for item in context_items]
            }
    
    async def request_lm_streaming(
        self,
        question: str,
        context: Optional[List] = None
    ) -> AsyncGenerator[str, None]:
        """
        스트리밍 방식으로 LM에 요청
        
        Yields:
            답변 청크들
        """
        context_strings = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_strings.append(item.content)
                else:
                    context_strings.append(str(item))
        
        if not self.client:
            yield "죄송합니다. OpenAI API가 설정되지 않았습니다."
            return
        
        prompt = self._build_prompt(question, context_strings)
        
        try:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            has_context = context_strings and len(context_strings) > 0
            
            if not is_korean:
                system_prompt = (
                    "You are a professor teaching a student in a chat format. "
                    "Keep your answers SHORT and CONCISE. "
                    "Respond in 2-3 sentences maximum."
                )
            else:
                system_prompt = (
                    "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                    "답변을 짧고 핵심적으로 작성하세요. "
                    "최대 2-3문장으로 답변하세요."
                )
            
            stream = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=200,
                stream=True
            )
            
            for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
                    
        except Exception as e:
            error_msg = f"죄송합니다. 오류가 발생했습니다: {str(e)}" if is_korean else f"I apologize, an error occurred: {str(e)}"
            yield error_msg
    
    # ========================================================================
    # Main Processing
    # ========================================================================
    
    def _check_needs_professor(self, question: str) -> bool:
        """
        교수님 답변이 필요한지 확인 - LLM 기반 평가
        더 많은 질문을 교수님에게 보내도록 낮은 기준 적용
        """
        question_lower = question.lower().strip()
        
        # 1. 명백히 교수님 답변이 필요한 키워드
        if any(keyword in question_lower for keyword in self.professor_keywords):
            return True
        
        # 2. LLM을 사용한 질문 복잡도/중요도 평가
        try:
            from openai import OpenAI
            client = OpenAI(api_key=os.environ.get('OPENAI_API_KEY'))
            
            # 매우 간단한 평가 프롬프트 - 낮은 기준 적용
            evaluation_prompt = f"""Evaluate if this student question requires a professor's attention or if AI can answer it.

Student Question: "{question}"

Respond with ONLY "professor" or "ai".

Send to professor if:
- Question is complex, nuanced, or requires expert judgment
- Question is about course policy, grading, exams, or assignments
- Question requires context from previous lectures
- Question is subjective or asks for opinions
- Question might have multiple valid answers
- ANY doubt about whether AI can handle it

Send to AI only if:
- Question is very simple factual question
- Answer is clearly in basic course materials
- Question has a single, straightforward answer

When in doubt, send to professor. Be CONSERVATIVE - prefer sending to professor."""

            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": evaluation_prompt}],
                temperature=0.3,
                max_tokens=10
            )
            
            result = response.choices[0].message.content.strip().lower()
            return "professor" in result
            
        except Exception as e:
            # LLM 평가 실패 시 기본적으로 교수님에게 보냄 (안전한 선택)
            print(f"LLM evaluation failed: {e}, defaulting to professor review")
            return True
    
    async def process_question(
        self,
        question: str,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None,
        store_result: bool = True
    ) -> Dict:
        """
        질문을 처리하고 답변을 반환하는 메인 메서드
        
        Args:
            question: 사용자 질문
            user_id: 사용자 ID
            course_id: 코스 ID
            store_result: 결과를 DB에 저장할지 여부
        
        Returns:
            Dict with response, contexts_used, question_id, etc.
        """
        # 1. 교수님 답변 필요 여부 확인
        if self._check_needs_professor(question):
            return {
                "response": "이 질문은 교수님의 답변이 필요합니다. 검토를 위해 플래그가 설정되었습니다.",
                "needs_professor": True,
                "contexts_used": None
            }
        
        # 2. Context 가져오기 (RAG)
        context = await self.get_context(question, course_id)
        
        # 3. LM에 요청
        lm_result = await self.request_lm(question, context)
        
        # 4. 유사도 체크 및 저장 결정
        should_store = store_result
        if should_store:
            for ctx_item in context:
                if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                    if ctx_item.similarity_score >= self.store_similarity_threshold:
                        should_store = False
                        break
        
        # 5. DB에 저장 (필요한 경우)
        question_id = str(uuid.uuid4())
        if should_store and lm_result.get("answer"):
            db = self.get_db_session()
            try:
                q = Question(
                    id=question_id,
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=question_id,
                    answer_text=lm_result["answer"],
                    model_used=lm_result.get("model", "default"),
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        
        # 6. 결과 반환
        return {
            "response": lm_result["answer"],
            "contexts_used": lm_result.get("contexts_used", []),
            "question_id": question_id,
            "model_used": lm_result.get("model", "default"),
            "needs_professor": False
        }
    
    async def process_question_streaming(
        self,
        question: str,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        """
        스트리밍 방식으로 질문 처리
        
        Yields:
            답변 청크들
        """
        if self._check_needs_professor(question):
            yield "이 질문은 교수님의 답변이 필요합니다. 검토를 위해 플래그가 설정되었습니다."
            return
        
        context = await self.get_context(question, course_id)
        
        full_answer = ""
        async for chunk in self.request_lm_streaming(question, context):
            full_answer += chunk
            yield chunk
        
        # 저장 로직 (간단 버전)
        should_store = True
        for ctx_item in context:
            if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                if ctx_item.similarity_score >= self.store_similarity_threshold:
                    should_store = False
                    break
        
        if should_store and full_answer:
            db = self.get_db_session()
            try:
                q = Question(
                    id=str(uuid.uuid4()),
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=q.id,
                    answer_text=full_answer,
                    model_used=self.model,
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
    
    # ========================================================================
    # Response Processing (with provided response and context)
    # ========================================================================
    
    async def process_response_with_context(
        self,
        question: str,
        response: str,
        context: Optional[List[ContextItem]] = None,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None,
        model_used: Optional[str] = None,
        store_result: bool = True
    ) -> Dict:
        """
        이미 생성된 response와 context를 받아서 처리하고 반환하는 메서드
        
        Args:
            question: 원본 질문
            response: 이미 생성된 답변
            context: 사용된 컨텍스트 정보 (ContextItem 리스트)
            user_id: 사용자 ID
            course_id: 코스 ID
            model_used: 사용된 모델명
            store_result: 결과를 DB에 저장할지 여부
        
        Returns:
            Dict with response, contexts_used, question_id, etc.
        """
        # Context 정보 포맷팅
        contexts_used = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    contexts_used.append({
                        "id": item.id,
                        "type": item.type,
                        "similarity_score": item.similarity_score,
                        "source": item.source,
                        "question_id": item.question_id,
                        "answer_id": item.answer_id
                    })
                elif isinstance(item, dict):
                    contexts_used.append(item)
        
        # 유사도 체크 및 저장 결정
        should_store = store_result
        if should_store and context:
            for ctx_item in context:
                if isinstance(ctx_item, ContextItem):
                    if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                        if ctx_item.similarity_score >= self.store_similarity_threshold:
                            should_store = False
                            break
                elif isinstance(ctx_item, dict):
                    if ctx_item.get("type") == "qa_pair" and ctx_item.get("similarity_score"):
                        if ctx_item.get("similarity_score") >= self.store_similarity_threshold:
                            should_store = False
                            break
        
        # DB에 저장 (필요한 경우)
        question_id = str(uuid.uuid4())
        if should_store and response:
            db = self.get_db_session()
            try:
                q = Question(
                    id=question_id,
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=question_id,
                    answer_text=response,
                    model_used=model_used or self.model,
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        
        # 결과 반환
        return {
            "response": response,
            "contexts_used": contexts_used if contexts_used else None,
            "question_id": question_id,
            "model_used": model_used or self.model,
            "needs_professor": False
        }
    
    def get_response_with_context(
        self,
        question: str,
        context: Optional[List[ContextItem]] = None
    ) -> Dict:
        """
        Context만 제공하면 Response를 생성하는 메서드 (동기 버전)
        
        Args:
            question: 질문
            context: 컨텍스트 정보 (ContextItem 리스트 또는 문자열 리스트)
        
        Returns:
            Dict with answer, model, and contexts_used
        """
        import asyncio
        
        # ContextItem을 문자열로 변환
        context_list = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_list.append(item)
                else:
                    # 문자열을 ContextItem으로 변환
                    context_list.append(ContextItem(
                        id=f"provided_{len(context_list)}",
                        type="document",
                        content=str(item)
                    ))
        
        # 비동기 메서드 호출
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        return loop.run_until_complete(self.request_lm(question, context_list if context_list else None))
    
    async def generate_answer_with_context(
        self,
        question: str,
        context: Optional[List] = None
    ) -> Dict:
        """
        FastAPI에서 호출할 메인 메서드 - Context와 Question을 받아 답변 생성
        
        Args:
            question: 사용자 질문
            context: 컨텍스트 리스트 (문자열, dict, 또는 ContextItem 객체)
        
        Returns:
            Dict with:
                - should_be_answered: 0 (AI can answer) or 1 (professor should answer)
                - LLM_response: 생성된 LLM 답변
        """
        # 1. 교수님 답변 필요 여부 확인
        needs_professor = self._check_needs_professor(question)
        
        # 2. Context를 ContextItem 리스트로 변환
        context_items = []
        if context:
            for idx, item in enumerate(context):
                if isinstance(item, ContextItem):
                    context_items.append(item)
                elif isinstance(item, dict):
                    # Dict를 ContextItem으로 변환
                    context_items.append(ContextItem(
                        id=item.get("id", f"ctx_{idx}"),
                        type=item.get("type", "document"),
                        content=item.get("content", str(item)),
                        similarity_score=item.get("similarity_score"),
                        source=item.get("source"),
                        question_id=item.get("question_id"),
                        answer_id=item.get("answer_id")
                    ))
                elif isinstance(item, str):
                    # 문자열을 ContextItem으로 변환
                    context_items.append(ContextItem(
                        id=f"ctx_{idx}",
                        type="document",
                        content=item
                    ))
                else:
                    # 기타 타입은 문자열로 변환
                    context_items.append(ContextItem(
                        id=f"ctx_{idx}",
                        type="unknown",
                        content=str(item)
                    ))
        
        # 3. LLM에 요청하여 답변 생성 (교수님 답변 필요 여부와 관계없이 생성)
        lm_result = await self.request_lm(question, context_items if context_items else None)
        
        # 4. 결과 반환 (JSON 형식)
        return {
            "should_be_answered": 1 if needs_professor else 0,
            "LLM_response": lm_result.get("answer", "")
        }
    
    # ========================================================================
    # Context Management
    # ========================================================================
    
    def add_context(
        self,
        content: str,
        course_id: Optional[str] = None,
        source: Optional[str] = None
    ) -> str:
        """
        컨텍스트 추가
        
        Returns:
            생성된 컨텍스트 ID
        """
        db = self.get_db_session()
        try:
            ctx = Context(
                id=str(uuid.uuid4()),
                content=content,
                course_id=course_id,
                source=source,
                created_at=datetime.utcnow()
            )
            db.add(ctx)
            db.commit()
            return ctx.id
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()
    
    def seed_sample_contexts(self):
        """샘플 컨텍스트 데이터 추가"""
        sample_contexts = [
            {
                "content": "Artificial intelligence (AI) is technology that enables computers and machines to simulate human learning, comprehension, problem solving, decision making, creativity and autonomy.",
                "source": "ibm_article"
            },
            {
                "content": "Machine learning involves creating models by training an algorithm to make predictions or decisions based on data. It enables computers to learn from and make inferences based on data without being explicitly programmed.",
                "source": "ibm_article"
            },
            {
                "content": "Deep learning is a subset of machine learning that uses multilayered neural networks (deep neural networks) with an input layer, at least three but usually hundreds of hidden layers, and an output layer.",
                "source": "ibm_article"
            }
        ]
        
        for ctx_data in sample_contexts:
            try:
                self.add_context(**ctx_data)
            except Exception:
                pass  # 이미 존재할 수 있음


# ============================================================================
# Example Usage
# ============================================================================

async def example_usage():
    """사용 예제"""
    # 초기화
    backend = LMBackend()
    
    # 샘플 컨텍스트 추가 (선택사항)
    backend.seed_sample_contexts()
    
    # 질문 처리
    result = await backend.process_question("머신러닝이 무엇인가요?")
    print("응답:", result["response"])
    print("사용된 컨텍스트:", len(result.get("contexts_used", [])))
    
    # FastAPI에서 사용할 메서드 예제
    print("\n=== FastAPI Integration Example ===")
    context_list = [
        "Machine learning is a subset of AI that enables computers to learn from data.",
        "Deep learning uses neural networks with multiple layers."
    ]
    
    # 일반 질문 (AI가 답변 가능)
    api_result = await backend.generate_answer_with_context(
        question="What is machine learning?",
        context=context_list
    )
    print(f"Should be answered by professor: {api_result['should_be_answered']}")
    print(f"LLM Response: {api_result['LLM_response']}")
    
    # 교수님 답변이 필요한 질문
    print("\n=== Professor-flagged Question ===")
    api_result2 = await backend.generate_answer_with_context(
        question="Can you extend my assignment deadline?",
        context=context_list
    )
    print(f"Should be answered by professor: {api_result2['should_be_answered']}")
    print(f"LLM Response: {api_result2['LLM_response']}")
    
    # 스트리밍 방식
    print("\n스트리밍 응답:")
    async for chunk in backend.process_question_streaming("딥러닝이란?"):
        print(chunk, end="", flush=True)
    print()


if __name__ == "__main__":
    import asyncio
    asyncio.run(example_usage())


