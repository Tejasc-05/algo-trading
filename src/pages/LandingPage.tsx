import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowRight, ArrowUpRight, Activity, Check, GitBranch, ShieldCheck, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/common/Brand'

const examples = {
  Momentum: { indicator: 'RSI · 14 periods', condition: 'RSI crosses below 30', action: 'Buy · 0.01 BTC', protection: 'Stop loss · 2%', detail: 'Look for an oversold entry with a defined exit.' },
  Trend: { indicator: 'Moving average · 50', condition: 'Price crosses above MA', action: 'Buy · 0.01 BTC', protection: 'Stop loss · 3%', detail: 'Follow a price breakout above its moving average.' },
  Sentiment: { indicator: 'News sentiment', condition: 'Sentiment above 0.6', action: 'Buy · 0.01 BTC', protection: 'Stop loss · 2%', detail: 'Explore a news signal with a fixed risk boundary.' },
}
export function SignalSpecimen({ compact = false }: { compact?: boolean }) {
  const [selected, setSelected] = useState<keyof typeof examples>('Momentum')
  const example = examples[selected]
  return <div className={`signal-specimen ${compact ? 'compact' : ''}`}>
    <div className="specimen-bar"><span className="flex items-center gap-2"><Workflow size={14} /> STRATEGY CANVAS</span><span className="specimen-label">ILLUSTRATIVE EXAMPLE</span></div>
    <div className="specimen-tabs" role="tablist" aria-label="Example strategy">{(Object.keys(examples) as (keyof typeof examples)[]).map((name, index, all) => <button key={name} id={`example-${name}-${compact}`} role="tab" aria-selected={selected === name} aria-controls={`example-panel-${compact}`} tabIndex={selected === name ? 0 : -1} onClick={() => setSelected(name)} onKeyDown={event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); const next = all[(index + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]; setSelected(next); document.getElementById(`example-${next}-${compact}`)?.focus() }
    }}>{name}</button>)}</div>
    <div role="tabpanel" id={`example-panel-${compact}`} aria-labelledby={`example-${selected}-${compact}`} className="specimen-canvas" tabIndex={0}>
      <div className="specimen-axis">01 <span>SIGNAL → DECISION → EXECUTION</span></div>
      <div className="specimen-node node-indicator"><div className="specimen-node-meta"><Activity size={16} /><span>INDICATOR</span><span className="node-port" /></div><strong>{example.indicator}</strong><div className="tiny-wave"><svg viewBox="0 0 260 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 28 12 25 23 31 37 18 48 22 58 10 70 20 84 18 95 30 109 20 119 25 132 12 144 22 157 10 169 15 181 32 194 29 204 38 216 25 230 30 243 17 260 21" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></div></div>
      <div className="flow-connector connector-one"><span /></div>
      <div className="specimen-node node-condition"><div className="specimen-node-meta"><GitBranch size={16} /><span>CONDITION</span></div><strong>{example.condition}</strong><div className="condition-footer"><span>When true</span><Check size={13} /></div></div>
      <div className="flow-connector connector-two"><span /></div>
      <div className="specimen-node node-action"><div className="specimen-node-meta"><ArrowUpRight size={16} /><span>ACTION</span><span className="node-port" /></div><strong>{example.action}</strong><small>Market order · example quantity</small></div>
      <div className="specimen-node node-risk"><ShieldCheck size={17} /><span>{example.protection}</span></div>
    </div>
    <div className="specimen-footer"><span><span className="status-dot" />{example.detail}</span><span>NO ORDERS PLACED</span></div>
  </div>
}

export function LandingPage() {
  return <div className="landing-page">
    <nav className="landing-nav"><Link to="/" aria-label="AlgoFlow home"><Brand /></Link><div className="landing-nav-links"><a href="#platform">Platform</a><a href="#workflow">The workflow</a><a href="#start">Get started</a></div><div className="flex gap-2 items-center"><Button asChild variant="ghost"><Link to="/login">Log in</Link></Button><Button asChild className="landing-nav-cta"><Link to="/signup">Open workspace <ArrowUpRight size={14} /></Link></Button></div></nav>
    <main>
      <section className="landing-hero">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}>
          <p className="eyebrow"><span className="status-dot" /> THE VISUAL TRADING WORKSPACE</p>
          <h1>Your edge.<br /><span>In motion.</span></h1>
          <p className="hero-description">Turn market ideas into trading strategies.<br className="hidden sm:block" /> Build visually, test with virtual funds, and see<br className="hidden xl:block" /> every decision in the flow.</p>
          <div className="hero-actions"><Button asChild size="lg"><Link to="/signup">Build your first strategy <ArrowUpRight /></Link></Button><a href="#platform" className="hero-secondary">Explore the platform <ArrowDown size={14} /></a></div>
          <div className="hero-assurance"><ShieldCheck size={15} /><span>Start in paper mode. Keep real capital out of the experiment.</span></div>
        </motion.div>
        <motion.div className="hero-product" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, delay: .08 }}><div className="product-orbit" /><SignalSpecimen /><div className="product-coordinate"><span>IDEA → ALGORITHM</span><span>DESIGNED BY YOU.</span></div></motion.div>
      </section>
      <div className="capability-strip"><span>ONE CONNECTED WORKSPACE</span><p><Workflow size={15} /> Visual logic</p><p><Activity size={15} /> Paper execution</p><p><GitBranch size={15} /> News signals</p><p><ShieldCheck size={15} /> Risk visibility</p></div>
      <section id="platform" className="platform-section">
        <div className="section-heading"><div><p className="eyebrow">01 / THE PLATFORM</p><h2>A clear line from<br />idea to execution.</h2></div><p>Build the logic. Understand the behaviour.<br />Make the next move with context.</p></div>
        <div className="platform-feature feature-builder"><div className="feature-copy"><span className="feature-number">01 — COMPOSE</span><h3>Think in signals.<br />Build in blocks.</h3><p>Connect indicators, conditions, actions and risk controls on a visual canvas. Start with an editable template or make the logic your own.</p><Link to="/strategy-builder" className="text-link">Explore the builder <ArrowUpRight size={16} /></Link></div><div className="feature-visual"><div className="mini-editor-header"><Workflow size={14} /><span>RSI entry · example logic</span><span>EDITABLE</span></div><div className="logic-preview"><div><Activity size={17} /><strong>RSI indicator</strong><span>Period 14 · close price</span></div><ArrowRight size={18} /><div><GitBranch size={17} /><strong>Entry condition</strong><span>Crosses below 30</span></div><ArrowRight size={18} /><div><ArrowUpRight size={17} /><strong>Buy action</strong><span>0.01 BTC · example</span></div></div><div className="mini-editor-footer"><span>Indicators</span><span>Logic</span><span>Actions</span><span>Risk controls</span></div></div></div>
        <div className="platform-feature feature-test"><div className="performance-preview"><div className="flex justify-between items-center"><span className="data-caption">PAPER ENVIRONMENT</span><span className="outline-label">VIRTUAL FUNDS</span></div><div className="practice-title"><ShieldCheck size={36} /><span>Room to<br /><strong>test your thinking.</strong></span></div><div className="practice-rows"><span>Spot & futures simulation <Check size={15} /></span><span>Configurable fees & slippage <Check size={15} /></span><span>Positions, P&L & equity history <Check size={15} /></span></div></div><div className="feature-copy"><span className="feature-number">02 — VALIDATE</span><h3>Conviction starts<br />with a test.</h3><p>Run saved strategies with virtual funds. Inspect fills, fees and open positions before making decisions about real capital.</p><Link to="/paper-trading" className="text-link">See paper trading <ArrowUpRight size={16} /></Link></div></div>
        <div className="intelligence-section"><div><span className="feature-number">03 — UNDERSTAND</span><h3>The signal.<br />And the bigger picture.</h3><p>Explore FinBERT news analysis alongside your portfolio's returns and risk metrics.</p></div><div className="intelligence-links"><Link to="/sentiment"><span className="intel-icon"><Activity size={21} /></span><div><strong>Read the market context</strong><p>Financial headlines, sentiment and source confidence</p></div><ArrowUpRight size={20} /></Link><Link to="/portfolio"><span className="intel-icon"><GitBranch size={21} /></span><div><strong>Know your performance</strong><p>Realized equity and paper risk metrics</p></div><ArrowUpRight size={20} /></Link></div></div>
      </section>
      <section id="workflow" className="workflow-section"><p className="eyebrow">02 / YOUR WORKFLOW</p><div className="section-heading"><h2>Stay in the flow.</h2><p>Every stage has a place.<br />Every decision stays yours.</p></div><div className="workflow-steps">{[{ title: 'Design the logic', desc: 'Connect a signal to a condition, then define the action.' },{ title: 'Save & test', desc: 'Inspect strategy signals and refine your parameters.' },{ title: 'Practice with paper', desc: 'Run a saved version in a virtual trading account.' },{ title: 'Review & refine', desc: 'Learn from performance, fees and risk exposure.' }].map((step, i) => <div key={step.title}><span>0{i+1}</span><h3>{step.title}</h3><p>{step.desc}</p></div>)}</div><p className="workflow-footnote">Production order execution is currently disabled. Exchange connections and the futures demo have their own setup and safeguards.</p></section>
      <section id="start" className="landing-cta"><div><p className="eyebrow">YOUR NEXT IDEA STARTS HERE</p><h2>Give your strategy<br />a structure.</h2></div><div><p>Open your workspace.<br />Build your first flow with virtual funds.</p><Button asChild size="lg"><Link to="/signup">Create your account <ArrowUpRight /></Link></Button></div></section>
    </main>
    <footer className="landing-footer"><Link to="/" aria-label="AlgoFlow home"><Brand /></Link><p>Built for a more deliberate trade.</p><span>© 2026 AlgoFlow</span></footer>
  </div>
}
