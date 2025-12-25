import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect, createContext, useContext } from 'react'
import Login from './pages/Login'
import Register from './pages/Register'
import VerifyEmail from './pages/VerifyEmail'
import Dashboard from './pages/Dashboard'
import ForgotPassword from './pages/ForgotPassword'

// Auth Context
export const AuthContext = createContext(null)

export function useAuth() {
    return useContext(AuthContext)
}

// API base URL
const API_URL = 'http://localhost:3000'

// API helper
export async function api(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
        credentials: 'include', // Include cookies
    })

    const data = await response.json()

    if (!response.ok) {
        throw new Error(data.error || 'Something went wrong')
    }

    return data
}

function App() {
    const [user, setUser] = useState(null)
    const [loading, setLoading] = useState(true)

    // Check if user is logged in on mount
    useEffect(() => {
        checkAuth()
    }, [])

    async function checkAuth() {
        try {
            const data = await api('/auth/me')
            setUser(data.data.user)
        } catch (error) {
            setUser(null)
        } finally {
            setLoading(false)
        }
    }

    async function login(email, password) {
        const data = await api('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        })

        if (data.data?.user) {
            setUser(data.data.user)
        }

        return data
    }

    async function register(email, password, name) {
        const data = await api('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ email, password, name }),
        })
        return data
    }

    async function verifyEmail(email, otp) {
        const data = await api('/auth/verify-email', {
            method: 'POST',
            body: JSON.stringify({ email, otp }),
        })

        if (data.data?.user) {
            setUser(data.data.user)
        }

        return data
    }

    async function logout() {
        try {
            await api('/auth/logout', { method: 'POST' })
        } catch (error) {
            // Ignore errors
        }
        setUser(null)
    }

    async function forgotPassword(email) {
        return await api('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email }),
        })
    }

    async function resetPassword(email, otp, newPassword) {
        return await api('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email, otp, newPassword }),
        })
    }

    if (loading) {
        return (
            <div className="auth-container">
                <div className="auth-bg"></div>
                <div className="spinner" style={{ width: 40, height: 40 }}></div>
            </div>
        )
    }

    return (
        <AuthContext.Provider value={{
            user,
            login,
            register,
            verifyEmail,
            logout,
            forgotPassword,
            resetPassword,
            checkAuth,
        }}>
            <BrowserRouter>
                <div className="auth-bg"></div>
                <Routes>
                    <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
                    <Route path="/register" element={user ? <Navigate to="/dashboard" /> : <Register />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/dashboard" element={user ? <Dashboard /> : <Navigate to="/login" />} />
                    <Route path="/oauth/callback" element={<OAuthCallback />} />
                    <Route path="/" element={<Navigate to={user ? "/dashboard" : "/login"} />} />
                </Routes>
            </BrowserRouter>
        </AuthContext.Provider>
    )
}

// OAuth Callback Handler
function OAuthCallback() {
    const { checkAuth } = useAuth()

    useEffect(() => {
        checkAuth().then(() => {
            window.location.href = '/dashboard'
        })
    }, [])

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="logo">
                    <div className="logo-icon">🛡️</div>
                    <span className="logo-text">AuthForge</span>
                </div>
                <p style={{ textAlign: 'center' }}>Completing login...</p>
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
                    <div className="spinner"></div>
                </div>
            </div>
        </div>
    )
}

export default App
