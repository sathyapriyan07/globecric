import {
  parseCricsheetJson,
  parseProviderScorecardPayload,
  type ParseContext,
} from '../lib/scorecardParsers';
import type { MatchDataSource, NormalizedScorecardPayload } from '../types/database';

export interface ScorecardImportWorkerRequest {
  files?: File[];
  rawText?: string;
  rawBlob?: Blob;
  dataSource: MatchDataSource;
  context: ParseContext;
}

export type ScorecardImportWorkerResponse =
  | {
      type: 'batch';
      fileIndex: number;
      cards: NormalizedScorecardPayload[];
    }
  | {
      type: 'progress';
      fileName: string;
      fileIndex: number;
      fileCount: number;
      matchesParsed: number;
    }
  | {
      type: 'done';
    }
  | {
      type: 'error';
      fileName: string;
      message: string;
    };

const MATCH_BATCH_SIZE = 10;

function isCricsheetRecord(value: unknown): boolean {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'info' in value &&
      'innings' in value
  );
}

function postProgress(
  fileName: string,
  fileIndex: number,
  fileCount: number,
  matchesParsed: number
) {
  self.postMessage({
    type: 'progress',
    fileName,
    fileIndex,
    fileCount,
    matchesParsed,
  } satisfies ScorecardImportWorkerResponse);
}

async function yieldToWorkerQueue(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

async function parsePayload(
  raw: unknown,
  fileName: string,
  fileIndex: number,
  fileCount: number,
  request: ScorecardImportWorkerRequest,
  matchesParsed: number
): Promise<number> {
  const firstRecord = Array.isArray(raw) ? raw[0] : raw;
  const isCricsheet =
    request.dataSource === 'cricsheet' || isCricsheetRecord(firstRecord);

  if (isCricsheet) {
    const records = Array.isArray(raw) ? raw : [raw];
    for (let offset = 0; offset < records.length; offset += MATCH_BATCH_SIZE) {
      const cards = parseCricsheetJson(
        records.slice(offset, offset + MATCH_BATCH_SIZE),
        request.context,
        offset
      );
      if (cards.length > 0) {
        self.postMessage({
          type: 'batch',
          fileIndex,
          cards,
        } satisfies ScorecardImportWorkerResponse);
      }
      matchesParsed += cards.length;
      postProgress(fileName, fileIndex, fileCount, matchesParsed);
      await yieldToWorkerQueue();
    }
    return matchesParsed;
  }

  const cards = parseProviderScorecardPayload(
    request.dataSource,
    raw,
    request.context
  );
  for (let offset = 0; offset < cards.length; offset += MATCH_BATCH_SIZE) {
    const batch = cards.slice(offset, offset + MATCH_BATCH_SIZE);
    self.postMessage({
      type: 'batch',
      fileIndex,
      cards: batch,
    } satisfies ScorecardImportWorkerResponse);
    matchesParsed += batch.length;
    postProgress(fileName, fileIndex, fileCount, matchesParsed);
    await yieldToWorkerQueue();
  }
  return matchesParsed;
}

async function handleRequest(request: ScorecardImportWorkerRequest): Promise<void> {
  const files = request.files ?? [];
  const fileCount = files.length || 1;
  let matchesParsed = 0;
  let currentFileName = 'Pasted JSON';

  try {
    if (files.length > 0) {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        currentFileName = file.name;
        postProgress(file.name, index + 1, fileCount, matchesParsed);
        const raw = JSON.parse(await file.text()) as unknown;
        matchesParsed = await parsePayload(
          raw,
          file.name,
          index + 1,
          fileCount,
          request,
          matchesParsed
        );
      }
    } else if (request.rawText !== undefined) {
      postProgress('Pasted JSON', 1, 1, 0);
      const raw = JSON.parse(request.rawText) as unknown;
      matchesParsed = await parsePayload(
        raw,
        'Pasted JSON',
        1,
        1,
        request,
        0
      );
    } else if (request.rawBlob !== undefined) {
      currentFileName = 'Fetched Cricsheet JSON';
      postProgress(currentFileName, 1, 1, 0);
      const raw = JSON.parse(await request.rawBlob.text()) as unknown;
      matchesParsed = await parsePayload(
        raw,
        currentFileName,
        1,
        1,
        request,
        0
      );
    } else {
      throw new Error('No JSON input was provided.');
    }

    self.postMessage({ type: 'done' } satisfies ScorecardImportWorkerResponse);
  } catch (error) {
    self.postMessage({
      type: 'error',
      fileName: currentFileName,
      message: error instanceof Error ? error.message : 'Failed to parse JSON payload',
    } satisfies ScorecardImportWorkerResponse);
  }
}

self.onmessage = (event: MessageEvent<ScorecardImportWorkerRequest>) => {
  void handleRequest(event.data);
};
