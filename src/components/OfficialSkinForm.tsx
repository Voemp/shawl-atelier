import { Button } from '@ui-sdk/solid/button'
import { Show, createSignal, onSettled } from 'solid-js'

import type { FetchedOfficialSkin } from '../lib/player-skin'

import { fetchOfficialSkin } from '../lib/player-skin'
import { IconAlert } from './icons'

interface OfficialSkinFormProps {
  onLoaded: (data: FetchedOfficialSkin) => void
}

export function OfficialSkinForm(props: OfficialSkinFormProps) {
  const [query, setQuery] = createSignal('')
  const [pending, setPending] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  let controller: AbortController | null = null

  onSettled(() => () => controller?.abort())

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    const raw = query().trim()
    if (!raw || pending()) return

    controller?.abort()
    const current = new AbortController()
    controller = current
    setPending(true)
    setError(null)
    const result = await fetchOfficialSkin(raw, current.signal)
    if (controller !== current) return
    controller = null
    setPending(false)

    if (!result.ok) {
      if (!result.aborted) setError(result.message)
      return
    }
    props.onLoaded(result.data)
  }

  return (
    <div class="mt-2" data-name="official-skin-lookup">
      <form
        class="flex items-center gap-1.5"
        onSubmit={(event) => void submit(event)}
        aria-busy={pending() ? 'true' : 'false'}
      >
        <input
          id="official-skin-input"
          type="text"
          value={query()}
          placeholder="正版玩家名或 UUID"
          aria-label="正版玩家名或 UUID"
          aria-invalid={error() ? 'true' : undefined}
          aria-describedby={error() ? 'official-skin-error' : undefined}
          autocomplete="off"
          spellcheck={false}
          maxlength={36}
          onInput={(event) => {
            setQuery(event.currentTarget.value)
            if (error()) setError(null)
          }}
          class="h-8 min-w-0 flex-1 rounded-[10px] border border-line bg-card-bright px-2.5 text-xs text-ink placeholder:text-muted/80 focus-visible:border-sakura-600 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-sakura-600/35 max-[840px]:h-10"
        />
        <Button
          type="submit"
          disabled={pending() || !query().trim()}
          class="motion-interactive motion-press inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-line-strong bg-card-bright px-3 text-xs font-semibold whitespace-nowrap text-ink-soft enabled:hover:border-ink/30 enabled:hover:bg-ink enabled:hover:text-card disabled:cursor-default disabled:opacity-45 max-[840px]:h-10"
        >
          <Show when={pending()}>
            <span
              class="size-3 rounded-full border-[1.5px] border-current/25 border-t-current motion-safe:animate-spin"
              aria-hidden="true"
            />
          </Show>
          {pending() ? '获取中' : '获取'}
        </Button>
      </form>
      <Show when={error()}>
        {(message) => (
          <p
            id="official-skin-error"
            data-name="official-skin-error"
            class="mx-0.5 mt-1.5 mb-0 flex items-start gap-[7px] text-xs leading-[1.5] text-[#a43a50]"
            role="alert"
          >
            <IconAlert class="mt-px size-[15px] flex-shrink-0" />
            <span class="wrap-anywhere">{message()}</span>
          </p>
        )}
      </Show>
    </div>
  )
}
