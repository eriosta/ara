// ACGME Case Log helper.
//
// The ACGME Case Log system has no file import for residents: each procedure is
// entered by hand (date + code, with Role/Site/Patient Type usually held by a
// saved template). This module picks out the studies in a resident's uploaded
// dictation data that are individually-logged procedures, so the Case Log page
// can present them as a checklist with copy-ready values.
//
// Nothing here identifies a patient: the PS360 export carries only dictation
// time, exam description and wRVU.

import { format } from 'date-fns'
import { RVURecord, modalityFromDesc } from './dataProcessing'

// Procedure wording in exam descriptions. Broad on purpose: a type the resident
// does not log can be hidden on the page, but a missed type cannot be added.
const PROCEDURE_TEXT =
  /LUMBAR\s+PUNCTURE|MYELOGRAM|CISTERNOGRAM|ARTHROGRAM|BIOPSY|\bBX\b|\bFNA\b|ASPIRAT|DRAINAGE|\bDRAIN\b|PARACENTESIS|THORACENTESIS|LOCALIZATION|INJECTION/i

// Modalities the classifier already assigns to procedures.
const PROCEDURE_MODALITIES = new Set(['US Procedure', 'Mammography Procedure', 'Invasive'])

// Radiotracer "injections" (MUGA, Thyrogen, Pluvicto, …) are not resident procedures.
const isNuclear = (modality: string) => modality === 'Nuclear Medicine' || modality.includes('PET')

// Add-on lines billed alongside a procedure on the same case (e.g. "LUMBAR
// PUNCTURE SEDATION" next to "LUMBAR PUNCTURE"). Hidden by default so the case
// is not logged twice; the resident can turn them back on.
const ADD_ON_TEXT = /SEDATION/i

export function isLoggableProcedure(rec: RVURecord): boolean {
  // Classify live: the stored modality is from upload time and may predate rule fixes.
  const modality = modalityFromDesc(rec.examDescription)
  if (isNuclear(modality)) return false
  return PROCEDURE_TEXT.test(rec.examDescription) || PROCEDURE_MODALITIES.has(modality)
}

export function isHiddenByDefault(examDescription: string): boolean {
  return ADD_ON_TEXT.test(examDescription)
}

/** Stable identity for a study that survives re-uploads (record ids do not). */
export function caseKey(rec: RVURecord): string {
  return `${rec.dictationDatetime.toISOString()}|${rec.examDescription}`
}

/** Date as the ACGME Case Date field takes it, e.g. 7/23/2026. */
export function acgmeDate(d: Date): string {
  return format(d, 'M/d/yyyy')
}
