import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Progress } from './Progress'

afterEach(cleanup)

describe('Progress', () => {
  it('shows the done share, labelled for screen readers', () => {
    render(<Progress done={1} total={4} />)
    const bar = screen.getByRole('img', { name: '1 of 4 done' })
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe('scaleX(0.25)')
  })

  it('renders nothing without tasks', () => {
    const { container } = render(<Progress done={0} total={0} />)
    expect(container.innerHTML).toBe('')
  })
})
