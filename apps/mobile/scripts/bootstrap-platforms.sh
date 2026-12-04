#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
flutter create --platforms=android,ios --org com.infinitechnologies --project-name clipflow_mobile .
