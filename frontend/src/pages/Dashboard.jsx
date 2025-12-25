import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth, api } from '../App'

export default function Dashboard() {
    const { user, logout } = useAuth()
    const [sessions, setSessions] = useState([])
    const [activity, setActivity] = useState([])
    const [mfaEnabled, setMfaEnabled] = useState(user?.mfaEnabled || false)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        loadData()
    }, [])

    async function loadData() {
        try {
            const [sessionsRes, activityRes] = await Promise.all([
                api('/user/sessions'),
                api('/user/activity?limit=10'),
            ])
            setSessions(sessionsRes.data?.sessions || [])
            setActivity(activityRes.data?.logs || [])
        } catch (err) {
            console.error('Failed to load data:', err)
        } finally {
            setLoading(false)
        }
    }

    async function toggleMfa() {
        try {
            if (mfaEnabled) {
                await api('/user/mfa/disable', { method: 'POST' })
            } else {
                await api('/user/mfa/enable', { method: 'POST' })
            }
            setMfaEnabled(!mfaEnabled)
        } catch (err) {
            console.error('Failed to toggle MFA:', err)
        }
    }

    async function revokeSession(id) {
        try {
            await api(`/user/sessions/${id}`, { method: 'DELETE' })
            setSessions(sessions.filter(s => s.id !== id))
        } catch (err) {
            console.error('Failed to revoke session:', err)
        }
    }

    async function revokeAllSessions() {
        try {
            await api('/user/sessions', { method: 'DELETE' })
            logout()
        } catch (err) {
            console.error('Failed to revoke sessions:', err)
        }
    }

    function formatDate(dateString) {
        return new Date(dateString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    function getEventIcon(eventType) {
        if (eventType.includes('login.success')) return 'success'
        if (eventType.includes('failed')) return 'error'
        if (eventType.includes('mfa')) return 'warning'
        return 'info'
    }

    function formatEventType(eventType) {
        const labels = {
            'user.register': 'Account Created',
            'user.login.success': 'Successful Login',
            'user.login.failed': 'Failed Login Attempt',
            'user.logout': 'Logged Out',
            'user.password.change': 'Password Changed',
            'user.mfa.enable': 'MFA Enabled',
            'user.mfa.disable': 'MFA Disabled',
            'token.refresh': 'Session Refreshed',
            'user.email.verify': 'Email Verified',
        }
        return labels[eventType] || eventType.replace(/\./g, ' ')
    }

    return (
        <div className="dashboard">
            {/* Header */}
            <header className="dashboard-header">
                <div className="container">
                    <div className="logo">
                        <div className="logo-icon">🛡️</div>
                        <span className="logo-text">AuthForge</span>
                    </div>

                    <nav className="dashboard-nav">
                        <Link to="/dashboard">Dashboard</Link>
                        <Link to="/dashboard">Settings</Link>
                    </nav>

                    <div className="user-menu">
                        <div className="user-avatar">
                            {user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || '?'}
                        </div>
                        <button
                            onClick={logout}
                            className="btn btn-outline"
                            style={{ padding: '8px 16px', fontSize: 14 }}
                        >
                            Logout
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="dashboard-content">
                <div className="container">
                    <h1 className="dashboard-title">Welcome, {user?.name || 'User'}! 👋</h1>
                    <p className="dashboard-subtitle">Manage your account security and sessions</p>

                    {/* Stats */}
                    <div className="stats-grid">
                        <div className="stat-card">
                            <div className="stat-icon primary">🔐</div>
                            <div className="stat-value">{sessions.length}</div>
                            <div className="stat-label">Active Sessions</div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon success">✅</div>
                            <div className="stat-value">{user?.emailVerified ? 'Yes' : 'No'}</div>
                            <div className="stat-label">Email Verified</div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon warning">🛡️</div>
                            <div className="stat-value">{mfaEnabled ? 'On' : 'Off'}</div>
                            <div className="stat-label">MFA Status</div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon accent">⭐</div>
                            <div className="stat-value">{user?.role || 'USER'}</div>
                            <div className="stat-label">Account Role</div>
                        </div>
                    </div>

                    {/* Two Column Layout */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                        {/* Security Settings */}
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">🔒 Security Settings</h3>
                            </div>

                            <div className="toggle-container">
                                <div className="toggle-info">
                                    <h4>Two-Factor Authentication</h4>
                                    <p>Receive a code via email on each login</p>
                                </div>
                                <label className="toggle">
                                    <input
                                        type="checkbox"
                                        checked={mfaEnabled}
                                        onChange={toggleMfa}
                                    />
                                    <span className="toggle-slider"></span>
                                </label>
                            </div>

                            <div className="toggle-container">
                                <div className="toggle-info">
                                    <h4>Email Notifications</h4>
                                    <p>Get notified about security events</p>
                                </div>
                                <label className="toggle">
                                    <input type="checkbox" defaultChecked />
                                    <span className="toggle-slider"></span>
                                </label>
                            </div>
                        </div>

                        {/* Account Info */}
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">👤 Account Info</h3>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                <div>
                                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>Email</div>
                                    <div style={{ fontWeight: 500 }}>{user?.email}</div>
                                </div>

                                <div>
                                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>Name</div>
                                    <div style={{ fontWeight: 500 }}>{user?.name || 'Not set'}</div>
                                </div>

                                <div>
                                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>Account ID</div>
                                    <div style={{ fontWeight: 500, fontFamily: 'monospace', fontSize: 12 }}>{user?.id}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Active Sessions */}
                    <div className="card" style={{ marginTop: 24 }}>
                        <div className="card-header">
                            <h3 className="card-title">💻 Active Sessions</h3>
                            <button
                                className="btn btn-outline"
                                style={{ padding: '8px 16px', fontSize: 13 }}
                                onClick={revokeAllSessions}
                            >
                                Revoke All
                            </button>
                        </div>

                        <div className="session-list">
                            {sessions.length === 0 ? (
                                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
                                    No active sessions found
                                </p>
                            ) : (
                                sessions.map((session, index) => (
                                    <div key={session.id} className="session-item">
                                        <div className="session-info">
                                            <div className="session-icon">💻</div>
                                            <div className="session-details">
                                                <h4>{session.deviceInfo?.deviceType || 'Unknown Device'}</h4>
                                                <p>
                                                    {session.deviceInfo?.ip || 'Unknown IP'} •
                                                    Created {formatDate(session.createdAt)}
                                                </p>
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                            {index === 0 && <span className="session-current">Current</span>}
                                            {index !== 0 && (
                                                <button
                                                    className="btn btn-outline"
                                                    style={{ padding: '6px 12px', fontSize: 12 }}
                                                    onClick={() => revokeSession(session.id)}
                                                >
                                                    Revoke
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Recent Activity */}
                    <div className="card" style={{ marginTop: 24 }}>
                        <div className="card-header">
                            <h3 className="card-title">📋 Recent Activity</h3>
                        </div>

                        <div className="activity-list">
                            {activity.length === 0 ? (
                                <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
                                    No recent activity
                                </p>
                            ) : (
                                activity.map((log) => (
                                    <div key={log.id} className="activity-item">
                                        <div className={`activity-dot ${getEventIcon(log.eventType)}`}></div>
                                        <div className="activity-content">
                                            <h4>{formatEventType(log.eventType)}</h4>
                                            <p>
                                                {formatDate(log.createdAt)} •
                                                {log.ipAddress || 'Unknown IP'}
                                            </p>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    )
}
