/**
 * Label 字号 8px 分桶纯函数（[WXG-T-1416] spec §3.1）。
 *
 * 过渡帧逐帧调 `setFontSize` 会给 `cc.Label` 传非整档字号 ⇒ 每帧触发 TTF 重光栅化。
 * 分桶后字号只取 8 的倍数（节点缩放补足差值），且零 `cc`/DOM/`wx` 依赖、不进框架 barrel。
 */
export const LABEL_FONT_BUCKET_STEP = 8;
export const LABEL_FONT_BUCKET_MIN = 8;

export interface LabelFontBucket {
  readonly bucketSize: number;
  readonly nodeScale: number;
}

export function resolveLabelFontBucket(size: number): LabelFontBucket {
  const safe = Math.max(LABEL_FONT_BUCKET_MIN, size);
  const bucketSize = Math.ceil(safe / LABEL_FONT_BUCKET_STEP) * LABEL_FONT_BUCKET_STEP;
  const nodeScale = safe / bucketSize;
  return { bucketSize, nodeScale };
}
