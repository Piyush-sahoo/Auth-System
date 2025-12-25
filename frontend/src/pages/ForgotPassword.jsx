import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, api } from '../App'

export default function ForgotPassword() {
    const [step, setStep] = useState(1) // 1: email, 2: otp, 3: new password
    const [email, setEmail] = useState('')
    const [otp, setOtp] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [loading, setLoading] = useState(false)

    const { resetPassword, forgotPassword } = useAuth()
    const navigate = useNavigate()

    async function handleEmailSubmit(e) {
        e.preventDefault()
        setError('')
        setLoading(true)

        try {
            await forgotPassword(email)
            setSuccess('If an account exists, a reset code has been sent.')
            setStep(2)
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    async function handleResetSubmit(e) {
        e.preventDefault()
        setError('')

        if (newPassword !== confirmPassword) {
            setError('Passwords do not match')
            return
        }

        if (newPassword.length < 8) {
            setError('Password must be at least 8 characters')
            return
        }

        setLoading(true)

        try {
            await resetPassword(email, otp, newPassword)
            setSuccess('Password reset successfully!')
            setTimeout(() => navigate('/login'), 2000)
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="logo">
                    <div className="logo-icon">🔑</div>
                    <span className="logo-text">Reset Password</span>
                </div>

                {step === 1 && (
                    <>
                        <h1>Forgot Password?</h1>
                        <p className="subtitle">Enter your email to receive a reset code</p>

                        {error && <div className="alert alert-error">{error}</div>}
                        {success && <div className="alert alert-success">{success}</div>}

                        <form onSubmit={handleEmailSubmit}>
                            <div className="form-group">
                                <label htmlFor="email">Email</label>
                                <input
                                    id="email"
                                    type="email"
                                    placeholder="you@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </div>

                            <button type="submit" className="btn btn-primary" disabled={loading}>
                                {loading ? <span className="spinner"></span> : 'Send Reset Code'}
                            </button>
                        </form>
                    </>
                )}

                {step === 2 && (
                    <>
                        <h1>Reset Password</h1>
                        <p className="subtitle">Enter the code sent to {email}</p>

                        {error && <div className="alert alert-error">{error}</div>}
                        {success && <div className="alert alert-success">{success}</div>}

                        <form onSubmit={handleResetSubmit}>
                            <div className="form-group">
                                <label htmlFor="otp">Reset Code</label>
                                <input
                                    id="otp"
                                    type="text"
                                    placeholder="123456"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                    maxLength={6}
                                />
                            </div>

                            <div className="form-group">
                                <label htmlFor="newPassword">New Password</label>
                                <input
                                    id="newPassword"
                                    type="password"
                                    placeholder="Min. 8 characters"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label htmlFor="confirmPassword">Confirm Password</label>
                                <input
                                    id="confirmPassword"
                                    type="password"
                                    placeholder="Repeat password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                />
                            </div>

                            <button type="submit" className="btn btn-primary" disabled={loading}>
                                {loading ? <span className="spinner"></span> : 'Reset Password'}
                            </button>
                        </form>
                    </>
                )}

                <p className="auth-link">
                    <Link to="/login">← Back to Login</Link>
                </p>
            </div>
        </div>
    )
}
