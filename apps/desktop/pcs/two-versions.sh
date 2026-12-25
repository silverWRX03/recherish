#!/bin/bash
# Builds two versions of the app, one after the other, each as a setup file and as the Store's package, and puts them in
# two-versions/. Of the package there is a second one without the line that has Windows wait until the app is closed:
# Windows before 11 24H2 doesn't know it.
set -e
manifest=apps/desktop/store/AppxManifest.xml
for which in older newer; do
  if [ $which = newer ]; then node apps/desktop/pcs/newer.ts; fi
  into=two-versions/$which
  mkdir -p $into
  rm -rf target/release/bundle target/store
  npm run tauri -w @recherish/desktop -- build
  cp target/release/bundle/nsis/*.exe $into/setup.exe
  node scripts/package.ts target/release target/store
  mv target/store/*.msix $into/package.msix
  cp $manifest $manifest.whole
  sed -i '/<uap17:UpdateWhileInUse>/d' $manifest
  node scripts/package.ts target/release target/store
  mv target/store/*.msix $into/package-plain.msix
  mv $manifest.whole $manifest
  sed -n 's/^version = //p' Cargo.toml | tr -d '"' > $into/version.txt
done
ls -l two-versions/*
