import type { AssetKind, PlayerModel } from '../core/contracts'
import type { RasterImage } from '../core/raster'
import type { AssetProblem } from '../lib/assets'

export interface Asset {
  readonly label: string
  readonly fileName: string
  readonly image: RasterImage
  readonly previewUrl: string
  readonly builtinId: string | null
}

export interface SlotState<T = Asset> {
  readonly asset: T | null
  readonly pending: boolean
  readonly error: AssetProblem | null
}

export type WorkspaceSlots = Record<AssetKind, SlotState<Record<PlayerModel, Asset>>>

export function selectModel(slot: WorkspaceSlots[AssetKind], model: PlayerModel): SlotState {
  return { ...slot, asset: slot.asset?.[model] ?? null }
}

export type PreviewVersion = 'result' | 'skin'

export type DownloadStatus = 'idle' | 'saved' | 'error'
