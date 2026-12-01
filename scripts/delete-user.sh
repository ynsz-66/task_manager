#!/usr/bin/env bash
# Deletes an account and all its sessions with mongosh: scripts/delete-user.sh <username>
set -euo pipefail

USERNAME="${1:?usage: scripts/delete-user.sh <username>}"
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env"
URI="${MONGODB_URI:-}"
if [ -z "$URI" ] && [ -f "$ENV_FILE" ]; then
  URI="$(sed -n 's/^MONGODB_URI=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'\r")"
fi
[ -n "$URI" ] || { echo "No MONGODB_URI: export it or set it in .env (repo root)" >&2; exit 1; }

AUTH_USERNAME="$USERNAME" mongosh "$URI" --quiet --eval '
  const user = db.users.findOne({ username: process.env.AUTH_USERNAME })
  if (!user) {
    print(`user "${process.env.AUTH_USERNAME}" not found`)
  } else {
    const sessions = db.sessions.deleteMany({ userId: user._id }).deletedCount
    db.users.deleteOne({ _id: user._id })
    print(`user "${process.env.AUTH_USERNAME}" deleted (${sessions} session(s))`)
  }
'
