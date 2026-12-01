#!/usr/bin/env bash
# Creates an account, or resets its password and unlocks it, with mongosh:
#   scripts/create-user.sh <username>       (password prompted, hidden)
#   printf '%s\n' "$PW" | scripts/create-user.sh <username>
# The hash matches backend/src/auth/password.ts: "<salt hex>:<scrypt 64 bytes hex>".
set -euo pipefail

USERNAME="${1:?usage: scripts/create-user.sh <username>}"
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env"
URI="${MONGODB_URI:-}"
if [ -z "$URI" ] && [ -f "$ENV_FILE" ]; then
  URI="$(sed -n 's/^MONGODB_URI=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'\r")"
fi
[ -n "$URI" ] || { echo "No MONGODB_URI: export it or set it in .env (repo root)" >&2; exit 1; }

if [ -t 0 ]; then
  read -rsp 'password: ' PASSWORD; echo
else
  IFS= read -r PASSWORD
fi
if [ "${#PASSWORD}" -lt 12 ] || [ "${#PASSWORD}" -gt 256 ]; then
  echo 'password must be 12 to 256 characters' >&2
  exit 1
fi

# Values go through the environment, never the command line (visible in ps).
AUTH_USERNAME="$USERNAME" AUTH_NEW_PASSWORD="$PASSWORD" mongosh "$URI" --quiet --eval '
  const crypto = require("crypto")
  const salt = crypto.randomBytes(16)
  const passwordHash = salt.toString("hex") + ":" + crypto.scryptSync(process.env.AUTH_NEW_PASSWORD, salt, 64).toString("hex")
  db.users.updateOne(
    { username: process.env.AUTH_USERNAME },
    { $set: { passwordHash, failedAttempts: 0, lockedUntil: null } },
    { upsert: true },
  )
  print(`user "${process.env.AUTH_USERNAME}" saved (unlocked)`)
'
