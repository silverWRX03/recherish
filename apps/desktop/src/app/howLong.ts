/**
 * How long something still takes, in the words a person would use: "About 9 minutes". Never seconds, never
 * a percentage. The further off it is, the rougher it is said.
 */

/**
 * The time as it is said, in minutes. 0 is less than one. Rather too long than too short, so it is rounded up; only
 * near an hour and beyond, where a step is half an hour, to the nearest one.
 */
export function roughly(seconds: number): number {
  const minutes = seconds / 60;
  if (minutes < 0.75) return 0;
  if (minutes <= 10) return Math.ceil(minutes);
  if (minutes <= 55) return Math.ceil(minutes / 5) * 5;
  return Math.max(2, Math.round(minutes / 30)) * 30;
}

export function inWords(minutes: number): string {
  if (minutes <= 0) return 'Less than a minute';
  if (minutes === 1) return 'About a minute';
  if (minutes < 60) return `About ${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const half = minutes % 60 >= 30;
  if (hours === 1) return half ? 'About an hour and a half' : 'About an hour';
  return half ? `About ${hours} and a half hours` : `About ${hours} hours`;
}
