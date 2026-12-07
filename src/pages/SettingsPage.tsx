import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useDataStore } from '@/stores/dataStore'
import Sidebar from '@/components/Sidebar'
import {
  CallHours, ShiftWindow, DEFAULT_CALL_HOURS, describeWindow, formatHour,
} from '@/lib/dataProcessing'
import { Settings as SettingsIcon, Menu, User, LogOut, PhoneCall, RotateCcw } from 'lucide-react'

const HOURS = Array.from({ length: 24 }, (_, h) => h)

const ROWS: { key: keyof CallHours; label: string; days: string }[] = [
  { key: 'weekday', label: 'Weekdays', days: 'Mon–Fri' },
  { key: 'weekend', label: 'Weekends', days: 'Sat–Sun' },
]

function HourSelect({ value, onChange, label }: { value: number; onChange: (h: number) => void; label: string }) {
  return (
    <select
      value={value}
      onChange={e => onChange(Number(e.target.value))}
      aria-label={label}
      className="px-2 py-1.5 rounded-lg text-xs outline-none"
      style={{ backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}
    >
      {HOURS.map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
    </select>
  )
}

export default function SettingsPage() {
  const { profile, signOut } = useAuthStore()
  const { callHours, setCallHours } = useDataStore()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(224)

  const updateWindow = (key: keyof CallHours, patch: Partial<ShiftWindow>) =>
    setCallHours({ ...callHours, [key]: { ...callHours[key], ...patch } })

  const isDefault =
    JSON.stringify(callHours) === JSON.stringify(DEFAULT_CALL_HOURS)

  return (
    <div className="flex min-h-screen bg-slate-950">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} width={sidebarWidth} onWidthChange={setSidebarWidth} />

      <div className="flex-1 bg-slate-950 flex flex-col max-lg:!ml-0" style={{ marginLeft: `${sidebarWidth}px` }}>
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700">
            <Menu className="w-5 h-5 text-slate-400" />
          </button>
          <h1 className="text-lg font-display font-bold"><span className="text-white">Settings</span></h1>
          <div className="w-10" />
        </header>

        {/* Toolbar */}
        <div className="sticky top-0 z-30" style={{ backgroundColor: 'var(--bg-primary)' }}>
          <div className="flex items-center gap-2 px-4 lg:px-6 py-2" style={{ borderBottom: '1px solid var(--border-color)' }}>
            <SettingsIcon className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Settings</span>
            <div className="flex items-center gap-3 ml-auto shrink-0">
              <div className="flex items-center gap-2 px-1.5">
                <div className="w-6 h-6 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <User className="w-3 h-3 text-emerald-400" />
                </div>
                <span className="text-xs font-medium hidden sm:block" style={{ color: 'var(--text-secondary)' }}>{profile?.full_name || 'Resident'}</span>
              </div>
              <button onClick={() => signOut()} className="p-1.5 rounded-lg hover:bg-white/5" title="Sign out">
                <LogOut className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 max-w-2xl">
          <section className="rounded-xl bg-slate-900/50 border border-slate-800">
            <div className="flex items-start gap-3 px-5 py-4 border-b border-slate-800">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-muted)' }}>
                <PhoneCall className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-semibold text-white">Call schedule</h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Studies dictated in these hours count as call in the dashboard's Shift filter. If the end is
                  before the start, the shift runs overnight and its after-midnight cases count toward the previous
                  day. Set the same start and end for no call.
                </p>
              </div>
              <button
                onClick={() => setCallHours(DEFAULT_CALL_HOURS)}
                disabled={isDefault}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none shrink-0"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-color)' }}
                title="Weekdays 4pm–11pm, weekends 7am–4pm"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            <div className="divide-y divide-slate-800/70">
              {ROWS.map(({ key, label, days }) => {
                const w = callHours[key]
                return (
                  <div key={key} className="flex items-center gap-4 px-5 py-3 flex-wrap">
                    <div className="w-28">
                      <div className="text-sm text-slate-200">{label}</div>
                      <div className="text-[11px] text-slate-500">{days}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <HourSelect value={w.start} onChange={start => updateWindow(key, { start })} label={`${label} call start`} />
                      <span className="text-xs text-slate-500">to</span>
                      <HourSelect value={w.end} onChange={end => updateWindow(key, { end })} label={`${label} call end`} />
                    </div>
                    <span className="text-xs text-slate-400 ml-auto">{describeWindow(w)}</span>
                  </div>
                )
              })}
            </div>

            <p className="px-5 py-3 text-[11px] text-slate-600 border-t border-slate-800">
              Saved automatically in this browser.
            </p>
          </section>
        </main>
      </div>
    </div>
  )
}
