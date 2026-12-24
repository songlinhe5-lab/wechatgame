import { describe, expect, it } from 'vitest';
import {
  LABEL_FONT_BUCKET_MIN,
  LABEL_FONT_BUCKET_STEP,
  resolveLabelFontBucket,
} from '../../src/adapters/cocos/label-font-bucket.js';

describe('resolveLabelFontBucket', () => {
  it('constants', () => {
    expect(LABEL_FONT_BUCKET_STEP).toBe(8);
    expect(LABEL_FONT_BUCKET_MIN).toBe(8);
  });

  it('8 的倍数 buckets have nodeScale === 1', () => {
    for (const size of [8, 16, 24, 32, 48, 64]) {
      const r = resolveLabelFontBucket(size);
      expect(r.bucketSize).toBe(size);
      expect(r.nodeScale).toBe(1);
    }
  });

  it('non-multiples round up to next 8px bucket with nodeScale in (0, 1]', () => {
    for (const size of [10, 22, 57]) {
      const r = resolveLabelFontBucket(size);
      expect(r.bucketSize % 8).toBe(0);
      expect(r.bucketSize).toBeGreaterThanOrEqual(size);
      expect(r.bucketSize - size).toBeLessThan(8);
      expect(r.nodeScale).toBeGreaterThan(0);
      expect(r.nodeScale).toBeLessThanOrEqual(1);
      expect(r.nodeScale).toBeCloseTo(size / r.bucketSize, 9);
    }
    expect(resolveLabelFontBucket(10)).toEqual({ bucketSize: 16, nodeScale: 0.625 });
    expect(resolveLabelFontBucket(22)).toEqual({ bucketSize: 24, nodeScale: 22 / 24 });
    expect(resolveLabelFontBucket(57)).toEqual({ bucketSize: 64, nodeScale: 57 / 64 });
  });

  it('below minimum clamps to 8px bucket', () => {
    for (const size of [0, 4]) {
      expect(resolveLabelFontBucket(size)).toEqual({ bucketSize: 8, nodeScale: 1 });
    }
  });
});
