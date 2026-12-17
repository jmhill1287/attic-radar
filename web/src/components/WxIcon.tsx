// One-color line icons for the shared condition list (PLAN.md §7, decision 5), drawn in the
// text color so they stay gray and white (DESIGN.md rule 1). Icons from Lucide (ISC license).
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  Cloudy,
  Haze,
  Moon,
  Snowflake,
  Sun,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { conditionLabel, type Condition } from '../data/forecast/conditions';

const DAY: Record<Condition, LucideIcon> = {
  clear: Sun,
  'partly-cloudy': CloudSun,
  'mostly-cloudy': Cloud,
  cloudy: Cloudy,
  haze: Haze,
  smoke: Haze,
  fog: CloudFog,
  windy: Wind,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  'heavy-rain': CloudRainWind,
  snow: CloudSnow,
  'heavy-snow': Snowflake,
  mix: CloudHail,
  thunderstorms: CloudLightning,
};
const NIGHT: Partial<Record<Condition, LucideIcon>> = { clear: Moon, 'partly-cloudy': CloudMoon };

interface Props {
  condition: Condition | null;
  isDay?: boolean | null;
  size?: number;
  /** say what the icon shows (the default); false when text beside it already does */
  labelled?: boolean;
  className?: string;
}

export function WxIcon({ condition, isDay = true, size = 24, labelled = true, className }: Props) {
  if (!condition) return <span className={className} style={{ display: 'inline-block', width: size, height: size }} aria-hidden="true" />;
  const Icon = (isDay === false && NIGHT[condition]) || DAY[condition];
  const label = conditionLabel(condition, isDay);
  return (
    <Icon
      className={className}
      size={size}
      strokeWidth={1.75}
      absoluteStrokeWidth={size < 24}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? label : undefined}
      aria-hidden={labelled ? undefined : true}
    >
      {labelled && <title>{label}</title>}
    </Icon>
  );
}
