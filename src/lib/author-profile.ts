import { parseAuthorProfile, type AuthorProfile, type AuthorUid } from '../core/authors'

export type AuthorProfileFetcher = (uid: AuthorUid) => Promise<AuthorProfile | null>

export function createAuthorProfileLoader(fetchProfile: AuthorProfileFetcher) {
  const profiles = new Map<AuthorUid, AuthorProfile>()
  const pending = new Map<AuthorUid, Promise<AuthorProfile | null>>()

  function peek(uid: AuthorUid) {
    return profiles.get(uid)
  }

  async function fetchAndCache(uid: AuthorUid) {
    try {
      const profile = await fetchProfile(uid)
      if (profile) profiles.set(uid, profile)
      return profile
    } catch {
      return null
    }
  }

  function load(uid: AuthorUid) {
    const inFlight = pending.get(uid)
    if (inFlight) return inFlight

    const cached = peek(uid)
    if (cached) return Promise.resolve(cached)

    const request = fetchAndCache(uid).finally(() => {
      pending.delete(uid)
    })
    pending.set(uid, request)
    return request
  }

  return { peek, load }
}

async function fetchAuthorProfile(uid: AuthorUid): Promise<AuthorProfile | null> {
  const response = await fetch(`/api/author?uid=${uid}`, {
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (!response.ok) return null
  return parseAuthorProfile(uid, await response.json())
}

export const authorProfileLoader = createAuthorProfileLoader(fetchAuthorProfile)
