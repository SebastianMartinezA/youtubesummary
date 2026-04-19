import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

import { JSDOM } from 'jsdom';

import { YouTubePageController } from '@content/youtube-controller';
import { TranscriptExtractor } from '@transcript/extractor';
import type { TranscriptExtractionResult } from '@transcript/types';

type ScenarioResult = {
  name: string;
  iterations: number;
  samples: number;
  elapsedMs: number;
  meanElapsedMs: number;
  cpuMs: number;
  meanCpuMs: number;
};

type BenchmarkReport = {
  generatedAt: string;
  scenarios: ScenarioResult[];
};

type DomContext = {
  dom: JSDOM;
  window: Window;
  document: Document;
};

type ScenarioOperation = {
  run(): Promise<void>;
  cleanup?(): void;
};

type FixtureSnapshot = {
  title: string;
  headHtml: string;
  bodyHtml: string;
};

const WATCH_URL = 'https://www.youtube.com/watch?v=perf001';
const SEGMENT_COUNT = 90;
const CAPTION_XML = buildCaptionXml(SEGMENT_COUNT);
const TRANSCRIPT_RESULT = buildSuccessTranscriptResult(SEGMENT_COUNT);

export async function main() {
  const fixtureHtml = await loadFixtureHtml();

  const report: BenchmarkReport = {
    generatedAt: new Date().toISOString(),
    scenarios: [
      await measureScenario('controller.sync.cold', 80, () => createControllerSyncColdOperation(fixtureHtml)),
      await measureScenario('controller.sync.warm', 240, () => createControllerSyncWarmOperation(fixtureHtml)),
      await measureScenario('controller.sync.quick-menu', 220, () => createControllerSyncQuickMenuOperation(fixtureHtml)),
      await measureScenario('extractor.caption.cold', 260, () => createExtractorCaptionColdOperation()),
      await measureScenario('extractor.dom.fallback', 260, () => createExtractorDomFallbackOperation())
    ]
  };

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

async function measureScenario(
  name: string,
  iterations: number,
  createOperation: () => Promise<ScenarioOperation> | ScenarioOperation
): Promise<ScenarioResult> {
  const elapsedSamples: number[] = [];
  const cpuSamples: number[] = [];

  for (let sampleIndex = 0; sampleIndex < 5; sampleIndex += 1) {
    const operation = await createOperation();
    try {
      for (let index = 0; index < 12; index += 1) {
        await operation.run();
      }

      const startedAt = performance.now();
      const cpuStartedAt = process.cpuUsage();

      for (let index = 0; index < iterations; index += 1) {
        await operation.run();
      }

      const elapsedMs = performance.now() - startedAt;
      const cpuUsage = process.cpuUsage(cpuStartedAt);
      const cpuMs = (cpuUsage.user + cpuUsage.system) / 1000;
      elapsedSamples.push(elapsedMs);
      cpuSamples.push(cpuMs);
    } finally {
      operation.cleanup?.();
    }
  }

  const elapsedMs = median(elapsedSamples);
  const cpuMs = median(cpuSamples);

  return {
    name,
    iterations,
    samples: elapsedSamples.length,
    elapsedMs: round(elapsedMs),
    meanElapsedMs: round(elapsedMs / iterations),
    cpuMs: round(cpuMs),
    meanCpuMs: round(cpuMs / iterations)
  };
}

function createControllerSyncColdOperation(fixtureHtml: string): ScenarioOperation {
  const context = createDomContext(fixtureHtml);
  const fixtureSnapshot = captureFixtureSnapshot(fixtureHtml);

  return {
    async run() {
      resetDocument(context, fixtureSnapshot);
      const controller = new YouTubePageController({
        document: context.document,
        window: context.window,
        transcriptExtractor: {
          extract: async () => TRANSCRIPT_RESULT
        },
        onSummarize: async () => undefined,
        settings: {
          defaultProvider: 'chatgpt',
          menuProviders: ['chatgpt', 'gemini', 'claude'],
          summaryStyle: 'concise',
          includeMetadata: true,
          preferredLanguage: 'English',
          customPromptInstructions: '',
          enableClickableTimestamps: false,
          enableExportCopyTools: false,
          enableQuickPromptPresets: false,
          enableKeyboardShortcut: false,
          enableCopyOnlyAction: false
        },
        readTranscriptFromBridge: async () => null
      });

      await controller.sync({ forceDataRefresh: true });
    },
    cleanup() {
      cleanupDomContext(context);
    }
  };
}

function createControllerSyncWarmOperation(fixtureHtml: string): ScenarioOperation {
  const context = createDomContext(fixtureHtml);
  const fixtureSnapshot = captureFixtureSnapshot(fixtureHtml);

  return {
    async run() {
      resetDocument(context, fixtureSnapshot);
      const controller = new YouTubePageController({
        document: context.document,
        window: context.window,
        transcriptExtractor: {
          extract: async () => TRANSCRIPT_RESULT
        },
        onSummarize: async () => undefined,
        settings: {
          defaultProvider: 'chatgpt',
          menuProviders: ['chatgpt', 'gemini', 'claude'],
          summaryStyle: 'concise',
          includeMetadata: true,
          preferredLanguage: 'English',
          customPromptInstructions: '',
          enableClickableTimestamps: false,
          enableExportCopyTools: false,
          enableQuickPromptPresets: false,
          enableKeyboardShortcut: false,
          enableCopyOnlyAction: false
        },
        readTranscriptFromBridge: async () => null
      });

      await controller.sync({ forceDataRefresh: true });
      await controller.sync();
      await controller.sync();
    },
    cleanup() {
      cleanupDomContext(context);
    }
  };
}

function createControllerSyncQuickMenuOperation(fixtureHtml: string): ScenarioOperation {
  const context = createDomContext(fixtureHtml);
  const fixtureSnapshot = captureFixtureSnapshot(fixtureHtml);

  return {
    async run() {
      resetDocument(context, fixtureSnapshot);
      const controller = new YouTubePageController({
        document: context.document,
        window: context.window,
        transcriptExtractor: {
          extract: async () => TRANSCRIPT_RESULT
        },
        onSummarize: async () => undefined,
        settings: {
          defaultProvider: 'chatgpt',
          menuProviders: ['chatgpt', 'grok', 'kimi', 'claude'],
          summaryStyle: 'bullets',
          includeMetadata: true,
          preferredLanguage: 'English',
          customPromptInstructions: '',
          enableClickableTimestamps: false,
          enableExportCopyTools: true,
          enableQuickPromptPresets: true,
          enableKeyboardShortcut: false,
          enableCopyOnlyAction: false
        },
        readTranscriptFromBridge: async () => null
      });

      await controller.sync({ forceDataRefresh: true });
      await controller.sync();
      await controller.sync();
    },
    cleanup() {
      cleanupDomContext(context);
    }
  };
}

function createExtractorCaptionColdOperation(): ScenarioOperation {
  const context = createDomContext('<!doctype html><html><body></body></html>');
  let captionIndex = 0;

  return {
    async run() {
      const extractor = new TranscriptExtractor({
        fetchTranscript: async () => CAPTION_XML
      });

      await extractor.extract({
        pageData: {
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: [
                {
                  baseUrl: `https://captions.example/${captionIndex}`,
                  languageCode: 'en'
                }
              ]
            }
          }
        },
        document: context.document,
        title: 'Perf title',
        channelName: 'Perf channel',
        url: WATCH_URL
      });

      captionIndex += 1;
    },
    cleanup() {
      cleanupDomContext(context);
    }
  };
}

function createExtractorDomFallbackOperation(): ScenarioOperation {
  const context = createDomContext(buildDomTranscriptHtml(SEGMENT_COUNT));
  const extractor = new TranscriptExtractor({
    fetchTranscript: async () => {
      throw new Error('caption fetch disabled in dom benchmark');
    }
  });

  return {
    async run() {
      await extractor.extract({
        pageData: {},
        document: context.document,
        title: 'Perf title',
        channelName: 'Perf channel',
        url: WATCH_URL
      });
    },
    cleanup() {
      cleanupDomContext(context);
    }
  };
}

function createDomContext(html: string): DomContext {
  const dom = new JSDOM(html, {
    url: WATCH_URL,
    pretendToBeVisual: true
  });

  const { window } = dom;
  setGlobalValue('window', window);
  setGlobalValue('document', window.document);
  setGlobalValue('navigator', window.navigator);
  setGlobalValue('MutationObserver', window.MutationObserver);
  setGlobalValue('DOMParser', window.DOMParser);
  setGlobalValue('Blob', window.Blob);
  setGlobalValue('CustomEvent', window.CustomEvent);
  setGlobalValue('HTMLElement', window.HTMLElement);
  setGlobalValue('Node', window.Node);
  setGlobalValue('URL', window.URL);

  return {
    dom,
    window: window as unknown as Window,
    document: window.document
  };
}

function cleanupDomContext(context: DomContext) {
  context.window.close();
}

function captureFixtureSnapshot(fixtureHtml: string): FixtureSnapshot {
  const dom = new JSDOM(fixtureHtml, { url: WATCH_URL });
  const snapshot = {
    title: dom.window.document.title,
    headHtml: dom.window.document.head.innerHTML,
    bodyHtml: dom.window.document.body.innerHTML
  };
  dom.window.close();
  return snapshot;
}

function resetDocument(context: DomContext, snapshot: FixtureSnapshot) {
  context.document.head.innerHTML = snapshot.headHtml;
  context.document.body.innerHTML = snapshot.bodyHtml;
  context.document.title = snapshot.title;
  context.window.history.replaceState({}, '', WATCH_URL);
}

async function loadFixtureHtml() {
  const fixturePath = path.join(
    process.cwd(),
    'tests',
    'e2e',
    'fixtures',
    'pages',
    'youtube',
    'watch.html'
  );
  const template = await readFile(fixturePath, 'utf8');
  return template
    .replaceAll('__TITLE__', 'Performance Fixture')
    .replaceAll('__CHANNEL__', 'Fixture Channel')
    .replaceAll('__VIDEO_ID__', 'perf001')
    .replaceAll('__CAPTION_URL__', 'https://captions.example/watch');
}

function buildSuccessTranscriptResult(segmentCount: number): Extract<TranscriptExtractionResult, { status: 'success' }> {
  const segments = Array.from({ length: segmentCount }, (_, index) => ({
    startMs: index * 1000,
    durationMs: 1000,
    text: `Segment ${index + 1}`
  }));

  return {
    status: 'success',
    reason: null,
    source: 'captions',
    transcriptText: segments.map((segment) => segment.text).join(' '),
    transcriptLanguage: 'en',
    segments
  };
}

function buildCaptionXml(segmentCount: number) {
  const segments = Array.from(
    { length: segmentCount },
    (_, index) =>
      `<text start="${index}.0" dur="1.0">Segment ${index + 1} for performance benchmark</text>`
  ).join('');
  return `<?xml version="1.0" encoding="utf-8" ?><transcript>${segments}</transcript>`;
}

function buildDomTranscriptHtml(segmentCount: number) {
  const segments = Array.from(
    { length: segmentCount },
    (_, index) => `
      <ytd-transcript-segment-renderer data-start-ms="${index * 1000}">
        <div id="content">
          <span class="segment-timestamp">0:${String(index).padStart(2, '0')}</span>
          <yt-formatted-string class="segment-text">Segment ${index + 1} for performance benchmark</yt-formatted-string>
        </div>
      </ytd-transcript-segment-renderer>
    `
  ).join('');

  return `<!doctype html><html><body>${segments}</body></html>`;
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

function setGlobalValue(key: string, value: unknown) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value
  });
}

function median(values: number[]): number {
  if (values.length === 0) {
    throw new Error('Expected at least one sample to compute median.');
  }

  const sorted = [...values].sort((left, right) => left - right);
  const midpoint = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[midpoint - 1]! + sorted[midpoint]!) / 2
    : sorted[midpoint]!;
}
