import { useState, useEffect } from 'react'
import { BookOpen } from 'lucide-react'
import StudentQuestionForm from './components/StudentQuestionForm'
import { getLecture } from './api'

function StudentApp() {
  const [lectureId, setLectureId] = useState('')
  const [lecture, setLecture] = useState(null)
  const [error, setError] = useState(null)

  const handleJoinLecture = async () => {
    if (!lectureId.trim()) return

    try {
      setError(null)
      const data = await getLecture(parseInt(lectureId))
      
      if (data.status === 'ended') {
        setError('This lecture has ended.')
        setLecture(null)
      } else {
        setLecture(data)
      }
    } catch (err) {
      console.error('Error loading lecture:', err)
      setError('Lecture not found. Please check the ID.')
      setLecture(null)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center">
            <BookOpen className="w-8 h-8 mr-3 text-blue-600" />
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Student Portal
              </h1>
              <p className="text-sm text-gray-600 mt-1">Ask questions during live lectures</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {!lecture ? (
          <div className="bg-white rounded-lg shadow-sm p-8">
            <h2 className="text-2xl font-semibold text-gray-900 mb-6">
              Join a Lecture
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Lecture ID
                </label>
                <input
                  type="text"
                  value={lectureId}
                  onChange={(e) => setLectureId(e.target.value)}
                  placeholder="Enter the lecture ID provided by your professor"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg"
                  onKeyPress={(e) => e.key === 'Enter' && handleJoinLecture()}
                />
              </div>

              {error && (
                <div className="p-3 bg-red-100 text-red-800 rounded-lg">
                  {error}
                </div>
              )}

              <button
                onClick={handleJoinLecture}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-lg transition-colors"
              >
                Join Lecture
              </button>
            </div>

            <div className="mt-8 p-4 bg-blue-50 rounded-lg">
              <h3 className="font-medium text-gray-900 mb-2">How to use:</h3>
              <ol className="list-decimal list-inside space-y-1 text-sm text-gray-700">
                <li>Get the lecture ID from your professor</li>
                <li>Enter the ID above and click "Join Lecture"</li>
                <li>Ask your questions during the lecture</li>
                <li>Receive AI-generated answers or professor responses</li>
              </ol>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Lecture Info */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                {lecture.title}
              </h2>
              {lecture.description && (
                <p className="text-gray-600 mb-4">{lecture.description}</p>
              )}
              <div className="flex items-center text-sm text-gray-500">
                <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full font-medium">
                  Live
                </span>
                <button
                  onClick={() => {
                    setLecture(null)
                    setLectureId('')
                  }}
                  className="ml-auto text-blue-600 hover:text-blue-700"
                >
                  Leave Lecture
                </button>
              </div>
            </div>

            {/* Question Form */}
            <StudentQuestionForm lectureId={lecture.id} />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 text-center text-sm text-gray-600 pb-8">
        <p>Powered by AI • Real-time Q&A System</p>
      </footer>
    </div>
  )
}

export default StudentApp

