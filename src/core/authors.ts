// 只保存作者 UID，昵称和头像在试穿时向哔哩哔哩查询。
export const AUTHOR_UIDS = ['170651403', '373100342', '1752638200'] as const

export type AuthorUid = (typeof AUTHOR_UIDS)[number]

const EXTERNAL_AUTHORS = {
  tornpaint: {
    name: 'TornPaint',
    platform: 'Planet Minecraft',
    href: 'https://www.planetminecraft.com/member/tornpaint/',
  },
} as const

export type AuthorId = AuthorUid | keyof typeof EXTERNAL_AUTHORS

function isBilibiliAuthor(id: AuthorId): id is AuthorUid {
  return AUTHOR_UIDS.some((uid) => uid === id)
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
