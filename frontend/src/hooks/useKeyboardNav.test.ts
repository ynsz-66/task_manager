import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NavColumn } from '../keyboardNav'
import { PREFIX_TIMEOUT_MS, useKeyboardNav } from './useKeyboardNav'

const columns: NavColumn[] = [
  { id: 'a', tasks: ['t1', 't2', 't3'] },
  { id: 'b', tasks: [] },
]

function press(key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
  })
}

function renderNav() {
  const onCommand = vi.fn()
  const view = renderHook(() => useKeyboardNav(columns, onCommand))
  return { result: view.result, onCommand }
}

describe('useKeyboardNav', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('moves the selection with the motion keys and clears it with Escape', () => {
    const { result } = renderNav()
    press('j')
    expect(result.current.selection).toEqual({ column: 'a', task: 't1', index: 0 })
    press('j')
    press('l')
    expect(result.current.selection).toEqual({ column: 'b', task: null, index: 0 })
    press('Escape')
    expect(result.current.selection).toBeNull()
  })

  it('h / l against the edge send prevColumn / nextColumn, not without a selection', () => {
    const { onCommand } = renderNav()
    press('h')
    expect(onCommand).not.toHaveBeenCalled()
    press('h')
    expect(onCommand).toHaveBeenLastCalledWith('prevColumn', { column: 'a', task: 't1', index: 0 })
    press('l')
    expect(onCommand).toHaveBeenCalledTimes(1)
    press('l')
    expect(onCommand).toHaveBeenLastCalledWith('nextColumn', { column: 'b', task: null, index: 0 })
  })

  it('scrolls the page to the top on gg, so the column names show', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderNav()
    press('j')
    expect(scrollTo).not.toHaveBeenCalled()
    press('g')
    press('g')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
    scrollTo.mockRestore()
  })

  it('V selects a range in the column, d deletes it and leaves Visual mode', () => {
    const { result, onCommand } = renderNav()
    press('j')
    press('V')
    press('j')
    press('j')
    expect(result.current.range).toEqual(['t1', 't2', 't3'])
    press('k')
    expect(result.current.range).toEqual(['t1', 't2'])
    press('d')
    expect(onCommand).toHaveBeenLastCalledWith('deleteRange', { column: 'a', task: 't2', index: 1 })
    expect(result.current.range).toEqual([])
    // Back to normal: a single d waits for the second one.
    press('d')
    expect(onCommand).toHaveBeenCalledTimes(1)
  })

  it('Escape or leaving the column ends Visual mode, keeping the selection', () => {
    const { result } = renderNav()
    press('j')
    press('V')
    press('j')
    press('Escape')
    expect(result.current.range).toEqual([])
    expect(result.current.selection).toEqual({ column: 'a', task: 't2', index: 1 })
    press('V')
    press('l')
    press('h')
    expect(result.current.range).toEqual([])
  })

  it('sends focus on f, and leaveFocus on Escape once nothing is selected', () => {
    const { onCommand } = renderNav()
    press('j')
    press('f')
    expect(onCommand).toHaveBeenLastCalledWith('focus', { column: 'a', task: 't1', index: 0 })
    press('Escape')
    expect(onCommand).not.toHaveBeenCalledWith('leaveFocus', null)
    press('Escape')
    expect(onCommand).toHaveBeenLastCalledWith('leaveFocus', null)
  })

  it('sends commands with the selection', () => {
    const { onCommand } = renderNav()
    press('j')
    press('x')
    expect(onCommand).toHaveBeenLastCalledWith('toggle', { column: 'a', task: 't1', index: 0 })
    press('J')
    expect(onCommand).toHaveBeenLastCalledWith('moveDown', expect.anything())
  })

  it('reads dd and gg only when the second key comes in time', () => {
    const { result, onCommand } = renderNav()
    press('G')
    press('g')
    press('g')
    expect(result.current.selection?.task).toBe('t1')
    press('d')
    vi.advanceTimersByTime(PREFIX_TIMEOUT_MS + 1)
    press('d')
    expect(onCommand).not.toHaveBeenCalled()
    press('d')
    expect(onCommand).toHaveBeenCalledWith('delete', expect.objectContaining({ task: 't1' }))
  })

  it('Space Space sends categories; a single Space, Space j Space or a late Space does nothing', () => {
    const { onCommand } = renderNav()
    press(' ')
    expect(onCommand).not.toHaveBeenCalled()
    press('j')
    press(' ')
    expect(onCommand).not.toHaveBeenCalled()
    vi.advanceTimersByTime(PREFIX_TIMEOUT_MS + 1)
    press(' ')
    expect(onCommand).not.toHaveBeenCalled()
    press(' ')
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('categories', expect.objectContaining({ task: 't1' }))
  })

  it('keeps the page from scrolling on Space, but leaves it to fields, dialogs and focused buttons', () => {
    const { onCommand } = renderNav()
    const space = (target: EventTarget) => {
      const e = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
      act(() => {
        target.dispatchEvent(e)
      })
      return e.defaultPrevented
    }
    expect(space(document.body)).toBe(true)
    vi.advanceTimersByTime(PREFIX_TIMEOUT_MS + 1)
    const button = document.body.appendChild(document.createElement('button'))
    expect(space(button)).toBe(false)
    expect(space(button)).toBe(false)
    const input = document.body.appendChild(document.createElement('input'))
    expect(space(input)).toBe(false)
    expect(space(input)).toBe(false)
    const dialog = document.body.appendChild(document.createElement('dialog'))
    dialog.setAttribute('open', '')
    space(document.body)
    space(document.body)
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('ignores keys typed in a field, with a modifier, or while a dialog is open', () => {
    const { result, onCommand } = renderNav()
    const input = document.body.appendChild(document.createElement('input'))
    press('j', input)
    press('j', document.body, { ctrlKey: true })
    const dialog = document.body.appendChild(document.createElement('dialog'))
    dialog.setAttribute('open', '')
    press('j')
    press('x')
    expect(result.current.selection).toBeNull()
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('jumps to a column with its digit, AZERTY included, nothing out of range or in a field', () => {
    const { result } = renderNav()
    press('2', document.body, { code: 'Digit2' })
    expect(result.current.selection).toEqual({ column: 'b', task: null, index: 0 })
    press('&', document.body, { code: 'Digit1' })
    expect(result.current.selection).toEqual({ column: 'a', task: 't1', index: 0 })
    press('3', document.body, { code: 'Digit3' })
    const input = document.body.appendChild(document.createElement('input'))
    press('2', input, { code: 'Digit2' })
    press('l', input, { ctrlKey: true })
    expect(result.current.selection).toEqual({ column: 'a', task: 't1', index: 0 })
  })

  it('moves the category with Ctrl+L, Caps Lock on too, not with Ctrl+Shift+L', () => {
    const { onCommand } = renderNav()
    press('l', document.body, { ctrlKey: true })
    press('L', document.body, { ctrlKey: true })
    press('L', document.body, { ctrlKey: true, shiftKey: true })
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual(['moveColumnRight', 'moveColumnRight'])
  })

  it('opens the palette with Cmd+K or Ctrl+K, even from a field', () => {
    const { onCommand } = renderNav()
    press('k', document.body, { metaKey: true })
    const input = document.body.appendChild(document.createElement('input'))
    press('K', input, { ctrlKey: true })
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual(['palette', 'palette'])
  })

  it('ignores Alt combos and keys typed in a textarea', () => {
    const { result, onCommand } = renderNav()
    press('j', document.body, { altKey: true })
    const textarea = document.body.appendChild(document.createElement('textarea'))
    press('j', textarea)
    press('x', textarea)
    expect(result.current.selection).toBeNull()
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('does not read g j g as gg', () => {
    const { result } = renderNav()
    press('j')
    press('G')
    press('g')
    press('k')
    press('g')
    expect(result.current.selection?.task).toBe('t2')
  })

  it('lets Enter activate a focused button', () => {
    const { onCommand } = renderNav()
    const button = document.body.appendChild(document.createElement('button'))
    press('Enter', button)
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('selects a clicked task, and releases it to its neighbor', () => {
    const { result } = renderNav()
    act(() => result.current.selectTask('t2'))
    expect(result.current.selection).toEqual({ column: 'a', task: 't2', index: 1 })
    act(() => result.current.releaseTask())
    expect(result.current.selection).toEqual({ column: 'a', task: 't2', index: 1 })
  })
})
