import { describe, expect, it } from 'vitest'
import { type Lens, lensAt, lensShape, moveLens, nearestSlot, reachableSlot, slotAt } from './lens.js'

const size = { width: 100, count: 3, calm: false }

function run(lens: Lens, held: boolean, seconds = 3): number {
  let passed = 0
  while (passed < seconds) {
    passed += 1 / 60
    if (moveLens(lens, 1 / 60, held)) return passed
  }
  return Number.POSITIVE_INFINITY
}

describe('the glass lens of the bar', () => {
  it('covers one place and hides only that one when it rests', () => {
    const shape = lensShape(lensAt(1), size)
    expect(shape).toMatchObject({ left: 100, scaleX: 1, scaleY: 1, lift: 0, from: 100, to: 200 })
    expect(shape.items[1]).toEqual({ x: -0, scaleX: 1, scaleY: 1, skew: 0 })
  })

  it('grows under the finger and stays there while it is held', () => {
    const lens = lensAt(0)
    lens.lift.to = 1
    expect(run(lens, true, 1)).toBe(Number.POSITIVE_INFINITY)
    const shape = lensShape(lens, size)
    expect(shape.scaleX).toBeCloseTo(1.26, 2)
    expect(shape.scaleY).toBeCloseTo(1.44, 2)
    expect(shape.to - shape.from).toBeCloseTo(126, 0)
  })

  it('goes to the place that was chosen and comes to rest there in less than a second', () => {
    const lens = lensAt(0)
    lens.place.to = 2
    expect(run(lens, false)).toBeLessThan(1)
    expect(lens.place).toEqual({ at: 2, speed: 0, to: 2 })
  })

  it('does not leap after a frame that took too long', () => {
    const lens = lensAt(0)
    lens.place.to = 2
    moveLens(lens, 5, false)
    expect(lens.place.at).toBeLessThan(2)
  })

  it('only changes place when the person asks for less motion', () => {
    const lens = lensAt(0)
    lens.lift.at = 1
    lens.place.speed = 20
    expect(lensShape(lens, { ...size, calm: true })).toMatchObject({ scaleX: 1, scaleY: 1 })
  })

  it('follows the finger, but never leaves the bar', () => {
    expect(slotAt({ x: 164, left: 14, width: 100 })).toBe(1)
    expect(reachableSlot(5, 3)).toBeCloseTo(2.1)
    expect(reachableSlot(-3, 3)).toBeCloseTo(-0.1)
    expect(nearestSlot(1.6, 3)).toBe(2)
    expect(nearestSlot(9, 3)).toBe(2)
  })
})
