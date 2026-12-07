/** Server-owned chance and cooldown, independent of launch rewards. */
export function createClassificationPicker(random: () => number = Math.random) {
  let nextAllowed = 0
  let previous = -1
  return (now: number): number => {
    if (now < nextAllowed || random() >= 0.2) return -1
    const choices = [0, 1, 2].filter(v => v !== previous)
    previous = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))]
    nextAllowed = now + 120000
    return previous
  }
}
export const CLASSIFICATIONS = ['WEATHER BALLOON', 'ATMOSPHERIC INTERFERENCE', 'SWAMP GAS']
