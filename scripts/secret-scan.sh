#!/usr/bin/env bash
# Scans files that git would commit for likely secrets. Exits non-zero on any finding.
set -uo pipefail
cd "$(dirname "$0")/.."
FILES=$( { git ls-files; git ls-files --others --exclude-standard; } | sort -u | grep -v -E '^(package-lock\.json|reports/screenshots/)' )
fail=0
for f in $FILES; do
  case "$f" in .env|.env.*) [ "$f" != ".env.example" ] && { echo "FORBIDDEN FILE: $f"; fail=1; } ;; esac
done
PATTERNS=(
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'AKIA[0-9A-Z]{16}'
  'ghp_[A-Za-z0-9]{36}'
  'github_pat_[A-Za-z0-9_]{40,}'
  'sk-[A-Za-z0-9]{32,}'
  'xox[baprs]-[A-Za-z0-9-]{10,}'
  'postgres(ql)?://[^:@/ ]+:[^@/ ]{6,}@'
)
for p in "${PATTERNS[@]}"; do
  # .env.example deliberately contains a placeholder password ("change-me"), allowed below.
  hits=$(echo "$FILES" | xargs grep -I -n -E -- "$p" 2>/dev/null | grep -v -E '^\.env\.example:.*change-me' | grep -v '^scripts/secret-scan.sh:')
  if [ -n "$hits" ]; then echo "POSSIBLE SECRET ($p):"; echo "$hits"; fail=1; fi
done
[ $fail -eq 0 ] && echo "Secret scan: no secrets found in $(echo "$FILES" | wc -l) files."
exit $fail
