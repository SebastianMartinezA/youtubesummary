import type { PromptContext, ExtensionSettings, ProviderId } from '@shared/types';

const GEMINI_MAX_PROMPT_BYTES = 14_000;

export function buildPrompt(context: PromptContext, settings: ExtensionSettings): string {
  return buildPromptInternal(context, settings, false);
}

export function buildPromptForProvider(
  context: PromptContext,
  settings: ExtensionSettings,
  provider: ProviderId
): string {
  const fullPrompt = buildPrompt(context, settings);
  if (provider !== 'gemini' || byteLength(fullPrompt) <= GEMINI_MAX_PROMPT_BYTES || !context.transcriptText.trim()) {
    return fullPrompt;
  }

  const prefix = buildPromptPrefix(context, settings, true);
  const transcriptHeader = 'Transcript\n';
  const availableTranscriptBytes = Math.max(
    0,
    GEMINI_MAX_PROMPT_BYTES - byteLength([prefix, transcriptHeader].join('\n\n'))
  );

  const condensedTranscript = condenseTranscript(context.transcriptText, availableTranscriptBytes);
  return [prefix, `${transcriptHeader}${condensedTranscript}`].join('\n\n');
}

function buildPromptInternal(
  context: PromptContext,
  settings: ExtensionSettings,
  condensedForProvider: boolean
): string {
  const sections = buildPromptPrefixSections(context, settings, condensedForProvider);

  if (context.transcriptText.trim()) {
    sections.push(['Transcript', context.transcriptText.trim()].join('\n'));
  } else {
    sections.push(
      'No transcript was available. Rely on the metadata and make any uncertainty explicit.'
    );
  }

  return sections.join('\n\n');
}

function buildPromptPrefix(
  context: PromptContext,
  settings: ExtensionSettings,
  condensedForProvider: boolean
): string {
  return buildPromptPrefixSections(context, settings, condensedForProvider).join('\n\n');
}

function buildPromptPrefixSections(
  context: PromptContext,
  settings: ExtensionSettings,
  condensedForProvider: boolean
) {
  const sections: string[] = [
    'Summarize the YouTube video using the available context.'
  ];

  sections.push(`Respond in ${settings.preferredLanguage}.`);

  if (settings.summaryStyle === 'bullets') {
    sections.push('Use bullet points for the main summary.');
  }

  if (context.transcriptWasFallback) {
    sections.push('The transcript may be incomplete or approximate, so mention uncertainty where appropriate.');
  }

  if (condensedForProvider) {
    sections.push('The transcript below was condensed to fit the destination provider input limit. Note any uncertainty caused by omitted detail.');
  }

  if (settings.includeMetadata) {
    sections.push(
      [
        'Video metadata',
        `Video title: ${context.title}`,
        `Channel: ${context.channelName}`,
        `Source URL: ${context.url}`,
        context.transcriptLanguage ? `Transcript language: ${context.transcriptLanguage}` : null
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  sections.push(
    [
      'Executive summary',
      'Provide a concise overview of the video\'s main ideas.'
    ].join('\n')
  );

  sections.push(
    [
      'Key points',
      'List the most important takeaways and supporting details.'
    ].join('\n')
  );

  return sections;
}

function condenseTranscript(transcriptText: string, byteBudget: number) {
  if (byteBudget <= 0) {
    return '';
  }

  if (byteLength(transcriptText) <= byteBudget) {
    return transcriptText;
  }

  const chunks = chunkTranscript(transcriptText);
  let selected = chunks.map((text, index) => ({ text, index }));
  const omitted = new Map<number, string>();

  while (selected.length > 1 && byteLength(joinChunks(selected)) > byteBudget) {
    const nextSelected: Array<{ text: string; index: number }> = [];
    for (let index = 0; index < selected.length; index += 1) {
      const chunk = selected[index];
      if (!chunk) {
        continue;
      }

      if (index % 2 === 0) {
        nextSelected.push(chunk);
      } else {
        omitted.set(chunk.index, chunk.text);
      }
    }
    selected = nextSelected;
  }

  const omittedEntries = Array.from(omitted.entries()).sort((left, right) => left[0] - right[0]);
  for (const [index, text] of omittedEntries) {
    const candidate = [...selected, { index, text }].sort((left, right) => left.index - right.index);
    if (byteLength(joinChunks(candidate)) <= byteBudget) {
      selected = candidate;
    }
  }

  const joined = joinChunks(selected);
  if (byteLength(joined) <= byteBudget) {
    return joined;
  }

  return trimToBytes(joined, byteBudget);
}

function chunkTranscript(text: string) {
  const words = text.trim().split(/\s+/);
  const chunks: string[] = [];
  let currentChunk: string[] = [];

  for (const word of words) {
    currentChunk.push(word);
    if (currentChunk.join(' ').length >= 420) {
      chunks.push(currentChunk.join(' '));
      currentChunk = [];
    }
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(' '));
  }

  return chunks.length > 0 ? chunks : [text.trim()];
}

function joinChunks(chunks: Array<{ text: string; index: number }>) {
  return chunks
    .sort((left, right) => left.index - right.index)
    .map((chunk) => chunk.text)
    .join(' ');
}

function trimToBytes(text: string, byteBudget: number) {
  let output = text;
  while (output.length > 0 && byteLength(output) > byteBudget) {
    output = output.slice(0, Math.floor(output.length * 0.92));
  }
  return output.trim();
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).length;
}
