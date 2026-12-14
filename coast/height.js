// Adjust only the amplitude. A common multiplier retains the natural break
// and leaves the fixed edge at zero even for one-sided contours.
export function limitRange(values, stride=1) {
  let low=0, high=0;
  for(let i=0;i<values.length;i+=stride) {
    low=Math.min(low,values[i]);
    high=Math.max(high,values[i]);
  }
  const gain=(high-low)>.1016 ? .10159999/(high-low) : 1;
  if(gain<1) for(let i=0;i<values.length;i+=stride) values[i]*=gain;
  return {low,high,gain};
}
