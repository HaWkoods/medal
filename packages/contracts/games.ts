// Only imported when starting the development server in fixture mode.
export const fixtures = [
  { id: 'rocket', title: 'スターロケット', version: 1, stake: 10, payout: 25, action: '発射する' },
  { id: 'reef', title: 'アクアトレジャー', version: 1, stake: 20, payout: 10, action: '宝箱を開ける' }
] as const
export type Command = {
  id: string
  version: number
} & ({ kind: 'prism', rules: number, stake: number, pick: number } |
     { kind: 'start', game: string, rules: number } |
     { kind: 'finish', round: string } |
     { kind: 'refill' })
