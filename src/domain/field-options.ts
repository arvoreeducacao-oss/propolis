import type { FieldDefinition } from './types.js'

export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function selectValue(definition: FieldDefinition, raw: string): string | undefined {
  const wanted = fold(raw)
  return definition.options?.find((option) => fold(option.value) === wanted || fold(option.label) === wanted)
    ?.value
}
