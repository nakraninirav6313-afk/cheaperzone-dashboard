#!/bin/bash
# Nightly refresh of the product-search tool (search/). Run from anywhere: bash scripts/search/update.sh
set -e
cd "$(dirname "$0")"
python3 fetch_catalog.py
[ -d node_modules ] || npm install --no-audit --no-fund --onnxruntime-node-install-cuda=skip @huggingface/transformers@3.8.1 >/dev/null
node embed_new.mjs
