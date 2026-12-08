import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { EditForm } from './EditForm'

const task: Task = { id: 't1', title: 'Call', category: 'a', done: false, parent: null, position: 0, dueDate: null }
const due = new Date(2026, 10, 21, 9, 30).toISOString()

function setup(overrides: Partial<Task> = {}) {
  const onSave = vi.fn()
  const onCancel = vi.fn()
  render(<EditForm task={{ ...task, ...overrides }} onSave={onSave} onCancel={onCancel} />)
  return { onSave, onCancel, save: () => fireEvent.click(screen.getByRole('button', { name: 'Save' })) }
}

describe('EditForm', () => {
  afterEach(cleanup)

  it('sends only the changed fields', () => {
    const { onSave, save } = setup()
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-11-21T09:30' } })
    save()
    expect(onSave).toHaveBeenCalledWith({ dueDate: due })
  })

  it('clears the due date with "No due date"', () => {
    const { onSave, save } = setup({ dueDate: due, title: 'Old' })
    fireEvent.change(screen.getByLabelText('Edit the task'), { target: { value: 'New' } })
    fireEvent.click(screen.getByRole('button', { name: 'No due date' }))
    save()
    expect(onSave).toHaveBeenCalledWith({ title: 'New', dueDate: null })
  })

  it('sends the picked flag, and null for "No flag"', () => {
    const { onSave, save } = setup()
    fireEvent.click(screen.getByLabelText('Flag green'))
    save()
    expect(onSave).toHaveBeenLastCalledWith({ flag: 'green' })
    cleanup()
    const second = setup({ flag: 'red' })
    fireEvent.click(screen.getByLabelText('No flag'))
    second.save()
    expect(second.onSave).toHaveBeenLastCalledWith({ flag: null })
  })

  it('picks the flag with ⌥1–6 from the title, plain digits stay text', () => {
    const { onSave, save } = setup({ flag: 'red' })
    const title = screen.getByLabelText('Edit the task')
    fireEvent.keyDown(title, { key: '3', code: 'Digit3' })
    expect((screen.getByLabelText('Flag red') as HTMLInputElement).checked).toBe(true)
    fireEvent.keyDown(title, { key: '£', code: 'Digit3', altKey: true })
    expect((screen.getByLabelText('Flag blue') as HTMLInputElement).checked).toBe(true)
    save()
    expect(onSave).toHaveBeenLastCalledWith({ flag: 'blue' })
    cleanup()
    const second = setup({ flag: 'red' })
    fireEvent.keyDown(screen.getByLabelText('Edit the task'), { key: '¡', code: 'Digit1', altKey: true })
    second.save()
    expect(second.onSave).toHaveBeenLastCalledWith({ flag: null })
  })

  it('cancels with Escape from any field', () => {
    const { onSave, onCancel } = setup()
    fireEvent.keyDown(screen.getByLabelText('Edit the task'), { key: 'Escape' })
    fireEvent.keyDown(screen.getByLabelText('Due date'), { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('cancels when nothing changed', () => {
    const { onSave, onCancel, save } = setup({ dueDate: due, flag: 'blue' })
    save()
    expect(onSave).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalled()
  })
})
