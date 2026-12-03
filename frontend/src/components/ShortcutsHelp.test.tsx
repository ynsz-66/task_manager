import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ShortcutsHelp } from './ShortcutsHelp'

describe('ShortcutsHelp', () => {
  // jsdom has no showModal / close.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    }
  })
  afterEach(cleanup)

  it('lists the shortcuts and closes with OK or Escape', () => {
    const onClose = vi.fn()
    render(<ShortcutsHelp onClose={onClose} />)
    expect(screen.getByText('dd')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    fireEvent(screen.getByRole('dialog', { hidden: true }), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('closes the dialog before removing it, so the browser gives the focus back', () => {
    let attached: boolean | undefined
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
      attached = this.isConnected
    })
    render(<ShortcutsHelp onClose={vi.fn()} />).unmount()
    expect(attached).toBe(true)
    close.mockRestore()
  })
})
