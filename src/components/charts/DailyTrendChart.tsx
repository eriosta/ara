import { useDataStore } from '@/stores/dataStore'
import { 
  Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, ReferenceLine, Area, ComposedChart 
} from 'recharts'
import { TrendingUp, Calendar } from 'lucide-react'
import InfoTooltip from '../InfoTooltip'
import { format } from 'date-fns'
import { MA_PERIODS, maPeriodLabel } from '@/lib/dataProcessing'

export default function DailyTrendChart() {
  const { dailyData, goalRvuPerDay, metrics, maDays, setMaDays, dashboardMetric } = useDataStore()

  if (dailyData.length === 0) return null

  // RVU or case view. There is no case goal, so the target line is RVU-only.
  const isCases = dashboardMetric === 'cases'
  const valueKey = isCases ? 'cases' : 'rvu'
  const avgKey = isCases ? 'movingAvgCases' : 'movingAvg'
  const unit = isCases ? 'cases' : 'RVUs'

  const chartData = dailyData.map(d => ({
    ...d,
    dateFormatted: format(new Date(d.date), 'MMM d'),
  }))

  return (
    <section 
      className="p-5 rounded-xl animate-slide-up" 
      style={{ 
        backgroundColor: 'var(--bg-card)', 
        border: '1px solid var(--border-color)',
        animationDelay: '0.1s' 
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 mb-5">
        <div className="flex items-center gap-3">
          <div 
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-muted)' }}
          >
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div>
            <h3 className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              Daily Performance
              <InfoTooltip text={`Track your daily ${unit}${isCases ? '' : ' against your goal'}. The dashed line is your average ${unit} per day worked over the period you pick (days off are skipped). Use 1–2 weeks to see how a rotation is going, 3–6 months to see long-term progress.`} />
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isCases ? 'Cases read per day worked' : `Target: ${goalRvuPerDay} RVUs/day`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs flex-wrap justify-end">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
            <span style={{ color: 'var(--text-muted)' }}>Daily</span>
          </div>
          {/* Moving-average legend doubles as the window picker */}
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-0.5" style={{ backgroundColor: '#f59e0b' }} />
            <span style={{ color: 'var(--text-muted)' }}>Avg over last</span>
            <div
              className="flex items-center rounded-md p-0.5"
              style={{ border: '1px solid var(--border-color)' }}
              role="radiogroup"
              aria-label="Moving average period"
            >
              {MA_PERIODS.map(p => {
                const active = p.days === maDays
                return (
                  <button
                    key={p.days}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMaDays(p.days)}
                    title={`Average ${unit} per day worked over the last ${p.days} days`}
                    className="px-1.5 py-0.5 rounded font-mono whitespace-nowrap transition-colors"
                    style={active
                      ? { backgroundColor: 'rgba(245,158,11,0.15)', color: '#f59e0b' }
                      : { color: 'var(--text-muted)' }}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>
          {!isCases && (
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-0.5" style={{ backgroundColor: '#ef4444', opacity: 0.7 }} />
              <span style={{ color: 'var(--text-muted)' }}>Target</span>
            </div>
          )}
        </div>
      </div>

      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="rvuGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22c55e" stopOpacity={0.2}/>
                <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.5} />
            <XAxis 
              dataKey="dateFormatted" 
              tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-color)' }}
            />
            <YAxis 
              tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-color)' }}
              domain={[0, 'auto']}
              width={35}
            />
            <Tooltip 
              contentStyle={{
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              }}
              labelStyle={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '4px' }}
              itemStyle={{ color: 'var(--text-secondary)', fontSize: '12px' }}
              formatter={(value: number, name: string) => name === valueKey
                ? [isCases ? String(value) : value.toFixed(1), isCases ? 'Cases' : 'Daily RVUs']
                : [value.toFixed(1), `${maPeriodLabel(maDays)} avg`]}
            />
            {!isCases && (
              <ReferenceLine
                y={goalRvuPerDay}
                stroke="#ef4444"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                strokeOpacity={0.7}
              />
            )}
            <Area
              type="monotone"
              dataKey={valueKey}
              fill="url(#rvuGradient)"
              stroke="transparent"
            />
            <Line 
              type="monotone" 
              dataKey={valueKey}
              stroke="#22c55e" 
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#22c55e', stroke: 'var(--bg-card)', strokeWidth: 2 }}
            />
            <Line 
              type="monotone" 
              dataKey={avgKey}
              stroke="#f59e0b" 
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Best Day Highlight */}
      {metrics && (
        <div className="mt-4 flex items-center gap-2 text-xs">
          <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
          <span style={{ color: 'var(--text-muted)' }}>{isCases ? 'Busiest Day:' : 'Best Day:'}</span>
          <span style={{ color: 'var(--text-primary)' }}>
            {format(new Date(isCases ? metrics.bestCasesDayDate : metrics.bestDayDate), 'MMM d, yyyy')}
          </span>
          <span style={{ color: 'var(--accent-primary)' }}>
            {isCases ? `${metrics.bestCasesDayCount} cases` : `${metrics.bestDayRvu.toFixed(1)} RVUs`}
          </span>
        </div>
      )}
    </section>
  )
}
