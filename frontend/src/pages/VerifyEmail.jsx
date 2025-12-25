import { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { useAuth, api } from '../App'

export default function VerifyEmail() {
    const [otp, setOtp] = useState(['', '', '', '', '', ''])
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [loading, setLoading] = useState(false)
    const [resending, setResending] = useState(false)

    const inputRefs = useRef([])
    const location = useLocation()
    const navigate = useNavigate()
    const { verifyEmail } = useAuth()

    const email = location.state?.email || ''

    useEffect(() => {
        if (!email) {
            navigate('/register')
        }
    }, [email, navigate])

    function handleChange(index, value) {
        if (!/^\d*$/.test(value)) return

        const newOtp = [...otp]
        newOtp[index] = value.slice(-1)
        setOtp(newOtp)

        // Auto-focus next input
        if (value && index < 5) {
            inputRefs.current[index + 1]?.focus()
        }
    }

    function handleKeyDown(index, e) {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            inputRefs.current[index - 1]?.focus()
        }
    }

    function handlePaste(e) {
        e.preventDefault()
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
        const newOtp = pasted.split('').concat(Array(6 - pasted.length).fill(''))
        setOtp(newOtp)

        if (pasted.length === 6) {
            inputRefs.current[5]?.focus()
        }
    }

    async function handleSubmit(e) {
        e.preventDefault()
        setError('')

        const code = otp.join('')
        if (code.length !== 6) {
            setError('Please enter the complete 6-digit code')
            return
        }

        setLoading(true)

        try {
            await verifyEmail(email, code)
            navigate('/dashboard')
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    async function handleResend() {
        setResending(true)
        setError('')
        setSuccess('')

        try {
            await api('/auth/resend-otp', {
                method: 'POST',
                body: JSON.stringify({ email, purpose: 'verify_email' }),
            })
            setSuccess('A new verification code has been sent!')
        } catch (err) {
            setError(err.message)
        } finally {
            setResending(false)
        }
    }

    return (
        <div className="auth-container">
            <div className="auth-card">
                <div className="logo">
                    <div className="logo-icon">📧</div>
                    <span className="logo-text">Verify Email</span>
                </div>

                <h1>Check Your Email</h1>
                <p className="subtitle">
                    We sent a verification code to<br />
                    <strong>{email}</strong>
                </p>

                {/* MailHog Info Box */}
                <div className="alert alert-info" style={{ marginBottom: 20 }}>
                    <strong>📬 Development Mode:</strong><br />
                    Emails go to MailHog, not your real inbox!<br />
                    <a
                        href="http://localhost:8025"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#a5b4fc', fontWeight: 600 }}
                    >
                        👉 Open MailHog to get your code
                    </a>
                </div>

                {error && <div className="alert alert-error">{error}</div>}
                {success && <div className="alert alert-success">{success}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="otp-container" onPaste={handlePaste}>
                        {otp.map((digit, index) => (
                            <input
                                key={index}
                                ref={el => inputRefs.current[index] = el}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={(e) => handleChange(index, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(index, e)}
                                className="otp-input"
                                autoFocus={index === 0}
                            />
                        ))}
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? <span className="spinner"></span> : 'Verify Email'}
                    </button>
                </form>

                <p style={{ textAlign: 'center', marginTop: 24, color: 'var(--text-secondary)' }}>
                    Didn't receive the code?{' '}
                    <button
                        onClick={handleResend}
                        disabled={resending}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--primary)',
                            cursor: 'pointer',
                            fontWeight: 500
                        }}
                    >
                        {resending ? 'Sending...' : 'Resend'}
                    </button>
                </p>

                <p className="auth-link">
                    <Link to="/login">← Back to Login</Link>
                </p>
            </div>
        </div>
    )
}
