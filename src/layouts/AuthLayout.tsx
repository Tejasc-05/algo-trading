import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Brand } from '@/components/common/Brand'
import { SignalSpecimen } from '@/pages/LandingPage'
export function AuthLayout() {
  return <div className="auth-layout"><aside className="auth-story"><Link to="/" aria-label="AlgoFlow home"><Brand /></Link><div className="auth-story-content"><p className="eyebrow">A WORKSPACE FOR YOUR NEXT MOVE</p><h2>Good strategies<br />start with clear logic.</h2><p>Give your ideas a structure. Build visually and put them to the test with virtual funds.</p><SignalSpecimen compact /></div><p className="auth-note"><ShieldCheck size={15} /> Your strategy. Your decisions. Your workspace.</p></aside><main className="auth-main"><Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to AlgoFlow</Link><Link to="/" className="auth-mobile-brand" aria-label="AlgoFlow home"><Brand /></Link><div className="auth-form"><p className="eyebrow">ALGOFLOW / ACCOUNT ACCESS</p><Outlet /></div><p className="auth-footer">© 2026 AlgoFlow <span>Build with intention.</span></p></main></div>
}
