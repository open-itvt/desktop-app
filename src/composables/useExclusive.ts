import type { VodItem } from '@/types'
import { serverSkewMs } from '@/composables/useEpgApi'

export const PLAYER_ORIGIN = 'https://player-itv.itvt.xyz'

export const isTauri = () => '__TAURI_INTERNALS__' in window

/** Exclusive films are closed until publicAt, judged by the server clock */
export const isExclusive = (item: VodItem | undefined) =>
  !!item?.exclusive && item.exclusive.publicAt * 1000 > Date.now() + serverSkewMs

export const publicDate = (item: VodItem) =>
  new Date(item.exclusive!.publicAt * 1000).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export interface ExclusiveSession {
  slug: string
  expiresAt: number
  bearer: string
}

export async function exclusiveCommand<T>(name: 'open' | 'key_proof' | 'protect', args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(`exclusive_${name}`, args)
}

const MESSAGES: Record<string, string> = {
  update: 'Ta wersja aplikacji jest za stara. Zaktualizuj ją, żeby oglądać Exclusive.',
  limit: 'Za dużo prób w krótkim czasie. Spróbuj ponownie później.',
  disabled: 'Exclusive jest teraz wyłączone.',
  denied: 'Serwer odmówił dostępu. Sprawdź datę i godzinę w komputerze.',
  keyring: 'Nie można użyć systemowego magazynu haseł. Odblokuj go i spróbuj ponownie.',
  network: 'Brak połączenia z serwerem.',
}

export const exclusiveError = (code: unknown) => MESSAGES[String(code)] ?? 'Nie udało się otworzyć filmu. Spróbuj ponownie.'
