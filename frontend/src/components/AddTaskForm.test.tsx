import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AddTaskForm } from './AddTaskForm'

afterEach(cleanup)

it('adds the task once when Enter is pressed again before the API answers', async () => {
  let resolve!: (added: boolean) => void
  const onAdd = vi.fn(() => new Promise<boolean>((r) => (resolve = r)))
  render(<AddTaskForm categoryName="A" onAdd={onAdd} onClose={vi.fn()} />)
  const field = screen.getByLabelText<HTMLTextAreaElement>('New task in A')
  fireEvent.change(field, { target: { value: 'Milk' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(onAdd).toHaveBeenCalledTimes(1)

  // Ready for the next task.
  await act(async () => resolve(true))
  expect(field.value).toBe('')
  fireEvent.change(field, { target: { value: 'Eggs' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(onAdd).toHaveBeenLastCalledWith('Eggs')
})
