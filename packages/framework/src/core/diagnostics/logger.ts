/**
 * Structured logger backed by a bounded blackbox `RingBuffer<LogEntry>`.
 */

import { RingBuffer } from './ring-buffer.js';
import type { DiagLogLevel, LogEntry } from './types.js';

const LEVEL_WEIGHT: Record<DiagLogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface LoggerOptions {
  readonly capacity?: number;
  readonly minLevel?: DiagLogLevel;
  readonly tagFilter?: ReadonlySet<string>;
  readonly clock?: () => number;
  readonly onRecord?: (entry: LogEntry) => void;
}

export class Logger {
  private readonly _buffer: RingBuffer<LogEntry>;
  private readonly _clock: () => number;
  private readonly _onRecord?: (entry: LogEntry) => void;
  minLevel: DiagLogLevel;
  private readonly _tagFilter?: ReadonlySet<string>;

  constructor(options: LoggerOptions = {}) {
    this._buffer = new RingBuffer<LogEntry>(options.capacity ?? 200);
    this.minLevel = options.minLevel ?? 'info';
    this._tagFilter = options.tagFilter;
    this._clock = options.clock ?? ((): number => Date.now());
    this._onRecord = options.onRecord;
  }

  log(level: DiagLogLevel, tag: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.minLevel]) return;
    if (this._tagFilter && !this._tagFilter.has(tag)) return;
    const entry: LogEntry = {
      ts: this._clock(),
      level,
      tag,
      message,
      ...(data !== undefined ? { data } : {}),
    };
    this._buffer.push(entry);
    this._onRecord?.(entry);
  }

  debug(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    this.log('debug', tag, message, data);
  }

  info(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    this.log('info', tag, message, data);
  }

  warn(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    this.log('warn', tag, message, data);
  }

  error(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    this.log('error', tag, message, data);
  }

  entries(limit?: number): LogEntry[] {
    return this._buffer.toArray(limit);
  }

  get droppedCount(): number {
    return this._buffer.droppedCount;
  }

  clear(): void {
    this._buffer.clear();
  }
}
