import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    // Login attempts in progress or failed since the last success / lock (see router.ts).
    failedAttempts: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  { versionKey: false },
)

const sessionSchema = new mongoose.Schema(
  {
    // SHA-256 of the refresh token: the token itself only lives in the client's cookie.
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    // TTL index: MongoDB deletes expired sessions by itself.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false },
)

export const UserModel = mongoose.model('User', userSchema)
export const SessionModel = mongoose.model('Session', sessionSchema)
