export interface TranscriptSegment {
  text: string;
  startMs?: number | undefined;
  durationMs?: number | undefined;
  timestampText?: string | undefined;
}

export interface TranscriptExtractInput {
  pageData: unknown;
  document: Document;
  title: string;
  channelName: string;
  url: string;
}

export type TranscriptFailureReason =
  | 'no-captions'
  | 'track-missing'
  | 'pot-required'
  | 'fetch-failed'
  | 'parse-failed'
  | 'transcript-empty';

export type TranscriptExtractionResult =
  | {
      status: 'success';
      reason: null;
      source: 'captions' | 'dom';
      transcriptText: string;
      transcriptLanguage?: string | undefined;
      segments: TranscriptSegment[];
    }
  | {
      status: 'missing';
      reason: TranscriptFailureReason;
      source: 'none';
      transcriptText: '';
      transcriptLanguage?: string | undefined;
      segments: [];
    };

export interface TranscriptExtractorLike {
  extract(input: TranscriptExtractInput): Promise<TranscriptExtractionResult>;
}
