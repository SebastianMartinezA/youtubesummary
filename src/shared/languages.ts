export const OTHER_LANGUAGE_VALUE = '__other__';

export const COMMON_LANGUAGE_OPTIONS = [
  { value: 'English', label: 'English' },
  { value: 'Spanish', label: 'Spanish' },
  { value: 'Portuguese', label: 'Portuguese' },
  { value: 'French', label: 'French' },
  { value: 'German', label: 'German' },
  { value: 'Italian', label: 'Italian' },
  { value: 'Japanese', label: 'Japanese' },
  { value: 'Korean', label: 'Korean' },
  { value: 'Chinese', label: 'Chinese' },
  { value: 'Arabic', label: 'Arabic' },
  { value: 'Hindi', label: 'Hindi' },
  { value: 'Russian', label: 'Russian' }
] as const;

export function isCommonLanguage(value: string) {
  return COMMON_LANGUAGE_OPTIONS.some((entry) => entry.value === value);
}
