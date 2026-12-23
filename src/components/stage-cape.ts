import type { SkinViewer } from 'skinview3d'

import type { CapeId } from '../core/official-capes'
import type { CapeGroup } from '../core/presets'

import { loadCapeTexture } from '../lib/cape-sprite'

export type BackEquipment = 'cape' | 'elytra' | 'none'
export type CapeStatus = 'hidden' | 'loading' | 'ready' | 'failed'

export interface CapeLoadOutcome {
  readonly loadedCapeId: CapeId | null
  readonly failed: { readonly capeId: CapeId; readonly equipment: BackEquipment } | null
}

export function capeStatusFor(
  group: CapeGroup | undefined,
  equipment: BackEquipment,
  { loadedCapeId, failed }: CapeLoadOutcome,
): CapeStatus {
  if (!group || equipment === 'none') return 'hidden'
  if (loadedCapeId === group.id) return 'ready'
  return failed?.capeId === group.id && failed.equipment === equipment ? 'failed' : 'loading'
}

type CapeViewer = Pick<SkinViewer, 'disposed' | 'loadCape'> & {
  readonly playerObject: Pick<SkinViewer['playerObject'], 'backEquipment'>
}

export function createStageCape(
  viewer: CapeViewer,
  report: (status: CapeStatus) => void,
  readTexture = loadCapeTexture,
) {
  let equipment: BackEquipment = 'none'
  let loadedCapeId: CapeId | null = null
  let pending: { id: CapeId } | undefined

  const disconnect = () => {
    // 只取消当前试穿选择，图库仍可继续使用正在加载的精灵图。
    pending = undefined
  }

  const show = (status: CapeStatus) => {
    viewer.playerObject.backEquipment =
      status === 'ready' && equipment !== 'none' ? equipment : null
    report(status)
  }

  async function apply(selection: { id: CapeId }) {
    try {
      const texture = await readTexture(selection.id)
      if (pending !== selection || viewer.disposed) return
      viewer.loadCape(texture, { makeVisible: false })
    } catch {
      if (pending !== selection || viewer.disposed) return
      viewer.loadCape(null)
      pending = undefined
      show('failed')
      return
    }
    loadedCapeId = selection.id
    pending = undefined
    show('ready')
  }

  const select = (capeId: CapeId | null, next: BackEquipment) => {
    if (viewer.disposed) return
    equipment = next
    // 同一披风切换装备时，保留读取任务和已经就绪的共享材质。
    if (pending?.id === capeId && next !== 'none') return
    disconnect()
    if (loadedCapeId && loadedCapeId !== capeId) {
      viewer.loadCape(null)
      loadedCapeId = null
    }
    if (!capeId || next === 'none') {
      show('hidden')
    } else if (loadedCapeId === capeId) {
      show('ready')
    } else {
      pending = { id: capeId }
      show('loading')
      void apply(pending)
    }
  }

  return { select, disconnect }
}
