import { useState } from 'react'
import { LayoutDashboard, Megaphone, Settings, User, X } from 'lucide-react'

function ProfessorDashboard({ onStartClass }) {
  const [activePage, setActivePage] = useState('dashboard') // 'dashboard' | 'announcements'

  // 하드코딩된 강의 데이터
  const courses = [
    {
      id: 1,
      title: 'Introduction to Psychology',
      code: 'PSY101',
      semester: 'Fall 2024',
      students: 82,
      backgroundImage: 'linear-gradient(135deg, #f5e6d3 0%, #e8c4a0 100%)',
      pattern: 'geometric'
    },
    {
      id: 2,
      title: 'Advanced Algorithms',
      code: 'CS450',
      semester: 'Fall 2024',
      students: 45,
      backgroundImage: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
      pattern: 'binary'
    },
    {
      id: 3,
      title: 'Quantum Physics',
      code: 'PHY305',
      semester: 'Spring 2025',
      students: 38,
      backgroundImage: 'linear-gradient(135deg, #0f0c29 0%, #302b63 100%)',
      pattern: 'energy'
    },
    {
      id: 4,
      title: 'Machine Learning',
      code: 'CS580',
      semester: 'Fall 2024',
      students: 52,
      backgroundImage: 'linear-gradient(135deg, #0a1929 0%, #1a3a5a 100%)',
      pattern: 'network'
    }
  ]

  // 하드코딩된 공지사항 데이터
  const announcements = [
    {
      id: 1,
      title: 'Midterm Exam Schedule',
      content: 'The midterm exam for all courses will be held on November 15th, 2024. Please prepare accordingly and review all course materials.',
      date: '2024-10-28',
      category: 'Exam'
    },
    {
      id: 2,
      title: 'Office Hours Update',
      content: 'My office hours have been updated to Tuesdays and Thursdays from 2:00 PM to 4:00 PM. Please schedule appointments in advance.',
      date: '2024-10-25',
      category: 'General'
    },
    {
      id: 3,
      title: 'Assignment Submission Deadline',
      content: 'All assignments for Week 8 must be submitted by Friday, November 1st at 11:59 PM. Late submissions will not be accepted.',
      date: '2024-10-22',
      category: 'Assignment'
    },
    {
      id: 4,
      title: 'Course Materials Available',
      content: 'New course materials and lecture slides for Week 9 have been uploaded to the course portal. Please download and review before the next class.',
      date: '2024-10-20',
      category: 'Course Material'
    }
  ]

  const handleStartClass = (courseId) => {
    // 강의 시작 - LectureNotesScreen으로 이동
    if (onStartClass) {
      onStartClass(courseId)
    }
  }

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    })
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Left Sidebar */}
      <div className="w-64 bg-green-50 flex flex-col">
        {/* User Profile Section */}
        <div className="p-6 border-b border-green-200">
          <div className="flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-orange-100 flex items-center justify-center mb-3">
              <User className="w-8 h-8 text-orange-600" />
            </div>
            <h3 className="text-gray-900 font-semibold text-lg">Welcome, Dr. Smith</h3>
            <p className="text-green-600 text-sm font-medium">Professor</p>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 p-4">
          <button
            onClick={() => setActivePage('dashboard')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg mb-2 transition-colors ${
              activePage === 'dashboard'
                ? 'bg-green-100 text-green-700'
                : 'text-gray-700 hover:bg-green-50'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span className="font-medium">Dashboard</span>
          </button>
          <button
            onClick={() => setActivePage('announcements')}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
              activePage === 'announcements'
                ? 'bg-green-100 text-green-700'
                : 'text-gray-700 hover:bg-green-50'
            }`}
          >
            <Megaphone className="w-5 h-5" />
            <span className="font-medium">Announcements</span>
          </button>
        </nav>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 flex items-center justify-center">
              <X className="w-6 h-6 text-gray-900" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">CourseLink</h1>
          </div>
          <div className="flex items-center space-x-4">
            <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <Settings className="w-5 h-5 text-gray-600" />
            </button>
            <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <User className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-8 overflow-y-auto">
          {activePage === 'dashboard' && (
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-8">My Courses</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {courses.map((course) => (
                  <div
                    key={course.id}
                    className="bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition-shadow"
                  >
                    {/* Course Card Background */}
                    <div
                      className="h-48 relative"
                      style={{
                        background: course.backgroundImage,
                        position: 'relative',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Pattern Overlay */}
                      {course.pattern === 'geometric' && (
                        <div className="absolute inset-0 opacity-20">
                          <svg width="100%" height="100%">
                            <defs>
                              <pattern id="geometric" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
                                <circle cx="20" cy="20" r="8" fill="none" stroke="#8b5a3c" strokeWidth="2" />
                                <polygon points="10,20 20,10 30,20 20,30" fill="none" stroke="#8b5a3c" strokeWidth="2" />
                              </pattern>
                            </defs>
                            <rect width="100%" height="100%" fill="url(#geometric)" />
                          </svg>
                        </div>
                      )}
                      {course.pattern === 'binary' && (
                        <div className="absolute inset-0 opacity-30">
                          <div className="font-mono text-blue-300 text-xs p-4 leading-tight">
                            {Array.from({ length: 20 }, () => 
                              Array.from({ length: 30 }, () => Math.random() > 0.5 ? '1' : '0').join('')
                            ).join('\n')}
                          </div>
                        </div>
                      )}
                      {course.pattern === 'energy' && (
                        <div className="absolute inset-0">
                          <svg width="100%" height="100%">
                            <defs>
                              <linearGradient id="energyGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#ffd700" stopOpacity="0.8" />
                                <stop offset="50%" stopColor="#ff8c00" stopOpacity="0.6" />
                                <stop offset="100%" stopColor="#ff4500" stopOpacity="0.4" />
                              </linearGradient>
                            </defs>
                            {Array.from({ length: 15 }, (_, i) => (
                              <line
                                key={i}
                                x1={`${Math.random() * 100}%`}
                                y1={`${Math.random() * 100}%`}
                                x2={`${Math.random() * 100}%`}
                                y2={`${Math.random() * 100}%`}
                                stroke="url(#energyGradient)"
                                strokeWidth="2"
                              />
                            ))}
                          </svg>
                        </div>
                      )}
                      {course.pattern === 'network' && (
                        <div className="absolute inset-0">
                          <svg width="100%" height="100%">
                            <defs>
                              <radialGradient id="networkGradient" cx="50%" cy="50%">
                                <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.8" />
                                <stop offset="100%" stopColor="#0066cc" stopOpacity="0.3" />
                              </radialGradient>
                            </defs>
                            {Array.from({ length: 20 }, (_, i) => {
                              const x = 50 + (Math.random() - 0.5) * 60
                              const y = 50 + (Math.random() - 0.5) * 60
                              return (
                                <g key={i}>
                                  <circle cx={`${x}%`} cy={`${y}%`} r="3" fill="url(#networkGradient)" />
                                  {i > 0 && (
                                    <line
                                      x1={`${x}%`}
                                      y1={`${y}%`}
                                      x2={`${50 + (Math.random() - 0.5) * 60}%`}
                                      y2={`${50 + (Math.random() - 0.5) * 60}%`}
                                      stroke="url(#networkGradient)"
                                      strokeWidth="1"
                                      opacity="0.4"
                                    />
                                  )}
                                </g>
                              )
                            })}
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Course Details */}
                    <div className="p-6">
                      <h3 className="text-xl font-bold text-gray-900 mb-2">
                        {course.title} - {course.code}
                      </h3>
                      <p className="text-green-600 font-medium mb-2">{course.semester}</p>
                      <p className="text-gray-600 text-sm mb-4">
                        {course.students} Students Enrolled
                      </p>
                      <button
                        onClick={() => handleStartClass(course.id)}
                        className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 px-4 rounded-lg transition-colors"
                      >
                        Start Class
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activePage === 'announcements' && (
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-8">Announcements</h2>
              <div className="space-y-4">
                {announcements.map((announcement) => (
                  <div
                    key={announcement.id}
                    className="bg-white rounded-xl shadow-md p-6 hover:shadow-lg transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full">
                            {announcement.category}
                          </span>
                          <h3 className="text-xl font-bold text-gray-900">
                            {announcement.title}
                          </h3>
                        </div>
                        <p className="text-gray-600 text-sm mb-3">
                          {formatDate(announcement.date)}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                          {announcement.content}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default ProfessorDashboard

