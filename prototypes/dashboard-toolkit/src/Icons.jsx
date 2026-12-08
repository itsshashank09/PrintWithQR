import { GearSix, SignOut, ArrowRight, SquaresFour, Fire, File, ShieldCheck,
  ArrowsLeftRight, FileText, MicrosoftWordLogo, MicrosoftExcelLogo, MicrosoftPowerpointLogo,
  Image, TextT, Code, Link, Scissors, ArrowClockwise, Trash, Crop, Stack,
  Hash, Drop, ListBullets, LockKey, LockKeyOpen, PenNib, EyeSlash, Files, Wrench,
  Lightning, ArrowsInLineVertical, Scan, CircleHalf, Clock, DotsThreeVertical,
  X, UploadSimple, CheckCircle, WarningCircle, MagnifyingGlass, DownloadSimple,
} from '@phosphor-icons/react';
import Printer from './project-icons/printer.js';
const icons = { printer: Printer, settings: GearSix, logout: SignOut, arrow: ArrowRight,
  grid: SquaresFour, fire: Fire, file: File, shield: ShieldCheck, convert: ArrowsLeftRight,
  document: FileText, word: MicrosoftWordLogo, excel: MicrosoftExcelLogo, powerpoint: MicrosoftPowerpointLogo,
  image: Image, text: TextT, code: Code, link: Link, scissors: Scissors, rotate: ArrowClockwise,
  trash: Trash, crop: Crop, layers: Stack, hash: Hash, drop: Drop, list: ListBullets,
  lock: LockKey, unlock: LockKeyOpen, pen: PenNib, hidden: EyeSlash, files: Files, wrench: Wrench,
  bolt: Lightning, compress: ArrowsInLineVertical, scan: Scan, contrast: CircleHalf,
  clock: Clock, more: DotsThreeVertical, close: X, upload: UploadSimple, check: CheckCircle,
  warning: WarningCircle, search: MagnifyingGlass, download: DownloadSimple, pdf: FileText };
export function Icon({ name, size = 24, weight = 'regular', ...props }) {
  const Component = icons[name] || File;
  if (name === 'printer') return <Component size={size} aria-hidden="true" {...props} />;
  return <Component size={size} weight={weight} aria-hidden="true" {...props} />;
}
export function IconTile({ name, tone = 'blue', className = '', size = 31 }) {
  return <span className={`icon-tile tone-${tone} ${className}`}><Icon name={name} size={size} weight="regular" /></span>;
}
