import { useState } from 'react'
import { Users, BookOpen, FileText, BarChart3 } from 'lucide-react'
import App from './App'
import StudentApp from './StudentApp'
import LectureNotesScreen from './LectureNotesScreen'
import LectureAnalysisScreen from './LectureAnalysisScreen'

function Router() {
  const [view, setView] = useState(null) // 'professor' | 'student' | null

  if (view === 'professor') {
    return (
      <div>
        <button
          onClick={() => setView(null)}
          className="fixed top-4 right-4 z-50 px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 text-sm"
        >
          ← Back to Menu
        </button>
        <App />
      </div>
    )
  }

  if (view === 'student') {
    return (
      <div>
        <button
          onClick={() => setView(null)}
          className="fixed top-4 right-4 z-50 px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 text-sm"
        >
          ← Back to Menu
        </button>
        <StudentApp />
      </div>
    )
  }

  if (view === 'notes') {
    return (
      <div>
        <button
          onClick={() => setView(null)}
          className="fixed top-4 right-4 z-50 px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 text-sm"
        >
          ← Back to Menu
        </button>
        <LectureNotesScreen />
      </div>
    )
  }

  if (view === 'analysis') {
    return (
      <div>
        <LectureAnalysisScreen
          lectureId={null}
          onBack={() => setView(null)}
        />
      </div>
    )
  }

  // Landing page
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full">
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-gray-900 mb-4">
            Interactive Education System
          </h1>
          <p className="text-xl text-gray-600">
            AI-Powered Real-time Q&A for Lectures
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Professor Card */}
          <button
            onClick={() => setView('professor')}
            className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-all transform hover:-translate-y-1 text-left"
          >
            <div className="flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <Users className="w-8 h-8 text-blue-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Professor Dashboard
            </h2>
            <p className="text-gray-600 mb-4">
              Start lectures, view transcriptions, and manage student questions in real-time
            </p>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mr-2"></span>
                Live transcription with Whisper
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mr-2"></span>
                AI-filtered question prioritization
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mr-2"></span>
                Real-time Q&A management
              </li>
            </ul>
            <div className="mt-6 text-blue-600 font-medium">
              Open Dashboard →
            </div>
          </button>

          {/* Student Card */}
          <button
            onClick={() => setView('student')}
            className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-all transform hover:-translate-y-1 text-left"
          >
            <div className="flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
              <BookOpen className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Student Portal
            </h2>
            <p className="text-gray-600 mb-4">
              Join lectures and ask questions with instant AI assistance and professor feedback
            </p>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-green-600 rounded-full mr-2"></span>
                Ask questions anytime
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-green-600 rounded-full mr-2"></span>
                Get instant AI answers
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-green-600 rounded-full mr-2"></span>
                Receive professor responses
              </li>
            </ul>
            <div className="mt-6 text-green-600 font-medium">
              Open Portal →
            </div>
          </button>

          {/* Lecture Notes Card */}
          <button
            onClick={() => setView('notes')}
            className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-all transform hover:-translate-y-1 text-left"
          >
            <div className="flex items-center justify-center w-16 h-16 bg-purple-100 rounded-full mb-4">
              <FileText className="w-8 h-8 text-purple-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Lecture Notes Viewer
            </h2>
            <p className="text-gray-600 mb-4">
              Display lecture slides or PDF notes in a dedicated browser-ready viewer.
            </p>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-purple-600 rounded-full mr-2"></span>
                Upload PDF and PPTX files
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-purple-600 rounded-full mr-2"></span>
                Paste shareable links for hosted documents
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-purple-600 rounded-full mr-2"></span>
                Ideal for projector or screen sharing
              </li>
            </ul>
            <div className="mt-6 text-purple-600 font-medium">
              Open Viewer →
            </div>
          </button>

          {/* Lecture Analysis Card */}
          <button
            onClick={() => setView('analysis')}
            className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-all transform hover:-translate-y-1 text-left"
          >
            <div className="flex items-center justify-center w-16 h-16 bg-orange-100 rounded-full mb-4">
              <BarChart3 className="w-8 h-8 text-orange-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Lecture Analysis
            </h2>
            <p className="text-gray-600 mb-4">
              Review lecture performance, student engagement, and question patterns after class.
            </p>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-orange-600 rounded-full mr-2"></span>
                Question statistics and trends
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-orange-600 rounded-full mr-2"></span>
                Student understanding metrics
              </li>
              <li className="flex items-center">
                <span className="w-1.5 h-1.5 bg-orange-600 rounded-full mr-2"></span>
                Engagement timeline visualization
              </li>
            </ul>
            <div className="mt-6 text-orange-600 font-medium">
              View Analysis →
            </div>
          </button>
        </div>

        <div className="mt-12 text-center">
          <p className="text-sm text-gray-600">
            Powered by OpenAI GPT-5-mini • Real-time WebSocket Updates
          </p>
        </div>
      </div>
    </div>
  )
}

export default Router

