import { useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { submitStudentQuestion } from '../api'

export default function StudentQuestionForm({ lectureId }) {
  const [studentName, setStudentName] = useState('')
  const [questionText, setQuestionText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [message, setMessage] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!studentName.trim() || !questionText.trim()) {
      setMessage({ type: 'error', text: 'Please fill in all fields' })
      return
    }

    setIsSubmitting(true)
    setMessage(null)

    try {
      const result = await submitStudentQuestion(lectureId, studentName.trim(), questionText.trim())
      
      setMessage({ 
        type: 'success', 
        text: 'Question submitted! You will receive an answer soon.' 
      })
      
      // Clear form
      setQuestionText('')
      
      // Auto-clear success message after 3 seconds
      setTimeout(() => setMessage(null), 3000)
      
      console.log('Question submitted:', result)
    } catch (error) {
      console.error('Error submitting question:', error)
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.detail || 'Failed to submit question. Please try again.' 
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <div className="flex items-center mb-4">
        <MessageCircle className="w-6 h-6 mr-2 text-primary-600" />
        <h2 className="text-2xl font-semibold text-gray-900">
          Ask a Question
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Your Name
          </label>
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Enter your name"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Your Question
          </label>
          <textarea
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="What would you like to ask?"
            rows={4}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            disabled={isSubmitting}
          />
        </div>

        {message && (
          <div className={`p-3 rounded-lg ${
            message.type === 'success' 
              ? 'bg-green-100 text-green-800' 
              : 'bg-red-100 text-red-800'
          }`}>
            {message.text}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center font-medium transition-colors"
        >
          {isSubmitting ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
              Submitting...
            </>
          ) : (
            <>
              <Send className="w-4 h-4 mr-2" />
              Submit Question
            </>
          )}
        </button>
      </form>

      <div className="mt-4 text-sm text-gray-600">
        <p>💡 Your question will be reviewed by AI and forwarded to the professor if needed.</p>
      </div>
    </div>
  )
}

