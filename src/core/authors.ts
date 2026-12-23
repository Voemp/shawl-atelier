// 只保存作者 UID，昵称和头像在试穿时向哔哩哔哩查询。
export const AUTHOR_UIDS = ['170651403', '373100342', '1752638200'] as const

export type AuthorUid = (typeof AUTHOR_UIDS)[number]

const EXTERNAL_AUTHORS = {
  atelier: {
    name: '披肩铺',
    platform: 'GitHub',
    href: 'https://github.com/Voemp/shawl-atelier',
  },
  tornpaint: {
    name: 'TornPaint',
    platform: 'Planet Minecraft',
    href: 'https://www.planetminecraft.com/member/tornpaint/',
  },
} as const

export type AuthorId = AuthorUid | keyof typeof EXTERNAL_AUTHORS

export function isBilibiliAuthor(id: string): id is AuthorUid {
  return AUTHOR_UIDS.some((uid) => uid === id)
}

const avatarPattern =
  /^(?:https?:)?\/\/(i[0-2]\.hdslb\.com\/bfs\/face\/(?:[\w-]{1,128}|member\/noface)\.(?:jpe?g|png|webp|gif|avif))$/

export function parseAuthorProfile(uid: AuthorUid, data: unknown) {
  if (!data || typeof data !== 'object' || !('name' in data) || !('avatar' in data)) return null
  const { name, avatar } = data
  if (typeof name !== 'string' || name.length > 64 || /\p{Cc}/u.test(name)) return null

  // 只用归一化结果识别占位符，保留真实昵称的写法和其他数字昵称。
  const compact = name.normalize('NFKC').replace(/[\s\p{Default_Ignorable_Code_Point}]/gu, '')
  if (!compact || compact === uid || /^uid:?\d+$/i.test(compact)) return null

  const path = typeof avatar === 'string' && avatarPattern.exec(avatar)?.[1]
  if (!path) return null
  return { name: name.trim(), avatar: `https://${path}` }
}

export type AuthorProfile = NonNullable<ReturnType<typeof parseAuthorProfile>>

export type AuthorState =
  | { kind: 'external'; uid: null }
  | { kind: 'loading'; uid: AuthorUid }
  | { kind: 'success'; uid: AuthorUid; profile: AuthorProfile }
  | { kind: 'failed'; uid: AuthorUid }

export function selectAuthorState(uid: AuthorUid | null, previous?: AuthorState): AuthorState {
  if (!uid) return { kind: 'external', uid: null }
  if (previous?.uid === uid && previous.kind !== 'failed') return previous
  return { kind: 'loading', uid }
}

export function authorCredit(id: AuthorId) {
  if (isBilibiliAuthor(id)) {
    return {
      uid: id,
      name: '查看 B 站主页',
      platform: '哔哩哔哩',
      href: `https://space.bilibili.com/${id}`,
    }
  }
  return { uid: null, ...EXTERNAL_AUTHORS[id] }
}
