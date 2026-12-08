// Brand logos for the shared bike and scooter operators we show. Operators
// without a logo here fall back to the generic scooter icon.
import lime from '../assets/transit/lime.png';
import lyftBike from '../assets/transit/lyft-bike.png';

export const OPERATOR_LOGOS = { lime, baywheels: lyftBike };

export function OperatorLogo({ id, name, height = 22, className = '' }) {
  const src = OPERATOR_LOGOS[id];
  if (!src) return null;
  return <img className={`op-logo ${className}`} src={src} alt={name} style={{ height }} />;
}
