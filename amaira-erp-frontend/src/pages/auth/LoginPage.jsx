// ✅ FIXED: LoginPage.jsx
// Root causes fixed:
//   1. No inline validation — empty submit showed generic toast, not field errors
//      Fix: Inline error state per field shown immediately on blur/submit
//   2. sessionStorage 'loggedOut' sentinel must be cleared on successful login
//      Fix: Clear it before navigating to dashboard
//   3. No loading state on button — user could double-click
//      Fix: Button disabled + spinner during submit

import { useState, startTransition } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
      

export default function LoginPage() {
  const { login }  = useAuth()
  const navigate   = useNavigate()

  const [form,     setForm]     = useState({ email: '', password: '' })
  const [errors,   setErrors]   = useState({ email: '', password: '' })
  const [touched,  setTouched]  = useState({ email: false, password: false })
  const [showPass, setShowPass] = useState(false)
  const [loading,  setLoading]  = useState(false)

  // ✅ FIX: Field-level validation
  const validate = (field, value) => {
    if (field === 'email') {
      if (!value.trim()) return 'Email is required'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address'
    }
    if (field === 'password') {
      if (!value) return 'Password is required'
      if (value.length < 3) return 'Password is too short'
    }
    return ''
  }

  const handleChange = (field, value) => {
    setForm(p => ({ ...p, [field]: value }))
    if (touched[field]) {
      setErrors(p => ({ ...p, [field]: validate(field, value) }))
    }
  }

  const handleBlur = (field) => {
    setTouched(p => ({ ...p, [field]: true }))
    setErrors(p => ({ ...p, [field]: validate(field, form[field]) }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    // Mark all touched on submit attempt
    setTouched({ email: true, password: true })

    // Validate all fields
    const emailErr    = validate('email',    form.email)
    const passwordErr = validate('password', form.password)
    setErrors({ email: emailErr, password: passwordErr })

    // ✅ FIX: Block submit if any validation errors
    if (emailErr || passwordErr) return

    setLoading(true)
    try {
      // ✅ FIX: Clear logout sentinel so PublicLayout redirects properly
      sessionStorage.removeItem('loggedOut')
	  await login(form.email, form.password)
	  toast.success('Welcome back!')
	  navigate('/dashboard', { replace: true })
    } catch (err) {
      const msg = err.response?.data?.message || 'Invalid credentials. Please try again.'
      toast.error(msg)
      // Show field-level error for auth failure
      if (err.response?.status === 401) {
        setErrors(p => ({ ...p, password: 'Incorrect email or password' }))
      }
    } finally {
      setLoading(false)
    }
  }

  const fieldError = (field) => touched[field] && errors[field]

  return (
    <div className="min-h-screen flex overflow-hidden bg-surface-dim">
      <div className="bg-orbs" />

      {/* Left branding */}
      <section className="hidden lg:flex lg:w-3/5 flex-col justify-center items-center p-20 relative sidebar-base">
        <div className="absolute -top-1/4 -left-1/4 w-3/4 h-3/4 rounded-full blur-[140px]"
             style={{background:'radial-gradient(circle,rgba(150,248,255,0.07) 0%,transparent 70%)'}} />
        <div className="absolute -bottom-1/4 -right-1/4 w-2/3 h-2/3 rounded-full blur-[120px]"
             style={{background:'radial-gradient(circle,rgba(209,125,250,0.05) 0%,transparent 70%)'}} />

        <div className="relative z-10 max-w-xl space-y-8 animate-stagger">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
              <span className="material-symbols-outlined text-on-primary text-2xl"
                    style={{fontVariationSettings:"'FILL' 1"}}>hub</span>
            </div>
            <span className="font-headline font-black text-2xl gradient-text">Amaira ERP</span>
          </div>

          <h1 className="font-headline text-6xl font-extrabold tracking-tighter leading-none text-on-surface">
            Amaira ERP —<br/>
            <span className="gradient-text">Elevate Your<br/>Retail</span>
          </h1>

          <p className="text-xl text-on-surface-variant leading-relaxed font-light max-w-md">
            Transform your data into actionable intelligence. Next-generation retail management with glass-morphic, fluid architecture.
          </p>

          <div className="glass-panel p-6 rounded-2xl">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-surface-container-highest">
                <span className="material-symbols-outlined text-3xl text-primary"
                      style={{fontVariationSettings:"'FILL' 1"}}>insights</span>
              </div>
              <div>
                <h3 className="font-headline font-bold text-on-surface">Predictive Analytics</h3>
                <p className="text-on-surface-variant text-sm mt-0.5">Automated forecasting using historical branch data.</p>
              </div>
            </div>
          </div>

          <div className="flex gap-8">
            {[['12,842','Active SKUs'],['06/06','Branches Online'],['99.2%','Sync Rate']].map(([v,l])=>(
              <div key={l}>
                <p className="text-2xl font-bold gradient-text-cyan font-headline">{v}</p>
                <p className="text-on-surface-variant text-xs mt-0.5">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Right login form */}
      <section className="w-full lg:w-2/5 flex flex-col justify-center items-center px-6 sm:px-12 md:px-16 relative z-10">
        <div className="w-full max-w-sm space-y-8 animate-slide-up">
          <div>
            <h2 className="font-headline text-3xl font-extrabold text-on-surface tracking-tight">Welcome back</h2>
            <p className="text-on-surface-variant mt-1 text-sm">Enter your credentials to access the ERP suite.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>

            {/* Email field */}
            <div>
              <label className="label" htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className={`input-field ${fieldError('email') ? 'border-error/60 focus:border-error' : ''}`}
                placeholder="you@amaira.com"
                value={form.email}
                onChange={e => handleChange('email', e.target.value)}
                onBlur={() => handleBlur('email')}
                aria-invalid={!!fieldError('email')}
                aria-describedby={fieldError('email') ? 'email-error' : undefined}
              />
              {/* ✅ FIX: Inline validation message */}
              {fieldError('email') && (
                <p id="email-error" className="text-error text-xs mt-1 flex items-center gap-1" role="alert">
                  <span className="material-symbols-outlined text-sm">error</span>
                  {errors.email}
                </p>
              )}
            </div>

            {/* Password field */}
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`input-field pr-11 ${fieldError('password') ? 'border-error/60 focus:border-error' : ''}`}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={e => handleChange('password', e.target.value)}
                  onBlur={() => handleBlur('password')}
                  aria-invalid={!!fieldError('password')}
                  aria-describedby={fieldError('password') ? 'password-error' : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined text-sm">
                    {showPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {/* ✅ FIX: Inline validation message */}
              {fieldError('password') && (
                <p id="password-error" className="text-error text-xs mt-1 flex items-center gap-1" role="alert">
                  <span className="material-symbols-outlined text-sm">error</span>
                  {errors.password}
                </p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3.5 text-sm disabled:opacity-70 disabled:cursor-not-allowed"
              aria-busy={loading}
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2">
                  <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  <span>Signing in...</span>
                </div>
              ) : (
                <>
                  Sign In to Amaira
                  <span className="material-symbols-outlined text-sm ml-1">arrow_forward</span>
                </>
              )}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-outline-variant/15" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-surface-dim px-4 text-on-surface-variant text-xs uppercase tracking-widest">
                Secure Login
              </span>
            </div>
          </div>

          <div className="text-center">
            <p className="text-on-surface-variant text-xs">
              Protected by JWT authentication · Session expires on logout
            </p>
          </div>
        </div>

        <footer className="absolute bottom-8 flex gap-4 text-xs text-on-surface-variant">
          <span className="font-bold text-primary/80">Amaira Retail</span>
          <span className="opacity-30">|</span>
          <span>Premium ERP v2.0</span>
        </footer>
      </section>
    </div>
  )
}
