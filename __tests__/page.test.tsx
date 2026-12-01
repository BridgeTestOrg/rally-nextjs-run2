import { expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { Hero } from '../app/_components/Hero'
import { content } from '../lib/content'

test('hero renders its heading', () => {
  render(<Hero />)
  expect(screen.getByRole('heading', { level: 1 })).toBeDefined()
})

test('the server render always shows the default card', () => {
  const html = renderToString(<Hero />)
  const { badge, name, line } = content.hero.card.default
  expect(html).toContain(`>${badge}<`)
  expect(html).toContain(`>${name}<`)
  expect(html).toContain(`>${line}<`)
  expect(html).not.toContain(content.hero.card.nearYouBadge)
})
