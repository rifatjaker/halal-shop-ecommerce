import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { storeInfo } from '../data/storeConfig';
import BrandLogo from '../components/BrandLogo';
import { loginCustomer, registerCustomer } from '../lib/customerAuthApi';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useStore();
  const [mode, setMode] = useState('login'); // login | register
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const customer = mode === 'register'
        ? await registerCustomer(form)
        : await loginCustomer(form);
      login(customer);
      navigate('/');
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Could not authenticate. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <BrandLogo className="mb-1 h-14 w-14 object-contain" />
          <strong>Nagoya Cravings</strong>
          <span className="brand-tagline">{storeInfo.tagline}</span>
        </div>

        <div className="auth-tabs">
          <button
            className={mode === 'login' ? 'active' : ''}
            type="button"
            disabled={loading}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Login
          </button>
          <button
            className={mode === 'register' ? 'active' : ''}
            type="button"
            disabled={loading}
            onClick={() => { setMode('register'); setError(''); }}
          >
            Register
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === 'register' && (
            <label>
              Full name
              <span className="auth-input-wrap">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21v-2a8 8 0 0 1 16 0v2z" />
                </svg>
                <input
                  id="customer-name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  maxLength={120}
                  placeholder="e.g. Abdullah Rahman"
                  value={form.name}
                  onChange={set('name')}
                  required
                  disabled={loading}
                />
              </span>
            </label>
          )}
          <label>
            Email address
            <span className="auth-input-wrap">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              <input
                id="customer-email"
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
                value={form.email}
                onChange={set('email')}
                required
                disabled={loading}
              />
            </span>
          </label>
          <label>
            Password
            <span className="auth-input-wrap">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
              <input
                id="customer-password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={6}
                maxLength={72}
                placeholder="•••••••• (min 6 chars)"
                value={form.password}
                onChange={set('password')}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                    <path d="M9.9 5.2A11 11 0 0 1 12 5c5 0 9 7 9 7a15 15 0 0 1-3.1 3.8" />
                    <path d="M6.2 6.2C3.8 7.8 2 12 2 12s4 7 10 7a10 10 0 0 0 3-.5" />
                  </svg>
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </span>
          </label>

          {mode === 'login' && (
            <div className="auth-row">
              <label className="auth-check">
                <input type="checkbox" defaultChecked /> Remember me
              </label>
              <a href="#" onClick={(e) => e.preventDefault()}>Forgot password?</a>
            </div>
          )}

          {error && <div className="auth-error" role="alert">⚠️ {error}</div>}

          <button className="btn primary btn-block" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Login →' : 'Create Account →'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? (
            <>New to Nagoya Cravings?{' '}
              <button type="button" disabled={loading} onClick={() => { setMode('register'); setError(''); }}>Create an account</button>
            </>
          ) : (
            <>Already have an account?{' '}
              <button type="button" disabled={loading} onClick={() => { setMode('login'); setError(''); }}>Login</button>
            </>
          )}
        </p>

        <Link to="/" className="auth-back">← Continue as guest / back to store</Link>
      </div>
    </div>
  );
}
