#!/bin/bash
# Пересобрать модуль распознавания (speech/pack/ear.gz). Нужен только при правках в speech/, сайту хватает готовых файлов в pack/.
# Нужны Rust и цель wasm32-unknown-unknown: rustup target add wasm32-unknown-unknown
set -euo pipefail
COMMIT=82df8aaa266baacd80f54f80459028dd24e55b31
here="$(cd "$(dirname "$0")" && pwd)"; work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
cp -R "$here/Cargo.toml" "$here/src" "$work/"; mkdir -p "$work/tinyasr"
# только исходники: в репозитории ещё больше гигабайта моделей
curl -fsSL "https://api.github.com/repos/dkaraush/tinyasr/git/trees/$COMMIT?recursive=1" | grep -oE '"path": *"(Cargo\.toml|src/[^"]+\.rs)"' | sed -E 's/.*"([^"]+)"$/\1/' | while read -r f; do
  mkdir -p "$work/tinyasr/$(dirname "$f")"; curl -fsSL "https://raw.githubusercontent.com/dkaraush/tinyasr/$COMMIT/$f" -o "$work/tinyasr/$f"
done
cp "$here/number.rs" "$work/tinyasr/src/"; patch -s -p1 -d "$work/tinyasr" < "$here/tinyasr.patch"
cd "$work"; (cd tinyasr && cargo test --release --quiet number)
RUSTFLAGS="-C target-feature=+simd128 --remap-path-prefix=$HOME=/h --remap-path-prefix=$(pwd -P)=/s" cargo build --release --quiet --target wasm32-unknown-unknown
gzip -9 -n -c target/wasm32-unknown-unknown/release/soroban_speech.wasm > "$here/pack/ear.gz"; ls -l "$here/pack/ear.gz"
