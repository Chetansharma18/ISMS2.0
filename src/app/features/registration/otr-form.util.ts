import { ApiFieldError } from '../../core/http/api-error';
import {
  BackendFieldValidationRule,
  localTodayIso,
  normalizeAllowedExtensions,
  validateFormFieldInput
} from '../../shared/utils/field-validation.util';
import {
  OTR_GENERAL_ERRORS,
  OtrCondition,
  OtrDocument,
  OtrDynamicFieldDto,
  OtrDynamicValidationDto,
  OtrErrorMap,
  OtrFieldDef,
  OtrFieldRules,
  OtrFieldType,
  OtrFixedFieldDto,
  OtrFormDef,
  OtrFullFormResponse,
  OtrLookups,
  OtrOption,
  OtrRecords,
  OtrSectionDef,
  OtrStepDef,
  OtrStepFormDto,
  OtrStepRecord,
  OtrStepValues,
  OtrValue
} from './models/otr-api.model';
import { FileDoc, OtrFormData, createInitialOtrFormData } from './models/otr-form.model';
import {
  OTR_DECLARATION,
  OTR_DOCUMENT_ACCEPT,
  OTR_DOCUMENT_MAX_MB,
  OTR_FIELD_LAYOUT,
  OTR_STEP_SAVED_MARKER,
  OtrFieldLayout,
  OtrValueKind
} from './otr-step-layout';

/*
 * Pure helpers for the OTR screen: build what to draw from GET /otr/form, turn the saved records into screen values
 * and back into request bodies, and place the backend's error messages under their fields. Fixed fields are checked
 * by the backend only. FormManager (dynamic) fields are not checked by the backend, so `dynamicFieldErrors` applies
 * their schema rules, and their `visibilityCondition` is evaluated here.
 */

export const OTR_STEP_KEYS = ['organisation', 'authorized-person', 'bank-details'] as const;
export const OTR_REVIEW_STEP_KEY = 'preview';
const DYNAMIC_PREFIX = 'dynamic.';

// ---------------------------------------------------------------- building the render model

const FIELD_TYPES: Record<string, OtrFieldType> = {
  text: 'text', textarea: 'textarea', select: 'select', multiselect: 'multiselect', date: 'date', tel: 'tel',
  phone: 'tel', email: 'email', url: 'url', checkbox: 'checkbox', file: 'file', number: 'number', radio: 'select'
};

function toOptions(list: readonly string[] | OtrOption[] | undefined): OtrOption[] | undefined {
  if (!list) return undefined;
  return list.map(o => (typeof o === 'string' ? { value: o, label: o } : o));
}

function sectorOptions(lookups: OtrLookups): OtrOption[] {
  return lookups.sectors.map(s => ({ value: String(s.id), label: s.name }));
}

/**
 * The State / UT choices: the State Master's active states from GET /otr/lookups. Without that list (older backend)
 * the states named by the districts. The value is the state's name, which the backend stores and the districts use.
 */
export function stateOptions(lookups: OtrLookups): OtrOption[] {
  const fromMaster = (lookups.states ?? []).map(s => s.name.trim()).filter(Boolean);
  const source = fromMaster.length > 0 ? fromMaster : lookups.districts.map(d => d.state?.trim()).filter((s): s is string => !!s);
  const names = Array.from(new Map(source.map(n => [n.toLowerCase(), n])).values());
  return names.sort((a, b) => a.localeCompare(b)).map(s => ({ value: s, label: s }));
}

function districtsByState(lookups: OtrLookups): Record<string, OtrOption[]> {
  const map: Record<string, OtrOption[]> = {};
  for (const d of lookups.districts) {
    (map[d.state] ??= []).push({ value: d.name, label: d.name });
  }
  for (const list of Object.values(map)) list.sort((a, b) => a.label.localeCompare(b.label));
  return map;
}

function fixedField(stepKey: string, dto: OtrFixedFieldDto, lookups: OtrLookups): OtrFieldDef {
  const layout: OtrFieldLayout = OTR_FIELD_LAYOUT[stepKey]?.[dto.fieldKey] ?? {};
  const mapped = FIELD_TYPES[dto.fieldType?.toLowerCase()] ?? 'text';
  // Fixed number fields (PIN code, account number) stay text inputs so leading digits and length are kept as typed.
  const type = layout.type ?? (mapped === 'number' ? 'text' : mapped);
  const rules = toRules(dto);
  const field: OtrFieldDef = {
    key: dto.fieldKey,
    label: dto.label,
    type,
    required: dto.isRequired,
    placeholder: layout.placeholder ?? dto.placeholder ?? undefined,
    colSpan: layout.colSpan ?? (type === 'textarea' ? 2 : 1),
    visibleWhen: layout.visibleWhen ?? parseVisibilityCondition(dto.visibilityCondition),
    requiredWhen: layout.requiredWhen,
    default: layout.default ?? dto.defaultValue ?? undefined,
    dependsOn: layout.dependsOn,
    transform: layout.transform,
    numericOnly: layout.numericOnly ?? (type === 'tel'),
    documentType: layout.documentType,
    minDate: layout.minDate,
    maxDate: layout.maxDate,
    rules
  };
  if (layout.optionsSource === 'sectors') field.options = sectorOptions(lookups);
  else if (layout.optionsSource === 'districts') field.optionsByParent = districtsByState(lookups);
  else if (layout.optionsSource === 'states') field.options = stateOptions(lookups);
  else field.options = toOptions(layout.options) ?? dto.options ?? undefined;
  if (type === 'file') {
    const accept = layout.accept ?? (rules?.allowedExtensions?.length ? rules.allowedExtensions.join(',') : OTR_DOCUMENT_ACCEPT);
    const maxMb = layout.maxSizeMb ?? rules?.maxSizeMb ?? OTR_DOCUMENT_MAX_MB;
    const allowedLabel = accept
      .split(',')
      .map(s => s.trim().replace(/^\./, '').toUpperCase())
      .filter(Boolean)
      .join(', ');
    field.accept = accept;
    field.maxSizeMb = maxMb;
    field.placeholder = layout.placeholder ?? `Upload ${dto.label.replace(/^Upload\s+/i, '')}`;
    field.hint = `Allowed: ${allowedLabel} • Max ${maxMb} MB`;
  }
  return field;
}

function num(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function toRules(dto: { validation?: OtrDynamicValidationDto | null }): OtrFieldRules | undefined {
  const v = dto.validation;
  if (!v) return undefined;
  const exts = normalizeAllowedExtensions(v.allowedExtensions);
  const rules: OtrFieldRules = {
    minLength: num(v.minLength),
    maxLength: num(v.maxLength),
    min: num(v.minValue),
    max: num(v.maxValue),
    pattern: v.regexPattern?.trim() || undefined,
    message: v.customErrorMessage?.trim() || undefined,
    allowedExtensions: exts.length > 0 ? exts : undefined,
    maxSizeMb: num(v.maxFileSizeMb)
  };
  return Object.values(rules).some(x => x !== undefined) ? rules : undefined;
}

/** A short line under the field when the admin gave no tooltip: the allowed range or length. */
function rulesHint(type: OtrFieldType, rules: OtrFieldRules | undefined): string | undefined {
  if (!rules) return undefined;
  if (type === 'number') {
    if (rules.min !== undefined && rules.max !== undefined) return `Between ${rules.min} and ${rules.max}`;
    if (rules.min !== undefined) return `At least ${rules.min}`;
    if (rules.max !== undefined) return `At most ${rules.max}`;
    return undefined;
  }
  if (rules.minLength !== undefined && rules.maxLength !== undefined) return `${rules.minLength} to ${rules.maxLength} characters`;
  if (rules.minLength !== undefined) return `At least ${rules.minLength} characters`;
  if (rules.maxLength !== undefined) return `Up to ${rules.maxLength} characters`;
  return undefined;
}

/**
 * `fieldKey == 'value'`, `fieldKey != "value"`, `fieldKey === true` -> a condition on the raw schema key (resolved to a
 * screen key in `toStep`). Anything else is not understood, and the field is then always shown.
 */
export function parseVisibilityCondition(expression: string | null | undefined): OtrCondition | undefined {
  const match = /^\s*([A-Za-z0-9_.-]+)\s*(===?|!==?)\s*(?:'([^']*)'|"([^"]*)"|([^\s'"]+))\s*$/.exec(expression ?? '');
  if (!match) return undefined;
  const value = match[3] ?? match[4] ?? match[5] ?? '';
  return { field: match[1], equalTo: value, notEqual: match[2].startsWith('!') };
}

function dynamicField(dto: OtrDynamicFieldDto): OtrFieldDef {
  const mapped = FIELD_TYPES[dto.fieldType?.toLowerCase()] ?? 'text';
  // FormManager file fields have no OTR upload endpoint: the applicant types a reference instead.
  const type: OtrFieldType = mapped === 'file' ? 'text' : mapped;
  const rules = toRules(dto);
  return {
    key: `${DYNAMIC_PREFIX}${dto.fieldKey}`,
    label: dto.label,
    type,
    required: dto.isRequired,
    placeholder: dto.placeholder ?? undefined,
    hint: dto.tooltip?.trim() || rulesHint(type, rules),
    default: dto.defaultValue ?? undefined,
    colSpan: (dto.colSpan ?? 12) > 6 ? 2 : 1,
    options: dto.options?.map(o => ({ value: o.value, label: o.label || o.value })),
    dynamic: true,
    rules
  };
}

function conditionsOf(field: OtrFieldDef): OtrCondition[] {
  const v = field.visibleWhen;
  return !v ? [] : Array.isArray(v) ? v : [v];
}

/**
 * Points each dynamic field's condition at the screen key it names (a FormManager field of the step, else a fixed
 * field such as `isGstRegistered`), and adds the conditions of that field: a field whose controlling field is hidden
 * stays hidden too.
 */
function resolveVisibility(fields: OtrFieldDef[], schema: OtrDynamicFieldDto[]): void {
  const byKey = new Map(fields.map(f => [f.key, f]));
  const fixedKeys = fields.filter(f => !f.dynamic).map(f => f.key);
  const dynamicKeys = schema.map(d => d.fieldKey);
  const screenKey = (name: string) => {
    const lower = name.toLowerCase();
    const dyn = dynamicKeys.find(k => k.toLowerCase() === lower);
    if (dyn) return `${DYNAMIC_PREFIX}${dyn}`;
    return fixedKeys.find(k => k.toLowerCase() === lower) ?? `${DYNAMIC_PREFIX}${name}`;
  };
  for (const dto of schema) {
    const parsed = parseVisibilityCondition(dto.visibilityCondition);
    const field = byKey.get(`${DYNAMIC_PREFIX}${dto.fieldKey}`);
    if (parsed && field) field.visibleWhen = { ...parsed, field: screenKey(parsed.field) };
  }
  const resolved = new Map<string, OtrCondition[]>();
  const chain = (field: OtrFieldDef, seen: Set<string>): OtrCondition[] => {
    const done = resolved.get(field.key);
    if (done) return done;
    const all: OtrCondition[] = [];
    for (const c of conditionsOf(field)) {
      all.push(c);
      const parent = byKey.get(c.field);
      if (parent && !seen.has(parent.key)) all.push(...chain(parent, new Set([...seen, parent.key])));
    }
    resolved.set(field.key, all);
    return all;
  };
  for (const field of fields.filter(f => f.dynamic)) {
    const all = chain(field, new Set([field.key]));
    if (all.length > 0) field.visibleWhen = all.length === 1 ? all[0] : all;
  }
}

/** Consecutive fields with the same section name form one section. */
function toSections(stepKey: string, fields: { field: OtrFieldDef; section: string }[]): OtrSectionDef[] {
  const sections: OtrSectionDef[] = [];
  for (const { field, section } of fields) {
    const last = sections[sections.length - 1];
    if (last && last.title === section) last.fields.push(field);
    else sections.push({ key: `${stepKey}-${sections.length}`, title: section, fields: [field] });
  }
  return sections;
}

/**
 * The form with one step replaced by a fresh GET /otr/form/steps/{stepKey} definition (e.g. a FormManager schema
 * published after the full form was loaded). Returns the same form when the step is unknown.
 */
export function replaceStep(form: OtrFormDef, dto: OtrStepFormDto, lookups: OtrLookups): OtrFormDef {
  const current = form.steps.find(s => s.key === dto.stepKey && s.kind === 'form');
  if (!current || !Array.isArray(dto.fixedFields)) return form;
  const next = toStep(dto, current.number, lookups);
  return { ...form, steps: form.steps.map(s => (s === current ? next : s)) };
}

/** True when the step's dynamic schema or its fields differ (then the screen values need new keys). */
export function stepChanged(a: OtrStepDef, b: OtrStepDef): boolean {
  const keys = (s: OtrStepDef) => stepFields(s).map(f => f.key).join('|');
  return a.dynamicFormId !== b.dynamicFormId || a.dynamicFormVersion !== b.dynamicFormVersion || keys(a) !== keys(b);
}

/** Values for a rebuilt step: what was typed stays, fields new to the step start from the saved record. */
export function mergeStepValues(step: OtrStepDef, typed: OtrStepValues, record: OtrStepRecord | null | undefined): OtrStepValues {
  const fresh = initialStepValues(step, record);
  const merged: OtrStepValues = {};
  for (const key of Object.keys(fresh)) merged[key] = key in typed ? typed[key] : fresh[key];
  return merged;
}

function normalizeCompareValue(value: unknown, uppercase = false): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return uppercase ? trimmed.toUpperCase() : trimmed;
  }
  if (Array.isArray(value)) {
    const items = value.map(item => normalizeCompareValue(item));
    return items.every(item => typeof item === 'number')
      ? [...(items as number[])].sort((a, b) => a - b)
      : items;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      normalized[key] = normalizeCompareValue(record[key]);
    }
    return normalized;
  }
  return value;
}

function normalizeComparablePayload(step: OtrStepDef, payload: Record<string, unknown>): Record<string, unknown> {
  const upperKeys = new Set(stepFields(step).filter(f => f.transform === 'upper').map(f => f.key));
  const normalized: Record<string, unknown> = {};
  for (const key of Object.keys(payload).sort()) {
    normalized[key] = normalizeCompareValue(payload[key], upperKeys.has(key));
  }
  return normalized;
}

/** True when the request body of the step differs from the body of what the backend holds. */
export function stepPayloadChanged(
  step: OtrStepDef,
  values: OtrStepValues,
  record: OtrStepRecord | null | undefined,
  lookups: OtrLookups
): boolean {
  const saved = normalizeComparablePayload(step, toStepPayload(step, initialStepValues(step, record), lookups));
  const current = normalizeComparablePayload(step, toStepPayload(step, values, lookups));
  return JSON.stringify(saved) !== JSON.stringify(current);
}

function toStep(dto: OtrStepFormDto, number: number, lookups: OtrLookups): OtrStepDef {
  const fixed = dto.fixedFields.map(f => ({ field: fixedField(dto.stepKey, f, lookups), section: f.sectionName || dto.stepTitle }));
  const schema = dto.hasDynamicForm ? dto.dynamicSchema?.fields ?? [] : [];
  const extra = [...schema]
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map(f => ({ field: dynamicField(f), section: f.sectionName || dto.dynamicSchema?.title || 'Additional Details' }));
  resolveVisibility([...fixed, ...extra].map(x => x.field), schema);
  return {
    number,
    key: dto.stepKey,
    title: dto.stepTitle,
    subtitle: dto.stepSubtitle,
    kind: 'form',
    sections: toSections(dto.stepKey, [...fixed, ...extra]),
    dynamicFormId: dto.hasDynamicForm ? dto.dynamicFormId : null,
    dynamicFormVersion: dto.hasDynamicForm ? dto.dynamicFormVersion : null
  };
}

/** The steps to draw: the backend's form steps, then "Preview & Submit". */
export function buildFormDef(response: OtrFullFormResponse, lookups: OtrLookups): OtrFormDef {
  const steps = response.steps.map((s, i) => toStep(s, i + 1, lookups));
  steps.push({
    number: steps.length + 1,
    key: OTR_REVIEW_STEP_KEY,
    title: 'Preview & Submit',
    subtitle: `Step ${steps.length + 1} of the application`,
    kind: 'review',
    sections: [],
    declaration: OTR_DECLARATION
  });
  return { version: response.version, title: response.title, description: response.description, steps };
}

// ---------------------------------------------------------------- conditions and options

export function stepFields(step: OtrStepDef): OtrFieldDef[] {
  return step.sections.flatMap(s => s.fields);
}

export function formSteps(form: OtrFormDef): OtrStepDef[] {
  return form.steps.filter(s => s.kind === 'form');
}

function conditionText(value: OtrValue | undefined): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return value.join(',');
  return value ?? '';
}

const FLAG_WORDS: Record<string, string> = { yes: 'true', no: 'false' };

function conditionMatches(expected: string, actual: OtrValue | undefined): boolean {
  const want = expected.trim().toLowerCase();
  if (Array.isArray(actual)) return actual.some(v => v.toLowerCase() === want);
  const isFlag = want === 'true' || want === 'false';
  if ((actual === null || actual === undefined || actual === '') && isFlag) return want === 'false';
  const text = conditionText(actual).trim().toLowerCase();
  return text === want || (isFlag && FLAG_WORDS[text] === want);
}

export function conditionHolds(condition: OtrCondition, values: OtrStepValues): boolean {
  const match = conditionMatches(condition.equalTo, values[condition.field]);
  return condition.notEqual ? !match : match;
}

export function isFieldVisible(field: OtrFieldDef, values: OtrStepValues): boolean {
  return conditionsOf(field).every(c => conditionHolds(c, values));
}

/**
 * Validates all mandatory document uploads for a step based on visibility conditions.
 * Returns a map of fieldKey -> error message for missing required documents.
 */
export function stepDocumentErrors(
  step: OtrStepDef,
  values: OtrStepValues,
  docs: Record<string, OtrDocument>
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of stepFields(step)) {
    if (field.type !== 'file') continue;
    if (!isFieldVisible(field, values)) continue;
    if (!isFieldRequired(field, values)) continue;

    const uploaded = docs[field.key];
    if (!uploaded || !uploaded.fileName) {
      errors[field.key] = `Please upload ${field.label}.`;
    }
  }
  return errors;
}

/**
 * Messages for the step's visible FormManager fields: required, number, e-mail, length, range and pattern from the
 * schema. The backend saves the answers without checking them, so the screen checks them before "Save & Next".
 */
export function dynamicFieldErrors(step: OtrStepDef, values: OtrStepValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of stepFields(step)) {
    if (!field.dynamic) continue;
    const message = fieldError(field, values);
    if (message) errors[field.key] = message;
  }
  return errors;
}

/** Resolves `'today'` (or an explicit `YYYY-MM-DD` date bound) for HTML date inputs and validators. */
export function resolveOtrDateBound(bound: string | undefined): string | undefined {
  if (!bound) return undefined;
  return bound === 'today' ? localTodayIso() : bound;
}

/**
 * The message for one visible field (required, number, e-mail, length, range, pattern and customErrorMessage from the
 * schema), or undefined when the value is fine. The screen also runs it on each change for both static & dynamic fields.
 */
export function fieldError(field: OtrFieldDef, values: OtrStepValues): string | undefined {
  if (!isFieldVisible(field, values)) return undefined;
  const value = values[field.key];
  const fieldLabel = field.key === 'identityDocumentNumber' && values['identityDocumentType']
    ? `${String(values['identityDocumentType']).trim()} Number`
    : field.label;
  const rules = field.rules;
  const validation: BackendFieldValidationRule | undefined = rules
    ? {
        minLength: rules.minLength ?? null,
        maxLength: rules.maxLength ?? null,
        minValue: rules.min ?? null,
        maxValue: rules.max ?? null,
        regexPattern: rules.pattern ?? null,
        customErrorMessage: rules.message ?? null,
        allowedExtensions: rules.allowedExtensions ?? null,
        maxFileSizeMb: rules.maxSizeMb ?? null
      }
    : undefined;
  return validateFormFieldInput(
    { key: field.key, label: fieldLabel, type: field.type, validation },
    value,
    {
      required: isFieldRequired(field, values),
      transform: field.transform === 'upper' ? 'upper' : undefined,
      minDate: resolveOtrDateBound(field.minDate),
      maxDate: resolveOtrDateBound(field.maxDate)
    }
  );
}

/** The "*" marker: the backend's isRequired flag or dynamic requiredWhen condition. */
export function isFieldRequired(field: OtrFieldDef, values: OtrStepValues): boolean {
  if (field.requiredWhen) {
    return conditionHolds(field.requiredWhen, values);
  }
  return !!field.required;
}

export function isFieldCopied(field: OtrFieldDef, values: OtrStepValues): boolean {
  return !!field.copyFrom && !!field.copyWhen && conditionHolds(field.copyWhen, values);
}

export function fieldOptions(field: OtrFieldDef, values: OtrStepValues): OtrOption[] {
  if (field.optionsByParent && field.dependsOn) {
    const parent = conditionText(values[field.dependsOn]);
    if (!parent) return [];
    const key = Object.keys(field.optionsByParent).find(k => k.toLowerCase() === parent.toLowerCase());
    return key ? field.optionsByParent[key] : [];
  }
  return field.options ?? [];
}

/**
 * The option whose value equals `value` ignoring case. Master names are unique ignoring case, and a case-only
 * correction in the master ("jaipur" -> "Jaipur") must not lose an answer saved with the old case.
 */
function sameOption(options: OtrOption[], value: string): OtrOption | undefined {
  const lower = value.toLowerCase();
  return options.find(o => o.value === value) ?? options.find(o => o.value.toLowerCase() === lower);
}

/** Sets one value; a district that does not belong to a newly chosen state is cleared. */
export function setStepValue(step: OtrStepDef, values: OtrStepValues, key: string, value: OtrValue): OtrStepValues {
  const next: OtrStepValues = { ...values, [key]: value };
  for (const field of stepFields(step)) {
    if (field.dependsOn !== key) continue;
    const current = next[field.key];
    const options = fieldOptions(field, next);
    if (typeof current === 'string' && current && options.length > 0) {
      next[field.key] = sameOption(options, current)?.value ?? (options.length === 1 ? options[0].value : '');
    } else if ((!current || current === '') && options.length === 1) {
      next[field.key] = options[0].value;
    }
  }
  return next;
}

// ---------------------------------------------------------------- records <-> screen values <-> request bodies

function valueKind(stepKey: string, field: OtrFieldDef): OtrValueKind {
  const kind = OTR_FIELD_LAYOUT[stepKey]?.[field.key]?.value;
  if (kind) return kind;
  if (field.type === 'checkbox') return 'flag';
  if (field.type === 'multiselect') return 'ids';
  if (field.type === 'date') return 'date';
  return 'text';
}

function emptyValue(field: OtrFieldDef): OtrValue {
  if (field.type === 'checkbox') return field.default?.toLowerCase() === 'true';
  if (field.type === 'multiselect') return [];
  return field.default ?? '';
}

function fromRecordValue(kind: OtrValueKind, field: OtrFieldDef, raw: unknown): OtrValue {
  if (raw === undefined || raw === null || raw === '') return emptyValue(field);
  switch (kind) {
    case 'yesNo': return raw === true || String(raw).toLowerCase() === 'true' ? 'Yes' : 'No';
    case 'flag': return raw === true || String(raw).toLowerCase() === 'true';
    case 'ids': return Array.isArray(raw) ? raw.map(String) : String(raw).split(',').map(s => s.trim()).filter(Boolean);
    case 'date': {
      const text = String(raw).slice(0, 10);
      return text === '0001-01-01' ? '' : text;
    }
    default: return String(raw);
  }
}

function dynamicKey(field: OtrFieldDef): string {
  return field.key.slice(DYNAMIC_PREFIX.length);
}

/** The editable values of a step: what the backend has saved, else each field's default. */
export function initialStepValues(step: OtrStepDef, record: OtrStepRecord | null | undefined): OtrStepValues {
  const values: OtrStepValues = {};
  const answers = (record?.dynamicFormAnswers ?? {}) as Record<string, unknown>;
  const saved = !!record && hasSavedStep(step.key, record);
  for (const field of stepFields(step)) {
    if (field.type === 'file') continue;
    if (field.dynamic) {
      const raw = answers[dynamicKey(field)];
      const kind: OtrValueKind = field.type === 'multiselect' ? 'ids' : field.type === 'checkbox' ? 'flag' : field.type === 'date' ? 'date' : 'text';
      values[field.key] = fromRecordValue(kind, field, raw);
      continue;
    }
    // A record created only by an upload holds the backend's empty defaults: show the screen defaults instead.
    values[field.key] = saved ? fromRecordValue(valueKind(step.key, field), field, record?.[field.key]) : emptyValue(field);
  }
  // A saved district written in another case than the master's name ("jaipur") shows as the master option ("Jaipur"),
  // and any select/multiselect with only one enabled option auto-selects when empty.
  for (const field of stepFields(step)) {
    const current = values[field.key];
    if (field.optionsByParent && typeof current === 'string' && current) {
      const match = sameOption(fieldOptions(field, values), current);
      if (match) values[field.key] = match.value;
    }
    if (field.type === 'select' || field.type === 'multiselect') {
      const enabled = fieldOptions(field, values);
      if (enabled.length === 1) {
        if (field.type === 'select' && (!values[field.key] || values[field.key] === '')) {
          values[field.key] = enabled[0].value;
        } else if (field.type === 'multiselect' && Array.isArray(values[field.key]) && (values[field.key] as string[]).length === 0) {
          values[field.key] = [enabled[0].value];
        }
      }
    }
  }
  return values;
}

function toRequestValue(kind: OtrValueKind, value: OtrValue | undefined): unknown {
  switch (kind) {
    case 'yesNo': return value === 'Yes' || value === true;
    case 'flag': return value === true;
    case 'ids': return (Array.isArray(value) ? value : []).map(Number).filter(n => Number.isFinite(n));
    case 'date': {
      if (typeof value !== 'string' || value.trim() === '') return null;
      const str = value.trim();
      const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
      if (slashMatch) {
        const [, d, m, y] = slashMatch;
        return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      }
      return str;
    }
    case 'optionalText': return typeof value === 'string' && value !== '' ? value : null;
    default: return Array.isArray(value) ? value.join(',') : typeof value === 'boolean' ? String(value) : value ?? '';
  }
}

/** A FormManager answer as JSON: numbers as numbers, flags as booleans, lists as arrays, empty as null. */
function toAnswer(field: OtrFieldDef, value: OtrValue | undefined): unknown {
  if (field.type === 'checkbox') return value === true;
  if (Array.isArray(value)) return value.length > 0 ? value : null;
  if (value === null || value === undefined || typeof value === 'boolean') return value ?? null;
  const text = value.trim();
  if (text === '') return null;
  if (field.type === 'number') {
    const n = Number(text);
    return Number.isFinite(n) ? n : text;
  }
  return text;
}

/**
 * The body of PUT /otr/me/<step>: every fixed field of the step (hidden ones empty), the DistrictMasters id of the
 * chosen districts and the step's extra FormManager answers. Values are sent as typed: the backend trims,
 * upper-cases and checks them.
 */
export function toStepPayload(step: OtrStepDef, values: OtrStepValues, lookups: OtrLookups): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  const answers: Record<string, unknown> = {};
  for (const field of stepFields(step)) {
    if (field.type === 'file') continue;
    const visible = isFieldVisible(field, values);
    if (field.dynamic) {
      // Every key is sent (hidden or empty ones as null): the backend replaces the stored answers only when the
      // object has keys, so this also clears an answer whose field is now hidden.
      answers[dynamicKey(field)] = visible ? toAnswer(field, values[field.key]) : null;
      continue;
    }
    const kind = valueKind(step.key, field);
    body[field.key] = toRequestValue(kind, visible ? values[field.key] : emptyValue(field));
    if (kind === 'district') {
      const state = field.dependsOn ? conditionText(values[field.dependsOn]) : '';
      const name = visible ? conditionText(values[field.key]) : '';
      body[field.key] = name;
      body[`${field.key}Id`] = lookups.districts.find(
        d => d.name.toLowerCase() === name.toLowerCase() && d.state.toLowerCase() === state.toLowerCase()
      )?.id ?? null;
    }
  }
  body['dynamicFormId'] = step.dynamicFormId ?? null;
  body['dynamicFormVersion'] = step.dynamicFormVersion ?? null;
  body['dynamicFormAnswers'] = Object.keys(answers).length > 0 ? answers : null;
  return body;
}

/** Whether the step itself was saved (not just a document uploaded into it). */
export function hasSavedStep(stepKey: string, record: OtrStepRecord | null | undefined): boolean {
  const marker = OTR_STEP_SAVED_MARKER[stepKey];
  if (!record) return false;
  if (!marker) return record.id !== null && record.id !== undefined;
  const value = record[marker];
  return typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined;
}

/** Steps the backend holds a saved record for. */
export function savedStepNumbers(form: OtrFormDef, records: OtrRecords): number[] {
  return formSteps(form).filter(s => hasSavedStep(s.key, records[s.key])).map(s => s.number);
}

/** The first step without a saved record, or the review step when every step is saved. */
export function currentStepNumber(form: OtrFormDef, records: OtrRecords): number {
  const open = formSteps(form).find(s => !hasSavedStep(s.key, records[s.key]));
  return open?.number ?? form.steps[form.steps.length - 1].number;
}

export function isSubmitted(records: OtrRecords): boolean {
  return Object.values(records).some(r => String(r?.status ?? '').toLowerCase() === 'submitted');
}

/** The reference number, when the backend sends one with the organisation record. */
export function referenceNumber(records: OtrRecords): string | null {
  const value = records['organisation']?.['referenceNo'];
  return typeof value === 'string' && value ? value : null;
}

// ---------------------------------------------------------------- documents

export function documentBase(fieldKey: string): string {
  return fieldKey.endsWith('Doc') ? fieldKey.slice(0, -3) : fieldKey;
}

/** The uploaded documents of every step, from `<base>FileName` / `<base>Url` on the records. */
export function documentsFrom(form: OtrFormDef, records: OtrRecords): Record<string, OtrDocument> {
  const docs: Record<string, OtrDocument> = {};
  for (const step of formSteps(form)) {
    const record = records[step.key];
    if (!record) continue;
    for (const field of stepFields(step).filter(f => f.type === 'file')) {
      const base = documentBase(field.key);
      const fileName = record[`${base}FileName`];
      if (typeof fileName === 'string' && fileName) {
        const url = record[`${base}Url`];
        docs[field.key] = { fieldKey: field.key, fileName, url: typeof url === 'string' ? url : null };
      }
    }
  }
  return docs;
}

/** The step whose record holds a document field. */
export function stepOfField(form: OtrFormDef, fieldKey: string): OtrStepDef | undefined {
  return formSteps(form).find(s => stepFields(s).some(f => f.key === fieldKey));
}

// ---------------------------------------------------------------- backend errors

/**
 * Normalises a backend error field name to a field key: `OrganisationName` (FluentValidation), `$.dateOfRegistration`
 * (JSON binding), `request.ifscCode`, `registeredDistrictId` -> the matching field of the step, case-insensitively.
 */
function matchField(raw: string, keys: string[]): string | undefined {
  let name = raw.trim();
  if (name.startsWith('$.')) name = name.slice(2);
  if (name.toLowerCase().startsWith('request.')) name = name.slice(8);
  // `dynamicFormAnswers.cinNumber` / `dynamicFormAnswers['cinNumber']` -> the FormManager field `dynamic.cinNumber`.
  const answer = /^dynamicFormAnswers(?:\.|\[['"]?)([^'"\]]+)/i.exec(name);
  if (answer) {
    const lower = `${DYNAMIC_PREFIX}${answer[1]}`.toLowerCase();
    return keys.find(k => k.toLowerCase() === lower);
  }
  name = name.split(/[.[]/)[0];
  const lower = name.toLowerCase();
  return keys.find(k => k.toLowerCase() === lower)
    ?? (lower.endsWith('id') ? keys.find(k => k.toLowerCase() === lower.slice(0, -2)) : undefined);
}

/**
 * Groups backend validation errors by step and field. A name like `"<stepKey>.<field>"` goes to that step; otherwise
 * to `stepKey` when it names one of its fields; everything else to `OTR_GENERAL_ERRORS`.
 */
export function mapFieldErrors(errors: ApiFieldError[], form: OtrFormDef, stepKey?: string): OtrErrorMap {
  const map: OtrErrorMap = {};
  const add = (step: string, field: string, message: string) => {
    const bucket = (map[step] ??= {});
    if (!bucket[field]) bucket[field] = message;
  };
  for (const error of errors) {
    const dot = error.field.indexOf('.');
    const prefix = dot > 0 ? error.field.slice(0, dot) : '';
    const prefixed = prefix ? form.steps.find(s => s.key === prefix) : undefined;
    const step = prefixed ?? (stepKey ? form.steps.find(s => s.key === stepKey) : undefined);
    const name = prefixed ? error.field.slice(dot + 1) : error.field;
    const key = step ? matchField(name, stepFields(step).map(f => f.key)) : undefined;
    if (step && key) add(step.key, key, error.message);
    else add(OTR_GENERAL_ERRORS, matchField(name, ['declarationAccepted']) ?? error.field, error.message);
  }
  return map;
}

export function firstStepWithErrors(form: OtrFormDef, errors: OtrErrorMap): OtrStepDef | undefined {
  return formSteps(form).find(s => Object.keys(errors[s.key] ?? {}).length > 0);
}

// ---------------------------------------------------------------- display

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

export function toFileDoc(doc: OtrDocument | undefined): FileDoc | null {
  if (!doc) return null;
  return {
    fileName: doc.fileName,
    fileSize: doc.sizeBytes ? formatFileSize(doc.sizeBytes) : 'Uploaded',
    uploadDate: formatDate(doc.uploadedAt),
    status: 'uploaded'
  };
}

export function displayValue(field: OtrFieldDef, value: OtrValue | undefined, values: OtrStepValues): string {
  if (field.type === 'checkbox') return value === true ? 'Yes' : 'No';
  const options = fieldOptions(field, values);
  const label = (v: string) => options.find(o => o.value.toLowerCase() === v.toLowerCase())?.label ?? v;
  if (Array.isArray(value)) return value.map(label).join(', ');
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'date') return formatDate(value as string);
  return label(String(value));
}

// ---------------------------------------------------------------- legacy shape for other screens

/**
 * The saved registration in the older `OtrFormData` shape, for the screens that still read it (profile page,
 * profile preview, scheme form, PDF). Built only from what the backend returned.
 */
export function toOtrFormData(records: OtrRecords, form: OtrFormDef | null, lookups: OtrLookups | null): OtrFormData {
  const base = createInitialOtrFormData();
  const org = records['organisation'] ?? null;
  const person = records['authorized-person'] ?? null;
  const bank = records['bank-details'] ?? null;
  const str = (r: OtrStepRecord | null, key: string) => {
    const v = r?.[key];
    return v === null || v === undefined ? '' : String(v);
  };
  const docs = form ? documentsFrom(form, records) : {};
  const doc = (key: string) => toFileDoc(docs[key]);
  const sectorIds = Array.isArray(org?.['preferredSectorIds']) ? (org!['preferredSectorIds'] as unknown[]).map(Number) : [];
  const sectors = sectorIds.map(id => lookups?.sectors.find(s => s.id === id)?.name ?? String(id)).join(', ');
  const firstName = str(person, 'firstName');
  const lastName = str(person, 'lastName');
  const idType = str(person, 'identityDocumentType');
  const idNumber = str(person, 'identityDocumentNumber');
  const date = str(org, 'dateOfRegistration');

  return {
    ...base,
    step1: {
      ...base.step1,
      shortName: str(org, 'organisationName'),
      fullName: str(org, 'organisationName'),
      natureOfEntity: str(org, 'natureOfEntity'),
      registrationNumber: str(org, 'registrationNumber'),
      dateOfRegistration: date.startsWith('0001') ? '' : date,
      stateOfLegalReg: str(org, 'stateOfRegistration'),
      registrationCertDoc: doc('registrationCertificateDoc'),
      companyPan: str(org, 'organisationPan'),
      panCardDoc: doc('panCardDoc'),
      gstRegistered: org?.['isGstRegistered'] === true ? 'Yes' : 'No',
      gstin: str(org, 'gstNumber'),
      gstCertDoc: doc('gstCertificateDoc'),
      msmeRegistered: org?.['isMsmeRegistered'] === true ? 'Yes' : 'No',
      udyamNumber: str(org, 'udyamNumber'),
      msmeCertDoc: doc('msmeCertificateDoc'),
      nsdcPartner: str(org, 'nsdcPartner'),
      preferredSector: sectors,
      contactNo: str(org, 'contactNumber'),
      emailId: str(org, 'organisationEmail'),
      website: str(org, 'website'),
      registeredAddress: str(org, 'registeredAddress'),
      registeredState: str(org, 'registeredState'),
      registeredDistrict: str(org, 'registeredDistrict'),
      registeredPincode: str(org, 'registeredPinCode'),
      sameAsRegistered: org?.['officeSameAsRegistered'] === true,
      officeAddress: str(org, 'officeAddress'),
      officeState: str(org, 'officeState'),
      officeDistrict: str(org, 'officeDistrict'),
      officePincode: str(org, 'officePinCode')
    },
    step2: [],
    step3: {
      ...base.step3,
      firstName,
      lastName,
      name: [firstName, lastName].filter(Boolean).join(' '),
      designation: str(person, 'designation'),
      identityDocType: idType,
      identityDocNumber: idNumber,
      pan: idType === 'PAN Card' ? idNumber : '',
      aadhaarNo: idType === 'Aadhaar Card' ? idNumber : '',
      voterIdNo: idType === 'Voter ID Card' ? idNumber : '',
      passportNo: idType === 'Passport' ? idNumber : '',
      emailId: str(person, 'emailAddress'),
      mobileNo: str(person, 'mobileNumber'),
      state: str(person, 'state'),
      residenceAddress: str(person, 'residentialAddress'),
      authorizationLetterDoc: doc('authorizationLetterDoc'),
      idProofDoc: doc('identityDocumentDoc')
    },
    step4: {
      ...base.step4,
      bankName: str(bank, 'bankName'),
      branchName: str(bank, 'branchName'),
      accountHolderName: str(bank, 'accountHolderName'),
      accountNo: str(bank, 'accountNumber'),
      ifscCode: str(bank, 'ifscCode'),
      micrCode: str(bank, 'micrCode'),
      cancelledChequeDoc: doc('cancelledChequeDoc')
    },
    step5DeclarationAgreed: isSubmitted(records),
    status: isSubmitted(records) ? 'Submitted' : 'Draft',
    registrationId: referenceNumber(records) ?? undefined,
    submittedAt: org?.submittedAt ?? undefined
  };
}
