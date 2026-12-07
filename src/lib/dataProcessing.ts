// Data processing utilities - MAPPING-BASED CLASSIFICATION SYSTEM
// Uses systematic rule-based classification from classificationMaps.ts

import { 
  MODALITY_RULES, 
  BODY_PART_RULES, 
  POST_PROCESSING_RULES,
  applyClassificationRules 
} from './classificationMaps'

export interface RVURecord {
  id?: string
  dictationDatetime: Date
  examDescription: string
  wrvuEstimate: number
  modality: string
  examType: string
  bodyPart: string
}

export interface ProcessedMetrics {
  totalRvu: number
  cases: number
  rvuPerCase: number
  daysWorked: number
  avgCasesDay: number
  avgRvuDay: number
  workEfficiency: number
  rvuPerHour: number
  trendSlope: number
  targetHitRate: number
  bestDayDate: string
  bestDayRvu: number
  /** Average RVUs per day worked over the chosen period (`maDays`), as of the latest day. */
  movingAvg: number
  /** Same as movingAvg, in cases per day worked. */
  movingAvgCases: number
  bestCasesDayDate: string
  bestCasesDayCount: number
  peakHour: number
  peakDow: string
  annualProjection: number
}

/**
 * Moving-average periods, in calendar days. The average is over the days
 * worked inside the period, so days off never pull it down. Short periods show
 * how a rotation is going; 3–6 months show long-term progress.
 */
export const MA_PERIODS = [
  { days: 7, label: '1 wk' },
  { days: 14, label: '2 wk' },
  { days: 30, label: '1 mo' },
  { days: 90, label: '3 mo' },
  { days: 180, label: '6 mo' },
] as const
export type MaDays = (typeof MA_PERIODS)[number]['days']

export function maPeriodLabel(days: MaDays): string {
  return MA_PERIODS.find(p => p.days === days)?.label ?? `${days} d`
}

export interface DailyData {
  date: string
  rvu: number
  /** Average RVUs per day worked over the `maDays` calendar days ending on this day. */
  movingAvg: number
  cases: number
  /** Same as movingAvg, in cases per day worked. */
  movingAvgCases: number
  meetsTarget: boolean
}

export interface HourlyData {
  hour: number
  /** Average RVUs dictated in this hour, per day worked. */
  rvu: number
  /** Average cases dictated in this hour, per day worked. */
  cases: number
  meetsTarget: boolean
}

/** What the dashboard charts measure. There is no case goal, so targets apply to RVUs only. */
export type DashboardMetric = 'rvu' | 'cases'

/** Dashboard shift filter: everything, regular hours only, or call shifts only. */
export type ShiftFilter = 'all' | 'regular' | 'call'

/** One call window in whole hours (0–23, end exclusive). */
export interface ShiftWindow {
  start: number
  end: number
}

/** Call hours by dictation time; editable in Settings. */
export interface CallHours {
  weekend: ShiftWindow // Sat–Sun
  weekday: ShiftWindow // Mon–Fri
}

export const DEFAULT_CALL_HOURS: CallHours = {
  weekend: { start: 7, end: 16 },  // 7am–4pm
  weekday: { start: 16, end: 23 }, // 4pm–11pm
}

const isWeekendDay = (day: number) => day === 0 || day === 6

/**
 * Whether a dictation time falls in a call shift.
 * - start === end: no call on those days.
 * - end before start: the window runs overnight, and its after-midnight hours
 *   belong to the previous day's schedule (Friday 4pm–2am covers Saturday 1am).
 */
export function isCallShift(d: Date, hours: CallHours = DEFAULT_CALL_HOURS): boolean {
  const day = d.getDay()
  const hour = d.getHours()
  const today = isWeekendDay(day) ? hours.weekend : hours.weekday
  const yesterday = isWeekendDay((day + 6) % 7) ? hours.weekend : hours.weekday
  if (today.start < today.end) {
    if (hour >= today.start && hour < today.end) return true
  } else if (today.start > today.end && hour >= today.start) {
    return true
  }
  return yesterday.start > yesterday.end && hour < yesterday.end
}

/** 0 → "12am", 16 → "4pm". */
export function formatHour(h: number): string {
  return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`
}

export function describeWindow(w: ShiftWindow): string {
  if (w.start === w.end) return 'no call'
  // Ending exactly at midnight is not "overnight": no hours spill into the next day.
  return `${formatHour(w.start)}–${formatHour(w.end)}${w.end < w.start && w.end > 0 ? ' (overnight)' : ''}`
}

/** e.g. "weekends 7am–4pm, weekdays 4pm–11pm" */
export function describeCallHours(hours: CallHours): string {
  return `weekends ${describeWindow(hours.weekend)}, weekdays ${describeWindow(hours.weekday)}`
}

export interface CaseMixData {
  label: string
  rvu: number
  cases: number
  modality: string
}

/**
 * Determines the imaging modality from exam description
 * Uses systematic mapping-based classification rules
 */
export function modalityFromDesc(s: string): string {
  return applyClassificationRules(s, MODALITY_RULES)
}

/**
 * Extracts contrast information from exam description
 */
function contrastPhrase(t: string): string {
  if (/WITH\s*(AND|&)?\s*WITHOUT|W\/.*AND.*W\/O|W\s*&\s*W\/O|\bW\s*(AND|&)\s*WO\b/i.test(t)) return 'w/ and w/o Contrast'
  if (/\bWITHOUT\b|\bW\/O\b|\bWO\b/i.test(t)) return 'w/o Contrast'
  // "w/o" is handled above, so any remaining "W/" here means "with contrast".
  // (Trailing \b failed on "W/ CONTRAST" because "/" → space is not a word boundary.)
  if (/\bWITH\b|W\//i.test(t)) return 'w/ Contrast'
  return ''
}

/**
 * Determines CT body region from description
 */
function regionCT(t: string): string {
  const has = (w: string) => t.includes(w)
  if (has('CHEST') && (has('ABDOMEN') || has('PELVIS'))) return 'Chest/Abdomen/Pelvis'
  if (has('ABDOMEN') && has('PELVIS')) return 'Abdomen/Pelvis'
  if (has('CHEST')) return 'Chest'
  if (has('ABDOMEN')) return 'Abdomen'
  if (has('PELVIS')) return 'Pelvis'
  if (has('HEAD') || has('BRAIN')) return 'Head'
  if (has('NECK')) return 'Neck'
  if (has('SPINE') || has('LUMBAR') || has('CERVICAL') || has('THORACIC')) return 'Spine'
  return 'Other'
}

/**
 * Extracts body parts from exam description
 * Uses systematic mapping-based classification rules
 */
export function bodyPartsFromDesc(s: string): string {
  let result = applyClassificationRules(s, BODY_PART_RULES)
  
  // Handle special CT region detection
  const t = s.toUpperCase()
  if (result === 'CT Region' && t.includes('CT')) {
    const region = regionCT(t)
    if (region !== 'Other') {
      if (region === 'Chest/Abdomen/Pelvis') result = 'Chest, Abdomen, Pelvis'
      else if (region === 'Abdomen/Pelvis') result = 'Abdomen, Pelvis'
      else result = region
    } else {
      result = 'Unknown'
    }
  }
  
  // Handle multiple body parts (e.g., "Liver, Spleen")
  let bodyParts = result.split(',').map(bp => bp.trim()).filter(Boolean)
  
  // Apply post-processing rules
  const modality = modalityFromDesc(s)
  for (const rule of POST_PROCESSING_RULES) {
    if (rule.condition(modality, result, s)) {
      const updated = rule.action(modality, result)
      result = updated.bodyPart
      bodyParts = result.split(',').map(bp => bp.trim()).filter(Boolean)
    }
  }
  
  // Merge Head/Neck + Vascular → Head/Neck
  if (bodyParts.includes('Head/Neck') && bodyParts.includes('Vascular')) {
    bodyParts = bodyParts.filter(p => p !== 'Vascular')
  }
  
  // Deduplicate and return
  const unique = [...new Set(bodyParts)]
  return unique.length > 0 ? unique.join(', ') : 'Unknown'
}

/**
 * Creates a standardized exam type label from description
 */
export function examFromDesc(s: string): string {
  const t = s.toUpperCase().replace(/\s+/g, ' ').trim()
  const mod = modalityFromDesc(t)
  
  let bodyPart = bodyPartsFromDesc(t)
  if (bodyPart === 'Unknown') bodyPart = 'Other'
  
  const con = contrastPhrase(t)
  
  // Format based on modality type
  if (['CT', 'CTA', 'MRI', 'MRA', 'MRV', 'PET', 'PET/CT'].includes(mod)) {
    return `${mod} ${bodyPart}${con ? ` ${con}` : ''}`
  }
  
  if (mod === 'Radiography') {
    return `XR ${bodyPart}`
  }
  
  if (mod === 'Nuclear Medicine') {
    return `NM ${bodyPart}`
  }
  
  if (mod === 'US' || mod === 'US - Duplex' || mod === 'US - Obstetrical' || mod === 'US Procedure') {
    return `${mod} ${bodyPart}`
  }
  
  if (mod === 'Fluoroscopy' || mod === 'Fluoroscopy - Dynamic' || mod === 'Fluoroscopy Guidance') {
    return `${mod} ${bodyPart}`
  }
  
  return `${mod} ${bodyPart}`
}

/**
 * Parses date strings in various formats, including "MM/DD/YYYY HH:MM:SS AM/PM"
 * Safari and some mobile browsers are strict and don't support this format natively
 */
function parseDateTime(dateStr: string): Date {
  if (!dateStr) return new Date(NaN)
  
  // Handle "MM/DD/YYYY HH:MM:SS AM/PM" format first (most common from Excel)
  const amPmMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i)
  if (amPmMatch) {
    const [, month, day, year, hourStr, min, sec, ampm] = amPmMatch
    let hour = parseInt(hourStr, 10)
    
    if (ampm) {
      const isPM = ampm.toUpperCase() === 'PM'
      if (isPM && hour !== 12) hour += 12
      if (!isPM && hour === 12) hour = 0
    }
    
    return new Date(
      parseInt(year, 10),
      parseInt(month, 10) - 1,
      parseInt(day, 10),
      hour,
      parseInt(min, 10),
      parseInt(sec, 10)
    )
  }
  
  // Handle "MM/DD/YYYY HH:MM AM/PM" format (without seconds)
  const amPmNoSecMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (amPmNoSecMatch) {
    const [, month, day, year, hourStr, min, ampm] = amPmNoSecMatch
    let hour = parseInt(hourStr, 10)
    
    if (ampm) {
      const isPM = ampm.toUpperCase() === 'PM'
      if (isPM && hour !== 12) hour += 12
      if (!isPM && hour === 12) hour = 0
    }
    
    return new Date(
      parseInt(year, 10),
      parseInt(month, 10) - 1,
      parseInt(day, 10),
      hour,
      parseInt(min, 10),
      0
    )
  }
  
  // Handle ISO-ish format "YYYY-MM-DD HH:MM:SS"
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/)
  if (isoMatch) {
    const [, year, month, day, hour, min, sec] = isoMatch
    return new Date(
      parseInt(year, 10),
      parseInt(month, 10) - 1,
      parseInt(day, 10),
      parseInt(hour, 10),
      parseInt(min, 10),
      parseInt(sec, 10)
    )
  }
  
  // Try native parsing as fallback (works in Chrome, Firefox, Node.js)
  const nativeDate = new Date(dateStr)
  if (!isNaN(nativeDate.getTime())) {
    return nativeDate
  }
  
  return new Date(NaN)
}

/**
 * Processes raw CSV data into structured RVU records
 */
export function processRawData(rawData: { dictation_datetime: string; exam_description: string; wrvu_estimate: number }[]): RVURecord[] {
  return rawData
    .filter(row => row.dictation_datetime && row.exam_description && !isNaN(row.wrvu_estimate))
    .map(row => {
      const examDesc = row.exam_description
      const parsedDate = parseDateTime(row.dictation_datetime)
      
      return {
        dictationDatetime: parsedDate,
        examDescription: examDesc,
        wrvuEstimate: Number(row.wrvu_estimate),
        modality: modalityFromDesc(examDesc),
        examType: examFromDesc(examDesc),
        bodyPart: bodyPartsFromDesc(examDesc),
      }
    })
    .filter(record => !isNaN(record.dictationDatetime.getTime()) && !isNaN(record.wrvuEstimate))
}
