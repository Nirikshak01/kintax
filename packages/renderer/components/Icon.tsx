import React from "react";
import type { CSSProperties } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AtSign,
  AudioLines,
  Award,
  BarChart,
  BarChart2,
  Battery,
  Bell,
  Bluetooth,
  BookOpen,
  Bookmark,
  Bot,
  Box,
  Braces,
  Brain,
  Calendar,
  Camera,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleCheck,
  Clapperboard,
  Clock,
  Cloud,
  Code,
  Code2,
  Command,
  Compass,
  Copy,
  Cpu,
  CreditCard,
  Database,
  Diamond,
  DollarSign,
  Download,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileText,
  Film,
  Filter,
  Flag,
  Flame,
  Folder,
  Gauge,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Github,
  Globe,
  Grid,
  Grid2x2,
  HardDrive,
  Hash,
  Headphones,
  Heart,
  HelpCircle,
  Hexagon,
  Home,
  Image,
  Inbox,
  Info,
  Key,
  Laptop,
  Layers,
  Layout,
  LayoutGrid,
  Lightbulb,
  LineChart,
  Link,
  List,
  Lock,
  type LucideIcon,
  Mail,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  Mic,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  MoreHorizontal,
  MousePointer,
  Music,
  Package,
  Paperclip,
  Pause,
  PenTool,
  Percent,
  Phone,
  PieChart,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Rocket,
  RotateCw,
  Save,
  Scissors,
  Search,
  Send,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Smartphone,
  Smile,
  Sparkles,
  Speaker,
  Square,
  Star,
  Sun,
  Tablet,
  Tag,
  Target,
  Terminal,
  ThumbsUp,
  Timer,
  Trash,
  Trash2,
  TrendingDown,
  TrendingUp,
  Triangle,
  Trophy,
  Tv,
  Unlock,
  Upload,
  User,
  UserCheck,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wand,
  Wand2,
  Watch,
  Webhook,
  Wifi,
  Workflow,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { normalizeIconName } from "../../lang/iconCatalog";
import type { IconNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

const LUCIDE_ICON_MAP: Record<string, LucideIcon> = {
  activity: Activity,
  "alert-circle": AlertCircle,
  "alert-triangle": AlertTriangle,
  archive: Archive,
  "arrow-down": ArrowDown,
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  "arrow-up": ArrowUp,
  "arrow-up-right": ArrowUpRight,
  "at-sign": AtSign,
  "audio-lines": AudioLines,
  award: Award,
  "bar-chart": BarChart,
  "bar-chart-2": BarChart2,
  battery: Battery,
  bell: Bell,
  bluetooth: Bluetooth,
  "book-open": BookOpen,
  bookmark: Bookmark,
  bot: Bot,
  box: Box,
  braces: Braces,
  brain: Brain,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  "check-circle": CheckCircle,
  "check-circle-2": CheckCircle2,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "chevron-up": ChevronUp,
  circle: Circle,
  "circle-check": CircleCheck,
  clapperboard: Clapperboard,
  clock: Clock,
  cloud: Cloud,
  code: Code,
  "code-2": Code2,
  command: Command,
  compass: Compass,
  copy: Copy,
  cpu: Cpu,
  "credit-card": CreditCard,
  database: Database,
  diamond: Diamond,
  "dollar-sign": DollarSign,
  download: Download,
  edit: Edit,
  "external-link": ExternalLink,
  eye: Eye,
  "eye-off": EyeOff,
  file: File,
  "file-text": FileText,
  film: Film,
  filter: Filter,
  flag: Flag,
  flame: Flame,
  folder: Folder,
  gauge: Gauge,
  "git-branch": GitBranch,
  "git-commit": GitCommit,
  "git-pull-request": GitPullRequest,
  github: Github,
  globe: Globe,
  grid: Grid,
  "grid-2x2": Grid2x2,
  "hard-drive": HardDrive,
  hash: Hash,
  headphones: Headphones,
  heart: Heart,
  "help-circle": HelpCircle,
  hexagon: Hexagon,
  home: Home,
  image: Image,
  inbox: Inbox,
  info: Info,
  key: Key,
  laptop: Laptop,
  layers: Layers,
  layout: Layout,
  "layout-grid": LayoutGrid,
  lightbulb: Lightbulb,
  "line-chart": LineChart,
  link: Link,
  list: List,
  lock: Lock,
  mail: Mail,
  "map-pin": MapPin,
  "maximize-2": Maximize2,
  menu: Menu,
  "message-square": MessageSquare,
  mic: Mic,
  "minimize-2": Minimize2,
  minus: Minus,
  monitor: Monitor,
  moon: Moon,
  "more-horizontal": MoreHorizontal,
  "mouse-pointer": MousePointer,
  music: Music,
  package: Package,
  paperclip: Paperclip,
  pause: Pause,
  "pen-tool": PenTool,
  percent: Percent,
  phone: Phone,
  "pie-chart": PieChart,
  play: Play,
  plus: Plus,
  radio: Radio,
  "refresh-cw": RefreshCw,
  rocket: Rocket,
  "rotate-cw": RotateCw,
  save: Save,
  scissors: Scissors,
  search: Search,
  send: Send,
  server: Server,
  settings: Settings,
  "share-2": Share2,
  shield: Shield,
  "shield-check": ShieldCheck,
  "shopping-cart": ShoppingCart,
  sliders: Sliders,
  smartphone: Smartphone,
  smile: Smile,
  sparkles: Sparkles,
  speaker: Speaker,
  square: Square,
  star: Star,
  sun: Sun,
  tablet: Tablet,
  tag: Tag,
  target: Target,
  terminal: Terminal,
  "thumbs-up": ThumbsUp,
  timer: Timer,
  trash: Trash,
  "trash-2": Trash2,
  "trending-down": TrendingDown,
  "trending-up": TrendingUp,
  triangle: Triangle,
  trophy: Trophy,
  tv: Tv,
  unlock: Unlock,
  upload: Upload,
  user: User,
  "user-check": UserCheck,
  users: Users,
  video: Video,
  "volume-2": Volume2,
  "volume-x": VolumeX,
  wand: Wand,
  "wand-2": Wand2,
  watch: Watch,
  webhook: Webhook,
  wifi: Wifi,
  workflow: Workflow,
  wrench: Wrench,
  x: X,
  zap: Zap,
};

export function resolveIconComponent(name: string): LucideIcon | null {
  const key = normalizeIconName(name);
  return LUCIDE_ICON_MAP[key] ?? null;
}

export function computeIconAnimTransform(
  anim: IconNode["anim"],
  localT: number,
  effectiveDelay: number
): string {
  const activeT = Math.max(0, localT - effectiveDelay);
  switch (anim) {
    case "pulse": {
      const s = 1 + 0.08 * Math.sin(activeT * 5.2);
      return `scale(${s.toFixed(4)})`;
    }
    case "spin": {
      const deg = (activeT * 90) % 360;
      return `rotate(${deg.toFixed(2)}deg)`;
    }
    case "bounce": {
      const y = -Math.abs(Math.sin(activeT * 4.5)) * 0.9;
      return `translate3d(0, ${y.toFixed(3)}cqmin, 0)`;
    }
    case "float": {
      const y = Math.sin(activeT * 2.6) * 0.7;
      return `translate3d(0, ${y.toFixed(3)}cqmin, 0)`;
    }
    case "none":
    default:
      return "none";
  }
}

function sizeToCqmin(size?: number): string {
  if (size === undefined || !Number.isFinite(size) || size <= 0) {
    return "clamp(16px, 4.4cqmin, 72px)";
  }
  // Treat values > 16 as logical 1080p pixels; <= 16 as cqmin
  const cq = size > 16 ? size / 10.8 : size;
  const clampedCq = clamp(cq, 2.0, 24);
  return `clamp(14px, ${clampedCq.toFixed(3)}cqmin, 240px)`;
}

const FallbackIconGlyph: React.FC<{
  color: string;
  strokeWidth: number;
  sizeCss: string;
}> = ({ color, strokeWidth, sizeCss }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    data-icon-fallback="true"
    style={{ width: sizeCss, height: sizeCss, display: "block", flexShrink: 0 }}
  >
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M12 7 L15.5 12 L12 17 L8.5 12 Z" />
  </svg>
);

export const IconView: React.FC<{ node: IconNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const LucideComp = resolveIconComponent(node.name);
  const sizeCss = sizeToCqmin(node.size);
  const iconColor = node.color ?? "var(--kx-ink)";
  const animTransform = computeIconAnimTransform(node.anim, localT, effectiveDelay);

  const hasContainer = Boolean(node.bg) || node.shape !== "none";
  const borderRadius =
    node.shape === "circle" || node.shape === "pill"
      ? "9999px"
      : node.shape === "square"
        ? "0.4cqmin"
        : "var(--kx-radius-card)";

  const composedTransform = [
    enterCss.transform && enterCss.transform !== "none" ? enterCss.transform : "",
    animTransform !== "none" ? animTransform : "",
  ]
    .filter(Boolean)
    .join(" ");

  const outerStyle: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: hasContainer ? "clamp(4px, 1.35cqmin, 20px)" : 0,
    borderRadius: hasContainer ? borderRadius : undefined,
    backgroundColor: hasContainer ? (node.bg ?? "var(--kx-surface)") : "transparent",
    border: hasContainer
      ? node.bg
        ? "none"
        : "1px solid var(--kx-surface-border)"
      : "none",
    boxShadow: hasContainer ? "var(--kx-shadow-card)" : "none",
    opacity: enterCss.opacity,
    transform: composedTransform || "none",
    filter: enterCss.filter,
    clipPath: enterCss.clipPath,
    flexShrink: 0,
  };

  return (
    <div
      data-component="Icon"
      data-icon-name={normalizeIconName(node.name)}
      data-icon-known={LucideComp ? "true" : "false"}
      data-icon-anim={node.anim}
      style={outerStyle}
    >
      {LucideComp ? (
        <LucideComp
          aria-hidden="true"
          strokeWidth={node.strokeWidth}
          color={iconColor}
          style={{
            width: sizeCss,
            height: sizeCss,
            display: "block",
            flexShrink: 0,
          }}
        />
      ) : (
        <FallbackIconGlyph
          color={iconColor}
          strokeWidth={node.strokeWidth}
          sizeCss={sizeCss}
        />
      )}
    </div>
  );
};
