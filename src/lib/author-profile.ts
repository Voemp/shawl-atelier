import { parseAuthorProfile, type AuthorProfile, type AuthorUid } from '../core/authors'

export type AuthorProfileFetcher = (uid: AuthorUid) => Promise<AuthorProfile | null>

export function createAuthorProfileLoader(fetchProfile: AuthorProfileFetcher) {
  const profiles = new Map<AuthorUid, AuthorProfile>()
  const pending = new Map<AuthorUid, Promise<AuthorProfile | null>>()

  function peek(uid: AuthorUid) {
    return profiles.get(uid)
  }

  function load(uid: AuthorUid) {
    const cached = profiles.get(uid)
    if (cached) return Promise.resolve(cached)

    const inFlight = pending.get(uid)
    if (inFlight) return inFlight

    let response: Promise<AuthorProfile | null>
    try {
      response = Promise.resolve(fetchProfile(uid))
    } catch {
      return Promise.resolve(null)
    }

    const request = response
      .then((profile) => {
        if (profile) profiles.set(uid, profile)
        return profile
      })
      .catch(() => null)
      .finally(() => {
        pending.delete(uid)
      })
    pending.set(uid, request)
    return request
  }

  return { peek, load }
}

async function fetchAuthorProfile(uid: AuthorUid): Promise<AuthorProfile | null> {
  try {
    const response = await fetch(`/api/author?uid=${uid}`, {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    if (!response.ok) return null
    return parseAuthorProfile(uid, await response.json())
  } catch {
    return null
  }
}

export const authorProfileLoader = createAuthorProfileLoader(fetchAuthorProfile)
