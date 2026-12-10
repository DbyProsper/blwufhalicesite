// The whole website is one JSON document of this shape.
// The admin edits a "draft" copy; "Publish" copies it to the live site.

export type ImageRef = { src: string; alt: string };

export type Link = { label: string; href: string };

export type Social = {
  id: string;
  platform: 'instagram' | 'kingschat' | 'whatsapp' | 'facebook' | 'youtube' | 'tiktok' | 'x' | 'email' | 'website';
  label: string;
  url: string;
};

export type Gathering = {
  id: string;
  name: string;
  day: number; // 0 = Sunday ... 6 = Saturday
  time: string; // "19:00"
  durationMins: number;
  venue: string;
  mapUrl: string;
  description: string;
  accent: 'teal' | 'gold' | 'violet' | 'magenta';
  hidden: boolean;
  /** A photo for one occurrence; it stops showing once the gathering on imageDate has ended. */
  image: ImageRef;
  imageDate: string;
};

export type Message = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  minister: string;
  scriptureRef: string;
  scriptureText: string;
  summary: string;
  mediaUrl: string; // YouTube / audio / KingsChat link
  image: ImageRef;
};

export type EventItem = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate: string;
  time: string;
  venue: string;
  description: string;
  image: ImageRef;
  link: string;
  linkLabel: string;
  featured: boolean;
  hidden: boolean;
  registration: EventRegistration;
};

export type EventRegistration = {
  enabled: boolean;
  capacity: number; // 0 = no limit
  closes: string; // YYYY-MM-DD, empty = the event date
  question: string; // optional extra question
  attendance: boolean; // allow attendance check-in on the day
};

export type Leader = {
  id: string;
  name: string;
  title: string; // e.g. Pastor / Coordinator
  group: 'pastor' | 'vice' | 'department' | 'other';
  department: string;
  photo: ImageRef;
  bio: string;
  contact: string;
  hidden: boolean;
};

export type VideoItem = {
  id: string;
  title: string;
  speaker: string;
  date: string;
  category: 'pastor-chris' | 'service' | 'music' | 'testimony' | 'other';
  src: string; // uploaded video file or YouTube link
  poster: ImageRef;
  description: string;
  downloadable: boolean;
  hidden: boolean;
};

export type Audience = 'everyone' | 'members' | 'technical' | 'singers' | 'ushers' | 'prayer' | 'outreach' | 'hospitality' | 'leaders';

export type Resource = {
  id: string;
  audience: Audience;
  category: string;
  title: string;
  url: string; // YouTube, uploaded file or any link
  description: string;
  hidden: boolean;
};

export type Ministry = {
  id: string;
  name: string;
  description: string;
  leader: string;
  contact: string;
  image: ImageRef;
  /** The department in the church register this team is, so its head shows here. */
  dept?: string;
};

export type Cell = {
  id: string;
  name: string;
  area: string; // residence / area it serves
  meets: string;
  leader: string;
  contact: string; // WhatsApp number or link
  leaderPhoto: ImageRef;
};

export type Settings = {
  siteName: string;
  shortName: string;
  tagline: string;
  description: string;
  logo: ImageRef;
  globalChurchMark: ImageRef;
  universityLogo: ImageRef;
  showUniversityLogo: boolean;
  zone: string;
  university: string;
  campus: string;
  timeZone: string;
  contact: {
    email: string;
    phone: string;
    whatsapp: string; // digits incl. country code, e.g. 27711234567
    whatsappMessage: string;
    address: string;
    mapEmbedUrl: string;
  };
  socials: Social[];
  nav: Link[];
  navCta: Link;
  footer: { note: string; copyright: string; affiliation: string };
  seo: { title: string; description: string; image: ImageRef };
  theme: {
    defaultMode: 'system' | 'dark' | 'light';
    allowToggle: boolean;
    heroBackground: 'css' | 'webgl';
    orbSpeed: number;
    orbIntensity: number;
    cursorGlow: boolean;
    showIntro: boolean;
    scrollProgress: boolean;
    pageTransitions: boolean;
    colors: { gold: string; teal: string; violet: string; magenta: string };
  };
  forms: {
    consentText: string;
    visitSuccess: string;
    prayerSuccess: string;
    contactSuccess: string;
  };
  announcement: { show: boolean; text: string; link: string };
  links: {
    rhapsodyUrl: string;
    rhapsodyReadUrl: string;
    rhapsodyLogo: ImageRef;
    pcdlUrl: string;
    pcdlLogo: ImageRef;
    youtubeUrl: string;
    youtubeChannel: string; // @handle or channel id
    kingschatLogo: ImageRef;
  };
  members: {
    enabled: boolean;
    consentText: string;
    welcomeText: string;
  };
};

export type BlockBase = { id: string; hidden?: boolean; anchor?: string };

export type HeroBlock = BlockBase & {
  type: 'hero';
  eyebrowMode: 'next' | 'custom' | 'none';
  eyebrow: string;
  heading: string; // use a new line for a line break
  highlight: string; // trailing word/char in gold
  text: string;
  primary: Link;
  secondary: Link;
  image: ImageRef;
  showCountdown: boolean;
  countdownVenueNote: string;
  marquee: string[];
  typewriter: boolean;
};

export type PageHeaderBlock = BlockBase & {
  type: 'pageHeader';
  eyebrow: string;
  heading: string;
  highlight: string;
  text: string;
  image: ImageRef;
};

export type GatheringsBlock = BlockBase & {
  type: 'gatherings';
  heading: string;
  intro: string;
  showAddAll: boolean;
  showVenue: boolean;
};

export type PillarsBlock = BlockBase & {
  type: 'pillars';
  eyebrow: string;
  heading: string;
  highlight: string;
  text: string;
  link: Link;
  items: { id: string; title: string; text: string }[];
};

export type MessageBlock = BlockBase & {
  type: 'message';
  eyebrow: string;
  primaryLabel: string;
  rhapsodyLabel: string;
  rhapsodyUrl: string;
};

export type MessageArchiveBlock = BlockBase & { type: 'messageArchive'; heading: string; intro: string; limit: number };

export type GalleryBlock = BlockBase & {
  type: 'gallery';
  heading: string;
  intro: string;
  layout: 'pinned' | 'swipe' | 'grid';
  images: { id: string; src: string; alt: string; caption: string; video: string }[];
};

export type EventsBlock = BlockBase & {
  type: 'events';
  heading: string;
  intro: string;
  show: 'upcoming' | 'all';
  limit: number;
};

export type NewHereBlock = BlockBase & {
  type: 'newHere';
  heading: string;
  highlight: string;
  steps: { id: string; title: string; text: string }[];
  showForm: boolean;
  formTitle: string;
  buttonLabel: string;
};

export type PrayerBlock = BlockBase & { type: 'prayer'; heading: string; text: string; buttonLabel: string };

export type MinistriesBlock = BlockBase & { type: 'ministries'; heading: string; intro: string };

export type CellsBlock = BlockBase & { type: 'cells'; heading: string; intro: string; searchPlaceholder: string };

export type RichTextBlock = BlockBase & {
  type: 'richText';
  eyebrow: string;
  heading: string;
  body: string; // simple markdown
  align: 'left' | 'center';
};

export type ImageTextBlock = BlockBase & {
  type: 'imageText';
  eyebrow: string;
  heading: string;
  body: string;
  image: ImageRef;
  imageSide: 'left' | 'right';
  link: Link;
};

export type CtaBlock = BlockBase & { type: 'cta'; heading: string; text: string; primary: Link; secondary: Link };

export type MarqueeBlock = BlockBase & { type: 'marquee'; words: string[]; style: 'serif' | 'bold'; reverse: boolean };

export type ScriptureBlock = BlockBase & { type: 'scripture'; text: string; reference: string; note: string };

export type RhapsodyBlock = BlockBase & { type: 'rhapsody'; heading: string; text: string; url: string; buttonLabel: string; image: ImageRef };

export type VideoBlock = BlockBase & { type: 'video'; heading: string; url: string; caption: string };

export type FaqBlock = BlockBase & { type: 'faq'; heading: string; items: { id: string; q: string; a: string }[] };

export type ContactBlock = BlockBase & { type: 'contact'; heading: string; text: string; showMap: boolean; showForm: boolean };

export type GiveBlock = BlockBase & { type: 'give'; heading: string; body: string; button: Link };

export type LeadersBlock = BlockBase & {
  type: 'leaders';
  eyebrow: string;
  heading: string;
  intro: string;
  layout: 'feature' | 'full'; // feature = pastor and vice; full = everyone, departments below
};

export type QuickLinksBlock = BlockBase & {
  type: 'quickLinks';
  heading: string;
  intro: string;
  showRhapsody: boolean;
  showPcdl: boolean;
  showYoutube: boolean;
};

export type VideoLibraryBlock = BlockBase & {
  type: 'videoLibrary';
  heading: string;
  intro: string;
  category: 'all' | VideoItem['category'];
  limit: number;
};

export type YoutubeChannelBlock = BlockBase & {
  type: 'youtubeChannel';
  heading: string;
  intro: string;
  channel: string;
  /** One channel per line: "Name | channel ID or @handle". Search stays inside these. */
  channels?: string;
  limit: number;
};

export type AttendBlock = BlockBase & { type: 'attend'; heading: string; text: string };

export type Block =
  | HeroBlock
  | PageHeaderBlock
  | GatheringsBlock
  | PillarsBlock
  | MessageBlock
  | MessageArchiveBlock
  | GalleryBlock
  | EventsBlock
  | NewHereBlock
  | PrayerBlock
  | MinistriesBlock
  | CellsBlock
  | RichTextBlock
  | ImageTextBlock
  | CtaBlock
  | MarqueeBlock
  | ScriptureBlock
  | RhapsodyBlock
  | VideoBlock
  | FaqBlock
  | ContactBlock
  | GiveBlock
  | LeadersBlock
  | QuickLinksBlock
  | VideoLibraryBlock
  | YoutubeChannelBlock
  | AttendBlock;

export type BlockType = Block['type'];

export type Page = {
  id: string;
  slug: string; // "" for the home page
  title: string;
  navLabel: string;
  seoTitle: string;
  seoDescription: string;
  hidden: boolean;
  blocks: Block[];
};

export type SiteContent = {
  version: 2;
  settings: Settings;
  gatherings: Gathering[];
  messages: Message[];
  events: EventItem[];
  ministries: Ministry[];
  cells: Cell[];
  leaders: Leader[];
  videos: VideoItem[];
  resources: Resource[];
  pages: Page[];
};

export type Submission = {
  id: string;
  created_at: string;
  kind: 'visit' | 'prayer' | 'contact';
  data: Record<string, string | boolean>;
  handled: boolean;
};

export type MediaItem = { path: string; url: string; size: number; created_at: string };

export type VersionMeta = { id: string; created_at: string; note: string | null; published_by: string | null };
