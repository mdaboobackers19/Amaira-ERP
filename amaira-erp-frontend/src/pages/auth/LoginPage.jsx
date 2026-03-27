import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate   = useNavigate()
  const [form,     setForm]     = useState({ email: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [loading,  setLoading]  = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.email || !form.password) { toast.error('Please fill all fields'); return }
    setLoading(true)
    try {
      await login(form.email, form.password)
      toast.success('Welcome back!')
      navigate('/dashboard')
    } catch (err) { toast.error(err.response?.data?.message || 'Login failed') }
    finally { setLoading(false) }
  }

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
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-glow-cyan">
              <span className="material-symbols-outlined text-on-primary text-2xl" style={{fontVariationSettings:"'FILL' 1"}}>hub</span>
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

          <div className="glass-panel p-6 rounded-2xl group glow-hover transition-all">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-surface-container-highest">
                <span className="material-symbols-outlined text-3xl text-primary" style={{fontVariationSettings:"'FILL' 1"}}>insights</span>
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

      {/* Right login */}
      <section className="w-full lg:w-2/5 flex flex-col justify-center items-center px-6 sm:px-12 md:px-16 relative z-10">
        <button className="absolute top-6 right-6 p-2 rounded-xl hover:bg-white/5 transition-colors text-on-surface-variant">
          <span className="material-symbols-outlined">dark_mode</span>
        </button>

        <div className="w-full max-w-sm space-y-8 animate-slide-up">
          <div>
            <h2 className="font-headline text-3xl font-extrabold text-on-surface tracking-tight">Welcome back</h2>
            <p className="text-on-surface-variant mt-1 text-sm">Enter your credentials to access the ERP suite.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="label">Email Address</label>
              <input type="email" className="input-field" placeholder="you@amaira.com"
                value={form.email} onChange={e => setForm(p=>({...p,email:e.target.value}))} autoComplete="email" />
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input type={showPass?'text':'password'} className="input-field pr-11"
                  placeholder="••••••••" value={form.password}
                  onChange={e => setForm(p=>({...p,password:e.target.value}))} autoComplete="current-password" />
                <button type="button" onClick={()=>setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors">
                  <span className="material-symbols-outlined text-sm">{showPass?'visibility_off':'visibility'}</span>
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-sm">
              {loading
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <>Sign In to Amaira <span className="material-symbols-outlined text-sm">arrow_forward</span></>}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-outline-variant/15" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-surface-dim px-4 text-on-surface-variant text-xs uppercase tracking-widest">Or continue with</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[['Google','account_circle'],['Passkey','passkey']].map(([label,icon])=>(
              <button key={label}
                className="flex items-center justify-center gap-2 py-3 rounded-xl border border-outline-variant/15
                           hover:bg-white/5 transition-all text-sm font-medium text-on-surface-variant hover:text-on-surface">
                <span className="material-symbols-outlined text-base">{icon}</span>{label}
              </button>
            ))}
          </div>
        </div>

        <footer className="absolute bottom-8 flex gap-4 text-xs text-on-surface-variant">
          <span className="font-bold text-primary/80">Amaira Retail</span>
          <span className="opacity-30">|</span>
          <span>Premium ERP v2.0</span>
          <span className="opacity-30">|</span>
          <a href="#" className="hover:text-primary transition-colors">Privacy</a>
        </footer>
      </section>
    </div>
  )
}
