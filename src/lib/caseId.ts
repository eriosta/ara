// Case IDs for the ACGME Case Log: a procedure abbreviation plus a running
// number in date order across all of a resident's uploaded studies (LP1, LP2, …).
// Numbering runs over every record, not the filtered view, so an ID never
// changes when the resident searches or filters.

import { RVURecord, modalityFromDesc } from './dataProcessing'

// First match wins, so specific procedures come before generic words.
const PROCEDURES: [RegExp, string][] = [
  [/LUMBAR\s+PUNCTURE/, 'LP'],
  [/MYELOGRAM/, 'MYELO'],
  [/CISTERNOGRAM/, 'CISTERN'],
  [/ARTHROGRAM/, 'ARTHRO'],
  [/PARACENTESIS/, 'PARA'],
  [/THORACENTESIS/, 'THORA'],
  [/\bFNA\b|FINE\s+NEEDLE/, 'FNA'],
  [/BIOPSY|\bBX\b/, 'BX'],
  [/DRAINAGE|\bDRAIN\b/, 'DRAIN'],
  [/ASPIRAT/, 'ASP'],
  [/LOCALIZATION/, 'LOC'],
  [/INJECTION/, 'INJ'],
]

/** The procedure abbreviation for a study, or undefined if it is not a procedure. */
export function procedureAbbreviation(examDescription: string): string | undefined {
  const t = examDescription.toUpperCase()
  // Sedation is billed as its own line on the same case; numbering it would
  // give one LP two IDs.
  if (/SEDATION/.test(t)) return undefined
  const modality = modalityFromDesc(examDescription)
  // Radiotracer "injections" (MUGA, Thyrogen) are not procedures, and an MR or
  // CT arthrogram is the read after a separate fluoro injection.
  if (modality === 'Nuclear Medicine' || modality.includes('PET')) return undefined
  if (/ARTHROGRAM/.test(t) && (modality === 'MRI' || modality === 'CT')) return undefined
  return PROCEDURES.find(([re]) => re.test(t))?.[1]
}

export function recordKey(r: RVURecord): string {
  return r.id ?? `${r.dictationDatetime.toISOString()}|${r.examDescription}`
}

/** Maps recordKey → case ID (e.g. "LP7") for every procedure in `records`. */
export function buildCaseIds(records: RVURecord[]): Map<string, string> {
  const ids = new Map<string, string>()
  const counters = new Map<string, number>()
  const sorted = [...records].sort((a, b) =>
    a.dictationDatetime.getTime() - b.dictationDatetime.getTime() ||
    a.examDescription.localeCompare(b.examDescription)
  )
  for (const r of sorted) {
    const abbr = procedureAbbreviation(r.examDescription)
    if (!abbr) continue
    const n = (counters.get(abbr) ?? 0) + 1
    counters.set(abbr, n)
    ids.set(recordKey(r), `${abbr}${n}`)
  }
  return ids
}
