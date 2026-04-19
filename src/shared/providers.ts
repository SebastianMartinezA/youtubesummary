import type { ProviderId } from '@shared/types';

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  claude: 'Claude',
  deepseek: 'DeepSeek',
  grok: 'Grok',
  kimi: 'Kimi',
  zai: 'Z.ai'
};

export const PROVIDER_IDS = Object.keys(PROVIDER_LABELS) as ProviderId[];
