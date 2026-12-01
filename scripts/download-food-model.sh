#!/usr/bin/env bash
# Télécharge le modèle open source de reconnaissance de plats (Google AIY food V1, Apache 2.0)
# et sa liste de plats, puis convertit la liste en JSON. Exécuté par GitHub Actions avant la compilation.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)/assets/models"
mkdir -p "$DIR"
MODEL="$DIR/aiy_food_v1.tflite"
if [ ! -s "$MODEL" ]; then
  curl -fsSL --retry 3 -o "$MODEL" "https://tfhub.dev/google/lite-model/aiy/vision/classifier/food_V1/1?lite-format=tflite" \
    || { curl -fsSL --retry 3 -o /tmp/aiy.tgz "https://www.kaggle.com/api/v1/models/google/aiy/tfLite/vision-classifier-food-v1/1/download" \
         && tar xzf /tmp/aiy.tgz -C /tmp && mv /tmp/1.tflite "$MODEL"; }
fi
curl -fsSL --retry 3 -o "$DIR/labelmap.csv" "https://www.gstatic.com/aihub/tfhub/labelmaps/aiy_food_V1_labelmap.csv"
node -e '
const fs = require("fs");
const lines = fs.readFileSync(process.argv[1], "utf8").trim().split(/\r?\n/).slice(1);
const labels = [];
for (const l of lines) { const i = l.indexOf(","); labels[Number(l.slice(0, i))] = l.slice(i + 1).replace(/^"|"$/g, ""); }
fs.writeFileSync(process.argv[2], JSON.stringify(labels));
console.log("labels:", labels.length);
' "$DIR/labelmap.csv" "$DIR/aiy_food_labels.json"
ls -la "$DIR"
test "$(stat -c%s "$MODEL")" -gt 1000000
