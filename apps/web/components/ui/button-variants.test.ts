import { describe, expect, it } from 'vitest'

import { buttonVariants, iconButtonVariants } from './button-variants'

describe('buttonVariants', () => {
  it('defaults to a primary button, Large on touch and Medium on desktop', () => {
    const classes = buttonVariants()
    expect(classes).toContain('bg-action-primary')
    expect(classes).toContain('h-control-lg')
    expect(classes).toContain('desktop:h-control-md')
  })

  it.each([
    ['primary', 'bg-action-primary'],
    ['secondary', 'border-border-strong'],
    ['ghost', 'hover:bg-bg-muted'],
    ['destructive', 'bg-action-destructive'],
  ] as const)('%s uses its Figma action colour', (variant, expected) => {
    expect(buttonVariants({ variant })).toContain(expected)
  })

  it('Medium is 36 px with the 14 px label; Large is 44 px with the 16 px label', () => {
    expect(buttonVariants({ size: 'md' })).toContain('h-control-md px-4 type-label')
    expect(buttonVariants({ size: 'lg' })).toContain('h-control-lg px-5 type-m-label')
  })

  it('scales on press, but not with reduced motion', () => {
    const classes = buttonVariants()
    expect(classes).toContain('active:scale-[0.97]')
    expect(classes).toContain('motion-reduce:active:scale-100')
    expect(classes).toContain('motion-reduce:transition-colors')
  })

  it('every variant has a disabled style', () => {
    for (const variant of ['primary', 'secondary', 'ghost', 'destructive'] as const) {
      expect(buttonVariants({ variant })).toContain('disabled:text-action-disabled-text')
    }
  })
})

describe('iconButtonVariants', () => {
  it('stays 44 px on touch by default and is 32 px only when asked', () => {
    expect(iconButtonVariants()).toContain('size-control-lg desktop:size-control-md')
    expect(iconButtonVariants({ size: 'sm' })).toContain('size-control-sm')
  })
})
