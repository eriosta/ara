import { useState, useMemo, useEffect, useCallback } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useDataStore } from '@/stores/dataStore'
import Sidebar from '@/components/Sidebar'
import { RVURecord } from '@/lib/dataProcessing'
import { isLoggableProcedure, isHiddenByDefault, caseKey, acgmeDate } from '@/lib/caseLog'
import { Menu, User, LogOut, ClipboardList, Copy, Check, CheckCircle2, ArrowRight } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'

type View = 'todo' | 'logged' | 'all'

// useState backed by localStorage. The key is read once, on mount.
function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)) }, [key, value])
  return [value, setValue] as const
}

async function copyText(text: string, what: string) {
  let ok = false
  try {
    await navigator.clipboard.writeText(text)
    ok = true
  } catch {
    // Fallback for browsers/contexts without the async clipboard API
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try { ok = document.execCommand('copy') } catch { ok = false }
    document.body.removeChild(ta)
  }
  if (ok) toast.success(`Copied ${what}`, { duration: 1200 })
  else toast.error('Could not copy automatically. Please try again.')
}

export default function CaseLogPage() {
  const { user, profile, signOut } = useAuthStore()
  const { records, fetchRecords, loading } = useDataStore()
  const [initialFetchDone, setInitialFetchDone] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(224)
  const [view, setView] = useState<View>('todo')
  const [throughDate, setThroughDate] = useState('')

  // Saved per user in this browser (ProtectedRoute guarantees `user` on mount).
  const ns = user?.id ?? 'anon'
  const [codes, setCodes] = usePersistentState<Record<string, string>>(`myrvu-caselog-codes:${ns}`, {})
  const [hidden, setHidden] = usePersistentState<Record<string, boolean>>(`myrvu-caselog-hidden:${ns}`, {})
  const [logged, setLogged] = usePersistentState<string[]>(`myrvu-caselog-logged:${ns}`, [])

  useEffect(() => {
    if (user && !initialFetchDone) {
      setInitialFetchDone(true)
      fetchRecords(user.id)
    }
  }, [user, initialFetchDone, fetchRecords])

  // Every procedure in the uploaded data, oldest first (the order to enter them).
  const procedures = useMemo(
    () => records
      .filter(isLoggableProcedure)
      .sort((a, b) => a.dictationDatetime.getTime() - b.dictationDatetime.getTime()),
    [records]
  )

  const loggedSet = useMemo(() => new Set(logged), [logged])
  const isHidden = useCallback((desc: string) => hidden[desc] ?? isHiddenByDefault(desc), [hidden])

  const types = useMemo(() => {
    const map = new Map<string, { total: number; todo: number }>()
    for (const r of procedures) {
      const t = map.get(r.examDescription) ?? { total: 0, todo: 0 }
      t.total++
      if (!loggedSet.has(caseKey(r))) t.todo++
      map.set(r.examDescription, t)
    }
    return Array.from(map, ([desc, c]) => ({ desc, ...c })).sort((a, b) => b.total - a.total)
  }, [procedures, loggedSet])

  const included = useMemo(() => procedures.filter(r => !isHidden(r.examDescription)), [procedures, isHidden])
  const todo = useMemo(() => included.filter(r => !loggedSet.has(caseKey(r))), [included, loggedSet])
  const doneCount = included.length - todo.length
  const visible = view === 'todo' ? todo : view === 'logged' ? included.filter(r => loggedSet.has(caseKey(r))) : included
  const next = todo[0]

  const toggleLogged = (r: RVURecord) => {
    const k = caseKey(r)
    setLogged(prev => (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k]))
  }

  const toggleType = (desc: string) => {
    setHidden(prev => ({ ...prev, [desc]: !(prev[desc] ?? isHiddenByDefault(desc)) }))
  }

  // Bulk-mark cases already in ACGME (e.g. through the "Last Submitted" date).
  const markThrough = () => {
    if (!throughDate) return
    const end = new Date(`${throughDate}T23:59:59.999`)
    const keys = procedures.filter(r => r.dictationDatetime <= end).map(caseKey)
    const added = keys.filter(k => !loggedSet.has(k)).length
    setLogged(prev => Array.from(new Set([...prev, ...keys])))
    toast.success(added ? `Marked ${added} case${added === 1 ? '' : 's'} as logged` : 'Those cases were already marked')
  }

  const copyTodoList = () => {
    if (todo.length === 0) return
    const lines = [
      'Case Date\tCode\tExam',
      ...todo.map(r => `${acgmeDate(r.dictationDatetime)}\t${codes[r.examDescription] ?? ''}\t${r.examDescription}`),
    ]
    copyText(lines.join('\n'), `${todo.length} case${todo.length === 1 ? '' : 's'}`)
  }

  const hasData = records.length > 0

  return (
    <div className="flex min-h-screen bg-slate-950">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        width={sidebarWidth}
        onWidthChange={setSidebarWidth}
      />

      <div className="flex-1 bg-slate-950 flex flex-col max-lg:!ml-0" style={{ marginLeft: `${sidebarWidth}px` }}>
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg transition-colors bg-slate-800 hover:bg-slate-700"
          >
            <Menu className="w-5 h-5 text-slate-400" />
          </button>
          <h1 className="text-lg font-display font-bold">
            <span className="text-white">ACGME</span>
            <span className="text-emerald-400"> Case Log</span>
          </h1>
          <div className="w-10" />
        </header>

        {/* Toolbar */}
        <div className="sticky top-0 z-30" style={{ backgroundColor: 'var(--bg-primary)' }}>
          <div className="flex items-center gap-2 flex-wrap px-4 lg:px-6 py-2" style={{ borderBottom: '1px solid var(--border-color)' }}>
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>ACGME Case Log</span>
            </div>

            {procedures.length > 0 && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ backgroundColor: 'rgba(16,185,129,0.1)', color: 'var(--accent-primary)' }}>
                {todo.length} to log
              </span>
            )}

            <div className="flex items-center gap-2 ml-auto shrink-0">
              <button
                onClick={copyTodoList}
                disabled={todo.length === 0}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-color)' }}
                title="Copy the to-log list as tab-separated rows (pastes into Excel or Notes)"
              >
                <Copy className="w-3.5 h-3.5" /> Copy to-log list
              </button>
              <div className="w-px h-5 hidden sm:block" style={{ backgroundColor: 'var(--border-color)' }} />
              <div className="flex items-center gap-2 px-1.5">
                <div className="w-6 h-6 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <User className="w-3 h-3 text-emerald-400" />
                </div>
                <span className="text-xs font-medium hidden sm:block" style={{ color: 'var(--text-secondary)' }}>
                  {profile?.full_name || 'Resident'}
                </span>
              </div>
              <button onClick={() => signOut()} className="p-1.5 rounded-lg transition-colors hover:bg-white/5" title="Sign out">
                <LogOut className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {loading && records.length === 0 ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <div className="w-10 h-10 border-2 border-slate-700 border-t-emerald-400 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-slate-500">Loading your data...</p>
              </div>
            </div>
          ) : !hasData ? (
            <div className="text-center py-16">
              <ClipboardList className="w-16 h-16 mx-auto mb-4 text-slate-600" />
              <h2 className="text-xl font-semibold text-white mb-2">No Data Available</h2>
              <p className="text-slate-400">Upload your studies to build your case-log checklist.</p>
            </div>
          ) : procedures.length === 0 ? (
            <div className="text-center py-16">
              <ClipboardList className="w-16 h-16 mx-auto mb-4 text-slate-600" />
              <h2 className="text-xl font-semibold text-white mb-2">No procedures found</h2>
              <p className="text-slate-400 max-w-md mx-auto text-sm">
                Procedures are found by words like lumbar puncture, myelogram, arthrogram, biopsy, drainage,
                paracentesis, thoracentesis, aspiration, localization or injection in the exam description.
              </p>
            </div>
          ) : (
            <>
              {/* Explainer */}
              <div className="mb-4 rounded-xl bg-blue-500/5 border border-blue-500/20 px-4 py-3">
                <p className="text-xs text-slate-400 leading-relaxed">
                  ACGME has no file import for residents, so each case is entered by hand. In ACGME, save a
                  <span className="text-slate-300 font-medium"> template</span> with your Case Year, Role, Site and Patient Type and turn on
                  <span className="text-slate-300 font-medium"> Lock</span>. Then for each case: copy the date, pick the code, Submit, and tick it off here.
                  The date is the dictation date. Ticks and codes are saved in this browser.
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                {/* Left: next case + checklist */}
                <div className="min-w-0 space-y-3">
                  {next ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-400/80 mb-2">
                        Next to log · {todo.length} left
                      </p>
                      <div className="flex items-center gap-3 flex-wrap">
                        <button
                          onClick={() => copyText(acgmeDate(next.dictationDatetime), acgmeDate(next.dictationDatetime))}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 hover:border-emerald-500 transition-colors"
                          title="Copy the Case Date"
                        >
                          <span className="text-lg font-mono font-semibold text-white">{acgmeDate(next.dictationDatetime)}</span>
                          <Copy className="w-4 h-4 text-slate-400" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-white font-medium truncate">{next.examDescription}</div>
                          <div className="text-xs text-slate-500">
                            {codes[next.examDescription]
                              ? <>Pick in ACGME: <span className="text-slate-300 font-mono">{codes[next.examDescription]}</span></>
                              : 'Set the ACGME code for this type on the right'}
                          </div>
                        </div>
                        <button
                          onClick={() => toggleLogged(next)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors"
                          style={{ backgroundColor: 'var(--accent-primary)', color: 'white' }}
                        >
                          <Check className="w-4 h-4" /> Logged, next <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      <span className="text-sm text-emerald-300">All caught up. Every included procedure is marked as logged.</span>
                    </div>
                  )}

                  {/* View tabs */}
                  <div className="flex items-center gap-1">
                    {([
                      ['todo', `To log (${todo.length})`],
                      ['logged', `Logged (${doneCount})`],
                      ['all', `All (${included.length})`],
                    ] as [View, string][]).map(([v, label]) => (
                      <button
                        key={v}
                        onClick={() => setView(v)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          view === v ? 'bg-emerald-500/10 text-emerald-400' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Checklist */}
                  <div className="rounded-xl bg-slate-900/50 border border-slate-800 overflow-hidden">
                    {visible.length === 0 ? (
                      <p className="text-xs text-slate-500 px-4 py-6 text-center">Nothing here.</p>
                    ) : (
                      <div className="divide-y divide-slate-800/70">
                        {visible.map(r => {
                          const k = caseKey(r)
                          const isLogged = loggedSet.has(k)
                          const code = codes[r.examDescription]
                          const date = acgmeDate(r.dictationDatetime)
                          return (
                            <div key={k} className={`flex items-center gap-3 px-4 py-2 ${isLogged ? 'opacity-50' : ''}`}>
                              <input
                                type="checkbox"
                                checked={isLogged}
                                onChange={() => toggleLogged(r)}
                                className="w-4 h-4 accent-emerald-500 shrink-0 cursor-pointer"
                                title={isLogged ? 'Mark as not logged' : 'Mark as logged in ACGME'}
                              />
                              <button
                                onClick={() => copyText(date, date)}
                                className="group flex items-center gap-1.5 shrink-0 w-[132px] text-left"
                                title="Copy the Case Date"
                              >
                                <span className="text-[10px] text-slate-500 w-7">{format(r.dictationDatetime, 'EEE')}</span>
                                <span className="text-xs font-mono text-slate-200 group-hover:text-emerald-400">{date}</span>
                                <Copy className="w-3 h-3 text-slate-600 group-hover:text-emerald-400" />
                              </button>
                              <span className="text-xs text-slate-300 truncate flex-1 min-w-0" title={r.examDescription}>
                                {r.examDescription}
                              </span>
                              {code ? (
                                <button
                                  onClick={() => copyText(code, code)}
                                  className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 hover:text-emerald-400 shrink-0"
                                  title="Copy the ACGME code"
                                >
                                  {code}
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-600 shrink-0">no code set</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: procedure types + bulk mark */}
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-900/50 border border-slate-800">
                    <div className="px-4 py-3 border-b border-slate-800">
                      <p className="text-sm text-white font-medium">Procedure types</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Untick types you don't log. Enter the code or favorite you pick in ACGME once per type.
                      </p>
                    </div>
                    <div className="divide-y divide-slate-800/70 max-h-[28rem] overflow-y-auto">
                      {types.map(t => {
                        const on = !isHidden(t.desc)
                        return (
                          <div key={t.desc} className={`px-4 py-2.5 ${on ? '' : 'opacity-50'}`}>
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={() => toggleType(t.desc)}
                                className="w-3.5 h-3.5 mt-0.5 accent-emerald-500 shrink-0"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block text-xs text-slate-200 truncate" title={t.desc}>{t.desc}</span>
                                <span className="block text-[10px] text-slate-500">
                                  {t.todo} to log · {t.total} total
                                  {!on && isHiddenByDefault(t.desc) && hidden[t.desc] === undefined && ' · add-on, hidden by default'}
                                </span>
                              </span>
                            </label>
                            {on && (
                              <input
                                type="text"
                                value={codes[t.desc] ?? ''}
                                onChange={e => setCodes(prev => ({ ...prev, [t.desc]: e.target.value }))}
                                placeholder="ACGME code / favorite"
                                className="mt-1.5 ml-5 w-[calc(100%-1.25rem)] px-2 py-1 rounded-md text-xs font-mono outline-none bg-slate-950 border border-slate-700 text-slate-300 focus:border-emerald-500 placeholder:text-slate-600 placeholder:font-sans"
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/50 border border-slate-800 px-4 py-3">
                    <p className="text-sm text-white font-medium">Already in ACGME?</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 mb-2">
                      Mark every procedure on or before a date as logged, e.g. the "Last Submitted" date under Last 5 Cases.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={throughDate}
                        onChange={e => setThroughDate(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-md text-xs outline-none bg-slate-950 border border-slate-700 text-slate-300 focus:border-emerald-500 [color-scheme:dark]"
                      />
                      <button
                        onClick={markThrough}
                        disabled={!throughDate}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none"
                        style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-color)' }}
                      >
                        Mark logged
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
