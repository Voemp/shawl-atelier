import type { AssetKind } from '../core/contracts';
import type { RasterImage } from '../core/raster';
import type { AssetProblem } from '../lib/assets';

export interface Asset {
  readonly id: string;
  readonly kind: AssetKind;
  readonly label: string;
  readonly fileName: string;
  readonly image: RasterImage;
  readonly previewUrl: string;
  readonly builtinId: string | null;
}

export interface SlotState {
  readonly asset: Asset | null;
  readonly pending: boolean;
  readonly error: AssetProblem | null;
}

export type WorkspaceSlots = Record<AssetKind, SlotState>;

export type PreviewVersion = 'result' | 'skin';

export type DownloadStatus = 'idle' | 'saved' | 'error';
