#!/usr/bin/env bash
# Usage: run-one.sh <uid> <variant> <url> <tier> <base> <colors> <targetN> <figmaNode>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../../../" && pwd)"
OUT="$ROOT/games/beads/design/art/proposals/levels-struct-regen-20261218"
PY="$ROOT/games/beads/design/ai-workflows/figma-to-bead.py"
uid=$1 variant=$2 url=$3 tier=$4 base=$5 colors=$6 targetN=$7 node=$8
png="$OUT/candidates/${uid}-${variant}.png"
curl -f -L -o "$png" "$url"
python3 "$PY" "$png" --tier "$tier" --base "$base" --colors "$colors" --target-n "$targetN" \
  --out-json "$OUT/candidates/${uid}-${variant}.stats.json" \
  --out-preview "$OUT/candidates/${uid}-${variant}-bead.png"
node "$OUT/enrich-stats.mjs" "$OUT/candidates/${uid}-${variant}.stats.json" "$uid" "$variant" "$targetN" "$colors" "$base" "$node"
node "$OUT/stage-d-assert.mjs" "$OUT/candidates/${uid}-${variant}.stats.json" || true
node --input-type=module -e "
import { readFileSync } from 'fs';
const s=JSON.parse(readFileSync('$OUT/candidates/${uid}-${variant}.stats.json','utf8'));
const leg=s.legibility;
console.log('$uid-$variant N',s.N,'share',(s.maxShare*100).toFixed(1)+'%','leg',leg.ok?'OK':leg.fails.map(x=>x.k).join('+'));
"