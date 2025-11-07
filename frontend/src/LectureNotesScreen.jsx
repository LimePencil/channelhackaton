import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Upload, Link as LinkIcon, AlertCircle, Maximize2, X, Mic, ChevronLeft, ChevronRight, MessageCircle, Sparkles, User, Send, Archive, Bot, AlertTriangle } from 'lucide-react'
import DocViewer, { DocViewerRenderers } from '@cyntler/react-doc-viewer'
import '@cyntler/react-doc-viewer/dist/index.css'
import WhisperRecorder from './components/WhisperRecorder'
import { startLecture, createWebSocket, answerQuestion, getLectureQuestions } from './api'

const SUPPORTED_EXTENSIONS = ['pdf', 'pptx', 'ppt']

const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let idx = 0
  let size = bytes

  while (size >= 1024 && idx < units.length - 1) {
    size /= 1024
    idx += 1
  }

  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[idx]}`
}

function getExtensionFromName(name = '') {
  const parts = name.toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

function normalizeExtension(ext) {
  if (ext === 'ppt') return 'pptx'
  return ext
}

const formatTime = (seconds) => {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

const formatTimeAgo = (seconds) => {
  if (!seconds) return 'Just now'
  const mins = Math.floor(seconds / 60)
  if (mins < 1) return 'Just now'
  if (mins === 1) return '1 min ago'
  return `${mins} min ago`
}

function LectureNotesScreen({ onFinishLecture }) {
  const [inputUrl, setInputUrl] = useState('')
  const [documents, setDocuments] = useState([])
  const [errorMessage, setErrorMessage] = useState('')
  const [selectedFileMeta, setSelectedFileMeta] = useState(null)
  const [isPresentationMode, setIsPresentationMode] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [currentSlide, setCurrentSlide] = useState(1)
  const [totalSlides, setTotalSlides] = useState(20)
  const [studentNotifications, setStudentNotifications] = useState([])
  const [lectureId, setLectureId] = useState(null)
  const [lectureTitle, setLectureTitle] = useState('')
  const [ws, setWs] = useState(null)
  const [allQuestions, setAllQuestions] = useState([])
  const [showQuestionsSidebar, setShowQuestionsSidebar] = useState(false)
  const blobUrlRef = useRef(null)
  const presentationContainerRef = useRef(null)
  const docViewerRef = useRef(null)
  const recordingIntervalRef = useRef(null)

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
      }
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
      }
    }
  }, [])

  // 녹음 타이머
  useEffect(() => {
    if (isRecording) {
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1)
      }, 1000)
    } else {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
        recordingIntervalRef.current = null
      }
    }
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
      }
    }
  }, [isRecording])

  // useEffect(() => {
  //   const handleFullscreenChange = () => {
  //     const isFullscreen = document.fullscreenElement != null
  //     if (!isFullscreen) {
  //       setIsPresentationMode(false)
  //     }
  //   }

  //   document.addEventListener('fullscreenchange', handleFullscreenChange)
  //   return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  // }, [])

  // ESC 키로 사이드바 닫기
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && showQuestionsSidebar) {
        setShowQuestionsSidebar(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [showQuestionsSidebar])

  // WebSocket 연결 - 학생 질문 받기
  useEffect(() => {
    if (!lectureId || !isPresentationMode) return

    let websocket = null
    let isClosed = false

    try {
      websocket = createWebSocket(lectureId)

      websocket.onopen = () => {
        console.log('✅ WebSocket CONNECTED for lecture', lectureId)
      }

      websocket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          console.log('📨 WebSocket message received:', data)
          console.log('📨 Message type:', data.type)
          console.log('📨 Full data:', JSON.stringify(data, null, 2))

          if (data.type === 'important_question' || data.type === 'new_question') {
            console.log('🔔 QUESTION NOTIFICATION RECEIVED!')

            // WebSocket 메시지에서 질문 데이터 추출
            // QuestionFeed를 참고하면 data.question이 직접 전달될 수 있음
            const questionData = data.question || data

            if (questionData) {
              const newNotification = {
                id: questionData.id || questionData.question?.id || Date.now(),
                studentName: questionData.student_name || questionData.question?.student_name || 'Anonymous Student',
                question: questionData.question_text || questionData.question?.question_text || questionData.text || '',
                isNew: true,
                isFiltered: questionData.is_filtered || questionData.question?.is_filtered || false,
                timeAgo: questionData.lecture_time || questionData.question?.lecture_time || 120,
                slideNumber: questionData.slide_number || currentSlide
              }

              console.log('📝 Creating notification:', newNotification)

              setStudentNotifications(prev => {
                // 이미 존재하는 질문이면 업데이트, 아니면 추가
                const existingIndex = prev.findIndex(n => n.id === newNotification.id)
                if (existingIndex >= 0) {
                  const updated = [...prev]
                  updated[existingIndex] = { ...newNotification, isNew: true }
                  console.log('🔄 Updated existing notification')
                  return updated
                }
                console.log('➕ Added new notification, total:', prev.length + 1)
                return [newNotification, ...prev]
              })

              // Reload all questions from API
              setTimeout(() => {
                loadQuestions()
              }, 300)

              // 중요 질문이면 알림음 재생
              if (data.type === 'important_question') {
                playNotificationSound()
              }
            } else {
              console.warn('⚠️ No question data in WebSocket message')
            }
          } else if (data.type === 'pong') {
            console.log('💓 Heartbeat pong received')
          }
        } catch (error) {
          console.error('❌ Error parsing WebSocket message:', error)
          console.error('Raw message:', event.data)
        }
      }

      websocket.onerror = (error) => {
        if (!isClosed) {
          console.warn('⚠️ WebSocket error:', error)
        }
      }

      websocket.onclose = (event) => {
        if (!isClosed) {
          console.log('❌ WebSocket CLOSED')
          setWs(null)
        }
      }

      setWs(websocket)
    } catch (error) {
      console.error('Failed to create WebSocket:', error)
    }

    return () => {
      isClosed = true
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        console.log('🧹 Cleaning up WebSocket connection')
        websocket.close()
      }
    }
  }, [lectureId, isPresentationMode])

  const playNotificationSound = () => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    oscillator.frequency.value = 800
    oscillator.type = 'sine'
    gainNode.gain.value = 0.1

    oscillator.start()
    setTimeout(() => oscillator.stop(), 200)
  }

  // Load all questions from API
  const loadQuestions = useCallback(async () => {
    if (!lectureId) return
    try {
      const questions = await getLectureQuestions(lectureId)
      setAllQuestions(questions)
      const filteredCount = questions.filter(q => q.question.is_filtered).length
      console.log(`📊 Loaded ${questions.length} questions, ${filteredCount} need professor attention`)
      console.log('Questions data:', questions)
    } catch (error) {
      console.error('Error loading questions:', error)
    }
  }, [lectureId])

  // Load questions when lecture starts or lectureId changes
  useEffect(() => {
    if (lectureId && isPresentationMode) {
      loadQuestions()
    }
  }, [lectureId, isPresentationMode, loadQuestions])

  // Calculate filtered questions count
  const filteredQuestionsCount = useMemo(() => {
    const count = allQuestions.filter(q => q.question && q.question.is_filtered).length
    console.log('🔍 Filtered questions count:', count, 'Total:', allQuestions.length)
    return count
  }, [allQuestions])

  const handleSlideNavigation = (direction) => {
    if (direction === 'next' && currentSlide < totalSlides) {
      setCurrentSlide(prev => prev + 1)
    } else if (direction === 'prev' && currentSlide > 1) {
      setCurrentSlide(prev => prev - 1)
    }
  }

  const resetBlobUrl = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
    }
  }

  const setViewerDocument = ({ uri, fileType, name, isBlob = false }) => {
    setDocuments([
      {
        uri,
        fileType,
        fileName: name
      }
    ])

    if (!isBlob) {
      resetBlobUrl()
    }
  }

  const currentDoc = documents[0]

  // Memoize DocViewer to prevent unnecessary re-renders when recording state changes
  const presentationDocViewer = useMemo(() => {
    if (!documents.length) return null
    return (
      <DocViewer
        key={`presentation-${lectureId}-${documents[0]?.uri}`}
        documents={documents}
        pluginRenderers={DocViewerRenderers}
        className="w-full h-full"
        config={{
          header: {
            disableHeader: true
          },
          pdfZoom: {
            defaultZoom: 1.1,
            zoomJump: 0.2
          }
        }}
        style={{
          width: '100%',
          height: '100%'
        }}
      />
    )
  }, [documents, lectureId])

  const enterFullscreenIfPossible = useCallback(async () => {
    try {
      const container = presentationContainerRef.current
      if (container && container.requestFullscreen) {
        await container.requestFullscreen()
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      }
    } catch (error) {
      console.warn('Unable to enter fullscreen mode:', error)
    }
  }, [])

  const handleStartLecture = async () => {
    if (!currentDoc) {
      setErrorMessage('Please upload a document before starting the lecture mode.')
      return
    }

    setErrorMessage('')

    // 강의 시작
    try {
      const title = lectureTitle.trim() || `Lecture - ${selectedFileMeta?.name || 'Untitled'}`
      const lecture = await startLecture({
        professor_id: 'prof_001',
        title: title,
        description: `Lecture notes: ${selectedFileMeta?.name || 'No file'}`
      })

      setLectureId(lecture.id)
      setLectureTitle(lecture.title)
      setIsPresentationMode(true)
      await enterFullscreenIfPossible()

      // // ============================================
      // // 🧪 TEST: 하드코딩된 테스트용 알림 추가
      // // ============================================
      // // 이 알림은 기능 테스트를 위한 것입니다.
      // // 실제 사용 시에는 이 코드를 제거하거나 주석 처리하세요.
      // // ============================================
      // setTimeout(() => {
      //   const testNotification = {
      //     id: 'test-notification-' + Date.now(),
      //     studentName: 'Alex T.',
      //     question: 'Can you explain why the Calvin cycle is also called the light-independent reaction if it relies on products from the light-dependent reactions?',
      //     isNew: true,
      //     isFiltered: true, // 중요 질문으로 표시
      //     timeAgo: 120, // 2분 전
      //     slideNumber: 5
      //   }
      //   setStudentNotifications(prev => [testNotification, ...prev])
      //   console.log('🧪 TEST: 테스트 알림이 추가되었습니다:', testNotification)
      // }, 2000) // 2초 후에 알림 표시
      // // ============================================
    } catch (error) {
      console.error('Error starting lecture:', error)
      setErrorMessage('Failed to start lecture. Please try again.')
    }
  }

  const handleExitPresentation = async () => {
    setIsPresentationMode(false)
    setIsRecording(false)
    setRecordingTime(0)
    // WebSocket은 useEffect cleanup에서 자동으로 닫힘
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen()
      }
    } catch (error) {
      console.warn('Unable to exit fullscreen mode:', error)
    }
  }

  const handleToggleRecording = () => {
    if (!lectureId) {
      setErrorMessage('Please start the lecture first.')
      return
    }
    setIsRecording(prev => !prev)
    if (!isRecording) {
      setRecordingTime(0)
    }
  }

  const handleQuestionClick = (notification) => {
    // Open the sidebar to show all questions
    setShowQuestionsSidebar(true)
    // Mark notification as read
    setStudentNotifications(prev =>
      prev.map(n => n.id === notification.id ? { ...n, isNew: false } : n)
    )
  }

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const extension = normalizeExtension(getExtensionFromName(file.name))
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      setErrorMessage('Unsupported file type. Please upload a PDF or PPTX file.')
      return
    }

    resetBlobUrl()
    const blobUrl = URL.createObjectURL(file)
    blobUrlRef.current = blobUrl

    setViewerDocument({
      uri: blobUrl,
      fileType: extension,
      name: file.name,
      isBlob: true
    })

    setSelectedFileMeta({
      name: file.name,
      size: file.size,
      type: extension
    })
    setErrorMessage('')
    setInputUrl('')
  }

  const handleUrlSubmit = (event) => {
    event.preventDefault()
    if (!inputUrl.trim()) {
      setErrorMessage('Please enter a file URL to load.')
      return
    }

    try {
      const parsedUrl = new URL(inputUrl.trim())
      const extension = normalizeExtension(getExtensionFromName(parsedUrl.pathname))

      if (!SUPPORTED_EXTENSIONS.includes(extension)) {
        setErrorMessage('Unsupported URL format. Please provide a link that ends with .pdf or .pptx.')
        return
      }

      setViewerDocument({
        uri: parsedUrl.toString(),
        fileType: extension,
        name: parsedUrl.pathname.split('/').pop() || `lecture-note.${extension}`
      })

      setSelectedFileMeta({
        name: parsedUrl.pathname.split('/').pop() || `lecture-note.${extension}`,
        size: null,
        type: extension
      })
      setErrorMessage('')
    } catch (error) {
      console.error('Invalid URL provided:', error)
      setErrorMessage('The URL appears to be invalid. Please check and try again.')
    }
  }

  const clearSelection = () => {
    resetBlobUrl()
    setDocuments([])
    setSelectedFileMeta(null)
    setErrorMessage('')
  }

  if (isPresentationMode && currentDoc) {
    return (
      <div
        ref={presentationContainerRef}
        className="bg-black text-white h-screen w-screen fixed inset-0 overflow-hidden"
        style={{ zIndex: 999 }}
      >
        {/* Top Right Buttons */}
        <div className="absolute top-6 right-6 z-50 flex items-center space-x-3">
          {/* Finish Lecture Button */}
          <button
            onClick={async () => {
              // 전체 화면 해제
              try {
                if (document.fullscreenElement && document.exitFullscreen) {
                  await document.exitFullscreen()
                }
              } catch (error) {
                console.warn('Unable to exit fullscreen mode:', error)
              }
              // 프레젠테이션 모드 종료
              setIsPresentationMode(false)
              setIsRecording(false)
              setRecordingTime(0)
              // Lecture Analysis로 이동
              if (onFinishLecture) {
                onFinishLecture()
              }
            }}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full shadow-lg hover:shadow-xl transition-all font-medium flex items-center space-x-2"
          >
            <span>Finish Lecture</span>
          </button>
          {/* Exit Button */}
          <button
            onClick={handleExitPresentation}
            className="px-4 py-2 bg-white/90 text-slate-900 rounded-full shadow hover:bg-white transition-colors"
          >
            <div className="flex items-center space-x-2 text-sm font-medium">
              <X className="w-4 h-4" />
              <span>Exit Presentation</span>
            </div>
          </button>
        </div>

        {/* Main Content Area */}
        <div className="w-full h-full absolute inset-0" style={{ zIndex: 1 }}>
          <div ref={docViewerRef} className="w-full h-full overflow-hidden" style={{ backgroundColor: 'white' }}>
            {presentationDocViewer}
          </div>
        </div>

        {/* Bottom Left: Recording Indicator */}
        <div className="absolute bottom-6 left-6 z-40 pointer-events-none">
          <div className="flex items-center space-x-3 pointer-events-auto">
            <button
              onClick={handleToggleRecording}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${isRecording
                ? 'bg-red-600 hover:bg-red-700 shadow-lg shadow-red-500/50'
                : 'bg-gray-700 hover:bg-gray-600'
                }`}
            >
              <div className={`w-4 h-4 rounded-full ${isRecording ? 'bg-white' : 'bg-gray-400'}`} />
            </button>
            {isRecording && (
              <span className="text-white text-lg font-mono font-medium">
                {formatTime(recordingTime)}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Center: Slide Navigation */}
        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-40 pointer-events-none">
          <div className="flex items-center space-x-4 bg-gray-900/90 backdrop-blur-sm px-6 py-3 rounded-full pointer-events-auto shadow-2xl">
            <button
              onClick={() => handleSlideNavigation('prev')}
              disabled={currentSlide === 1}
              className={`p-2 rounded-full transition-colors ${currentSlide === 1
                ? 'text-gray-500 cursor-not-allowed'
                : 'text-white hover:bg-white/20'
                }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-white text-base font-medium min-w-[120px] text-center">
              Slide {currentSlide} of {totalSlides}
            </span>
            <button
              onClick={() => handleSlideNavigation('next')}
              disabled={currentSlide === totalSlides}
              className={`p-2 rounded-full transition-colors ${currentSlide === totalSlides
                ? 'text-gray-500 cursor-not-allowed'
                : 'text-white hover:bg-white/20'
                }`}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* WhisperRecorder - 녹음 기능 (프레젠테이션 모드에서는 UI 숨김) */}
        {lectureId && (
          <WhisperRecorder
            lectureId={lectureId}
            isRecording={isRecording}
            onRecordingChange={setIsRecording}
            hideUI={true}
          />
        )}

        {/* Floating Questions Button - Bottom Right */}
        <div className="fixed bottom-6 right-6 z-[999] pointer-events-none">
          <button
            onClick={() => setShowQuestionsSidebar(true)}
            className={`pointer-events-auto bg-blue-600 hover:bg-blue-700 text-white rounded-full p-5 shadow-2xl transition-all hover:scale-110 focus:outline-none focus:ring-4 focus:ring-blue-400/50 ${
              filteredQuestionsCount > 0 
                ? 'animate-bounce' 
                : ''
            }`}
            title={`View all student questions${filteredQuestionsCount > 0 ? ` (${filteredQuestionsCount} need attention)` : ''}`}
          >
            <MessageCircle className="w-7 h-7" />
            {/* Debug info */}
            {filteredQuestionsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center border-2 border-white">
                {filteredQuestionsCount}
              </span>
            )}
          </button>
        </div>

        {/* Questions Sidebar */}
        {showQuestionsSidebar && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-end bg-black/30 backdrop-blur-sm"
            onClick={() => setShowQuestionsSidebar(false)}>
            <div
              className="bg-white h-full w-full max-w-xl shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-purple-50">
                <div className="flex items-center space-x-3">
                  <MessageCircle className="w-6 h-6 text-blue-600" />
                  <h2 className="text-xl font-bold text-gray-900">Student Questions</h2>
                  <span className="px-2 py-1 bg-blue-600 text-white text-xs font-bold rounded-full">
                    {allQuestions.length}
                  </span>
                </div>
                <button
                  onClick={() => setShowQuestionsSidebar(false)}
                  className="text-gray-500 hover:text-gray-700 transition-colors p-2 rounded-lg hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Questions List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {allQuestions.length === 0 ? (
                  <div className="text-center text-gray-500 py-12">
                    <MessageCircle className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                    <p className="font-medium">No questions yet</p>
                    <p className="text-sm mt-1">
                      Questions from students will appear here
                    </p>
                  </div>
                ) : (
                  allQuestions
                    .sort((a, b) => {
                      // Sort: is_filtered first, then by id descending
                      if (a.question.is_filtered !== b.question.is_filtered) {
                        return a.question.is_filtered ? -1 : 1
                      }
                      return b.question.id - a.question.id
                    })
                    .map((item) => (
                      <div
                        key={item.question.id}
                        className={`border rounded-lg p-4 transition-all ${
                          item.question.is_filtered
                            ? 'border-red-400 bg-red-50 shadow-md'
                            : 'border-blue-200 bg-blue-50'
                        }`}
                      >
                        {/* Status Badge */}
                        <div className="flex items-center justify-start mb-3">
                          {item.question.is_filtered ? (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-red-600 text-white shadow-sm">
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              NEEDS PROFESSOR
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-blue-600 text-white shadow-sm">
                              <Bot className="w-3 h-3 mr-1" />
                              AI ANSWERED
                            </span>
                          )}
                        </div>

                        {/* Context Summary */}
                        {item.question.context && (
                          <div className="mb-3 pb-3 border-b border-gray-300">
                            <p className="text-xs font-semibold text-gray-600 mb-1">CONTEXT:</p>
                            <p className="text-sm text-gray-700 italic">
                              {item.question.context}
                            </p>
                          </div>
                        )}

                        {/* Question Text */}
                        <div className="mb-3">
                          <p className="text-xs font-semibold text-gray-600 mb-1">QUESTION:</p>
                          <p className="text-base text-gray-900 leading-relaxed font-medium">
                            {item.question.question_text}
                          </p>
                        </div>

                        {/* AI Answer - 2 lines max with ellipsis */}
                        {item.answers && item.answers.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-gray-300">
                            {item.answers
                              .filter(answer => answer.answer_type === 'llm')
                              .map((answer) => {
                                // Truncate to 2 lines
                                const maxLength = 120;
                                const truncated = answer.answer_text.length > maxLength 
                                  ? answer.answer_text.substring(0, maxLength).trim() + '...'
                                  : answer.answer_text;
                                
                                return (
                                  <div key={answer.id}>
                                    <p className="text-xs font-semibold text-gray-600 mb-1">AI'S ANSWER:</p>
                                    <p className="text-sm text-gray-800 leading-relaxed line-clamp-2">
                                      {truncated}
                                    </p>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center">
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-indigo-100 mr-4">
              <FileText className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">Lecture Notes Viewer</h1>
              <p className="text-sm text-slate-500 mt-1">
                Upload or link a PDF / PPTX file to present lecture notes alongside your session.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-[340px,1fr] gap-6">
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Add Lecture Notes</h2>

              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">
                    Upload file
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-slate-200 rounded-xl hover:border-indigo-300 transition-colors cursor-pointer bg-slate-50">
                    <input
                      type="file"
                      accept=".pdf,.pptx,.ppt"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <Upload className="w-8 h-8 text-indigo-500 mb-2" />
                    <span className="text-sm font-medium text-slate-800 mb-1">
                      Drop file or browse
                    </span>
                    <span className="text-xs text-slate-500">
                      Supports PDF and PPTX (up to browser limits)
                    </span>
                  </label>
                </div>

                <div className="relative">
                  <form onSubmit={handleUrlSubmit} className="space-y-3">
                    <label className="text-sm font-medium text-slate-700 block">
                      Paste file URL
                    </label>
                    <div className="flex rounded-xl border border-slate-200 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100 overflow-hidden">
                      <div className="px-3 flex items-center bg-slate-50 border-r border-slate-200">
                        <LinkIcon className="w-4 h-4 text-slate-400" />
                      </div>
                      <input
                        type="url"
                        value={inputUrl}
                        onChange={(e) => setInputUrl(e.target.value)}
                        placeholder="https://example.com/lecture-notes.pdf"
                        className="flex-1 px-3 py-2 text-sm text-slate-800 outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
                      >
                        Load
                      </button>
                    </div>
                  </form>
                </div>

                {errorMessage && (
                  <div className="flex items-start p-3 bg-rose-50 border border-rose-100 text-rose-700 rounded-lg text-sm">
                    <AlertCircle className="w-4 h-4 mr-2 mt-0.5 flex-shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-xs text-indigo-800">
                  <p className="font-medium text-indigo-900 mb-1">Tips</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>For PPTX files hosted online, ensure the link is publicly accessible.</li>
                    <li>You can upload local PDF or PPTX files directly from your device.</li>
                    <li>Use browser fullscreen (F11) for larger viewing during lectures.</li>
                  </ul>
                </div>

                {selectedFileMeta && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{selectedFileMeta.name}</p>
                        <p className="text-xs text-slate-500 uppercase tracking-wide mt-1">
                          {selectedFileMeta.type.toUpperCase()} {selectedFileMeta.size ? `• ${formatBytes(selectedFileMeta.size)}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={clearSelection}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Clear
                      </button>
                    </div>

                    {!lectureId && (
                      <div className="mt-4">
                        <label className="block text-xs font-medium text-slate-700 mb-2">
                          Lecture Title (Optional)
                        </label>
                        <input
                          type="text"
                          value={lectureTitle}
                          onChange={(e) => setLectureTitle(e.target.value)}
                          placeholder={`Default: ${selectedFileMeta.name}`}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        />
                      </div>
                    )}

                    <button
                      onClick={handleStartLecture}
                      className="mt-4 w-full inline-flex items-center justify-center px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={!currentDoc}
                    >
                      <Maximize2 className="w-4 h-4 mr-2" />
                      Start Lecture
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 min-h-[480px] flex flex-col">
            {currentDoc ? (
              <DocViewer
                key={`preview-${documents[0]?.uri}`}
                documents={documents}
                pluginRenderers={DocViewerRenderers}
                className="flex-1 rounded-2xl overflow-hidden"
                config={{
                  header: {
                    disableHeader: false,
                    disableFileName: false,
                    retainURLParams: true
                  },
                  pdfZoom: {
                    defaultZoom: 1.1,
                    zoomJump: 0.2
                  }
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center flex-1 text-center text-slate-500 p-12">
                <FileText className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-lg font-medium text-slate-800 mb-2">No lecture note selected</h3>
                <p className="text-sm">
                  Upload a PDF or PPTX file, or paste a public link to load your lecture notes here.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default LectureNotesScreen

