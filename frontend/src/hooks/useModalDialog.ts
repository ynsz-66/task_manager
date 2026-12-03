import { useLayoutEffect, useRef } from 'react'

/** Opens a native <dialog> as a modal while it is mounted. */
export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null)

  // Layout effect: its cleanup runs before React removes the dialog, and only close() gives the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return ref
}
