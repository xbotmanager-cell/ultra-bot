export const fmt = n => Number(n || 0).toLocaleString('en-US');
export const targetK = payout => `${Math.floor(Number(payout || 0) / 1000)}k+`;

// Micknella's exact caption format.
export function slipCaption({ totalOdds, stake, payout, bookingCode, joinUrl, headline }) {
  const oddsFloor = Math.floor(Number(totalOdds || 0));
  return [
    headline || `🚨🔥 ODDS ${oddsFloor}+ ZIMEWAKA! ⚽🤑`,
    `💥 Odds: ${Number(totalOdds).toFixed(2)}`,
    `💰 Stake: TSh ${fmt(stake)}`,
    `🎯 Target: TSh ${targetK(payout)} 💸`,
    `🎟️ Code: ${bookingCode}`,
    `🔗 Jiunge: ${joinUrl}`,
    `😎 Wakuu, share na wadau!`,
    `> 🔞 18+ pekee`,
  ].join('\n');
}

export function resultCaption({ status, totalOdds, stake, payout, bookingCode, joinUrl, headline }) {
  if (status === 'won') {
    return [
      headline || `🏆🔥 IMEWAKA! MKEKA UMESHINDA! 🤑`,
      `💥 Odds: ${Number(totalOdds).toFixed(2)}`,
      `💰 Stake: TSh ${fmt(stake)}`,
      `🎯 Payout: TSh ${fmt(payout)} 💸`,
      `🎟️ Code: ${bookingCode}`,
      `🔗 Jiunge: ${joinUrl}`,
      `😎 Wakuu, share na wadau!`,
      `> 🔞 18+ pekee`,
    ].join('\n');
  }
  return [
    headline || `💔 Mkeka umekosa safari hii, tunarudi tena! 💪`,
    `💥 Odds: ${Number(totalOdds).toFixed(2)}`,
    `🎟️ Code: ${bookingCode}`,
    `🔗 Jiunge: ${joinUrl}`,
    `> 🔞 18+ pekee`,
  ].join('\n');
}
