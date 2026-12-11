// What the admin can edit, field by field. The editor screens are generated from these lists,
// so adding a field here (and to types.ts) is all it takes to make it editable.

import type { Block, BlockType, Cell, EventItem, Gathering, Leader, Message, Ministry, Page, Resource, Social, VideoItem } from './types';
import { uid } from './util';

export type Option = { value: string | number; label: string };

type Base = { k: string; label: string; help?: string; placeholder?: string; /** Photos: the frame shape used by the crop & zoom tool. */ shape?: 'circle' | 'square' | 'card' | 'wide' | 'tall' };
export type Field =
  | (Base & { type: 'text' | 'url' | 'email' | 'tel' | 'date' | 'time' })
  | (Base & { type: 'textarea' | 'markdown'; rows?: number })
  | (Base & { type: 'number'; min?: number; max?: number; step?: number })
  | (Base & { type: 'toggle' })
  | (Base & { type: 'select'; options: Option[] })
  | (Base & { type: 'color' })
  | (Base & { type: 'image' }) // { src, alt }
  | (Base & { type: 'imageSrc' }) // plain src string
  | (Base & { type: 'video' }) // plain src string: uploaded video/file or a link
  | (Base & { type: 'link' }) // { label, href }
  | (Base & { type: 'strings' }) // string[]
  | (Base & { type: 'list'; item: Field[]; itemLabel: string; titleKey?: string; make: () => Record<string, unknown> })
  | (Base & { type: 'group'; fields: Field[]; collapsed?: boolean });

const DAY_OPTIONS: Option[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((l, i) => ({
  value: i,
  label: l,
}));
const ACCENTS: Option[] = [
  { value: 'teal', label: 'Teal' },
  { value: 'gold', label: 'Gold' },
  { value: 'violet', label: 'Violet' },
  { value: 'magenta', label: 'Magenta' },
];

const HEADING_HELP = 'Press Enter to start a new line.';

/* ---------- collections ---------- */

export const gatheringFields: Field[] = [
  { k: 'name', label: 'Name', type: 'text', placeholder: 'Friday Fellowship' },
  { k: 'day', label: 'Day', type: 'select', options: DAY_OPTIONS },
  { k: 'time', label: 'Start time', type: 'time' },
  { k: 'durationMins', label: 'Length (minutes)', type: 'number', min: 15, max: 240, step: 15, help: 'How long it runs, 4 hours at most. “Live now”, “On now” and the attendance register end when it does.' },
  { k: 'venue', label: 'Venue', type: 'text', placeholder: 'e.g. Lecture Hall B, Alice campus' },
  { k: 'mapUrl', label: 'Directions link (optional)', type: 'url', placeholder: 'https://maps.google.com/…' },
  { k: 'description', label: 'Short description', type: 'textarea', rows: 2 },
  { k: 'accent', label: 'Card colour', type: 'select', options: ACCENTS },
  { k: 'hidden', label: 'Hide this gathering', type: 'toggle', help: 'e.g. during exams or holidays.' },
  { k: 'image', label: 'Picture for this week (optional)', type: 'image', help: 'Shown on the gathering card until the gathering below ends, then it disappears.' },
  { k: 'imageDate', label: 'Show the picture until the gathering on', type: 'date', help: 'Leave empty to show it until the next time this gathering ends.' },
];

export const messageFields: Field[] = [
  { k: 'date', label: 'Sunday date', type: 'date' },
  { k: 'title', label: 'Message title', type: 'text', placeholder: 'e.g. Reigning in life' },
  { k: 'minister', label: 'Minister', type: 'text', placeholder: 'e.g. Pastor …' },
  { k: 'scriptureRef', label: 'Scripture reference', type: 'text', placeholder: 'Romans 5:17 (NKJV)' },
  { k: 'scriptureText', label: 'Scripture text', type: 'textarea', rows: 3 },
  { k: 'summary', label: 'Two-line summary', type: 'textarea', rows: 3 },
  {
    k: 'mediaUrl',
    label: 'Watch / listen link (optional)',
    type: 'url',
    help: 'YouTube, KingsChat, audio or Google Drive link. Leave empty to hide the button.',
  },
  { k: 'image', label: 'Photo', type: 'image' },
];

export const eventFields: Field[] = [
  { k: 'title', label: 'Event name', type: 'text' },
  { k: 'date', label: 'Date', type: 'date', help: 'Leave empty to show “Date TBA”.' },
  { k: 'endDate', label: 'End date (multi-day events)', type: 'date' },
  { k: 'time', label: 'Time', type: 'text', placeholder: 'e.g. 18:00 or 6 PM' },
  { k: 'venue', label: 'Venue', type: 'text' },
  { k: 'description', label: 'Description', type: 'textarea', rows: 3 },
  { k: 'image', label: 'Poster or photo', type: 'image' },
  { k: 'link', label: 'Registration / info link (optional)', type: 'url' },
  { k: 'linkLabel', label: 'Button text', type: 'text', placeholder: 'Register' },
  { k: 'featured', label: 'Feature this event (shown large)', type: 'toggle' },
  { k: 'hidden', label: 'Hide this event', type: 'toggle' },
  {
    k: 'registration',
    label: 'Registration on this site',
    type: 'group',
    fields: [
      { k: 'enabled', label: 'Let people register here', type: 'toggle', help: 'Registrations appear under Responses with analytics and a PDF.' },
      { k: 'capacity', label: 'Places (0 = no limit)', type: 'number', min: 0, max: 100000 },
      { k: 'closes', label: 'Registration closes on', type: 'date', help: 'Leave empty to close on the event date.' },
      { k: 'question', label: 'Extra question (optional)', type: 'text', placeholder: 'e.g. Which residence are you in?' },
      { k: 'attendance', label: 'Open the attendance register on the day', type: 'toggle' },
    ],
  },
];

export const ministryFields: Field[] = [
  { k: 'name', label: 'Team name', type: 'text' },
  { k: 'description', label: 'What this team does', type: 'textarea', rows: 3 },
  {
    k: 'dept',
    label: 'Department in the church register',
    type: 'select',
    help: 'Links this team to its head (chosen under Church → Leaders & departments): their photo and name show here, and join requests go to them.',
    options: [
      { value: '', label: 'Not linked' },
      { value: 'ushers', label: 'Ushers' },
      { value: 'technical', label: 'Technical team' },
      { value: 'singers', label: 'LoveWorld Singers' },
      { value: 'prayer', label: 'Prayer team' },
      { value: 'outreach', label: 'Outreach' },
      { value: 'hospitality', label: 'Hospitality' },
    ],
  },
  { k: 'leader', label: 'Leader (only if not linked above)', type: 'text' },
  { k: 'contact', label: 'WhatsApp number or link', type: 'text', help: 'e.g. 071 234 5678. Visitors get a “I want to join” button.' },
  { k: 'image', label: 'Photo (optional)', type: 'image', shape: 'card' },
];

export const cellFields: Field[] = [
  { k: 'name', label: 'Cell name', type: 'text' },
  { k: 'area', label: 'Residence / area', type: 'text' },
  { k: 'meets', label: 'When it meets', type: 'text', placeholder: 'e.g. Tuesdays · 7 PM' },
  { k: 'leader', label: 'Cell leader', type: 'text' },
  { k: 'leaderPhoto', label: 'Cell leader photo', type: 'image', shape: 'circle' },
  { k: 'contact', label: 'WhatsApp number or link', type: 'text' },
];

export const leaderFields: Field[] = [
  { k: 'name', label: 'Name', type: 'text' },
  { k: 'title', label: 'Title', type: 'text', placeholder: 'e.g. Pastor & Coordinator' },
  {
    k: 'group',
    label: 'Position',
    type: 'select',
    options: [
      { value: 'pastor', label: 'Pastor / Coordinator (shown on the homepage)' },
      { value: 'vice', label: 'Vice Coordinator' },
      { value: 'department', label: 'Department leader' },
      { value: 'other', label: 'Other leader' },
    ],
  },
  { k: 'department', label: 'Department (for department leaders)', type: 'text', placeholder: 'e.g. Technical' },
  { k: 'photo', label: 'Photo', type: 'image', shape: 'circle' },
  { k: 'bio', label: 'A line about them (optional)', type: 'textarea', rows: 2 },
  { k: 'contact', label: 'WhatsApp number (optional)', type: 'text' },
  { k: 'hidden', label: 'Hide', type: 'toggle' },
];

export const videoFields: Field[] = [
  { k: 'title', label: 'Title', type: 'text' },
  { k: 'speaker', label: 'Speaker', type: 'text', placeholder: 'e.g. Pastor Chris' },
  { k: 'date', label: 'Date', type: 'date' },
  {
    k: 'category',
    label: 'Category',
    type: 'select',
    options: [
      { value: 'pastor-chris', label: 'Pastor Chris' },
      { value: 'service', label: 'Our services' },
      { value: 'music', label: 'Music' },
      { value: 'testimony', label: 'Testimonies' },
      { value: 'other', label: 'Other' },
    ],
  },
  { k: 'src', label: 'Video', type: 'video', help: 'Upload a video (up to 50 MB) or paste a YouTube link.' },
  { k: 'poster', label: 'Cover picture (optional)', type: 'image' },
  { k: 'description', label: 'Description', type: 'textarea', rows: 2 },
  { k: 'downloadable', label: 'Signed-in members may download it', type: 'toggle' },
  { k: 'hidden', label: 'Hide', type: 'toggle' },
];

export const AUDIENCES: Option[] = [
  { value: 'everyone', label: 'Everyone (public)' },
  { value: 'members', label: 'Signed-in members' },
  { value: 'technical', label: 'Technical team' },
  { value: 'singers', label: 'LoveWorld Singers' },
  { value: 'ushers', label: 'Ushers' },
  { value: 'prayer', label: 'Prayer team' },
  { value: 'outreach', label: 'Outreach' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'leaders', label: 'Leaders' },
];

export const resourceFields: Field[] = [
  { k: 'title', label: 'Title', type: 'text' },
  { k: 'audience', label: 'Who it is for', type: 'select', options: AUDIENCES },
  { k: 'category', label: 'Category', type: 'text', placeholder: 'e.g. Sound engineering, Music, Lyrics, Message' },
  { k: 'url', label: 'File or link', type: 'video', help: 'Paste a YouTube or any link, or upload a video, picture or file.' },
  { k: 'description', label: 'Description', type: 'textarea', rows: 2 },
  { k: 'hidden', label: 'Hide', type: 'toggle' },
];

export const socialFields: Field[] = [
  {
    k: 'platform',
    label: 'Platform',
    type: 'select',
    options: [
      { value: 'instagram', label: 'Instagram' },
      { value: 'kingschat', label: 'KingsChat' },
      { value: 'whatsapp', label: 'WhatsApp (channel or group)' },
      { value: 'facebook', label: 'Facebook' },
      { value: 'youtube', label: 'YouTube' },
      { value: 'tiktok', label: 'TikTok' },
      { value: 'x', label: 'X (Twitter)' },
      { value: 'email', label: 'Email' },
      { value: 'website', label: 'Website' },
    ],
  },
  { k: 'label', label: 'Handle or label', type: 'text', placeholder: '@blw_forthare_alice' },
  { k: 'url', label: 'Link', type: 'url', help: 'Leave empty to hide it.' },
];

export const newGathering = (): Gathering => ({
  image: { src: '', alt: '' },
  imageDate: '',
  id: uid('g'),
  name: 'New gathering',
  day: 5,
  time: '19:00',
  durationMins: 120,
  venue: '',
  mapUrl: '',
  description: '',
  accent: 'teal',
  hidden: false,
});

export const newMessage = (date: string): Message => ({
  id: uid('m'),
  title: '',
  date,
  minister: '',
  scriptureRef: '',
  scriptureText: '',
  summary: '',
  mediaUrl: '',
  image: { src: '', alt: '' },
});

export const newEvent = (): EventItem => ({
  id: uid('e'),
  title: 'New event',
  date: '',
  endDate: '',
  time: '',
  venue: '',
  description: '',
  image: { src: '', alt: '' },
  link: '',
  linkLabel: 'Register',
  featured: false,
  hidden: false,
  registration: { enabled: true, capacity: 0, closes: '', question: '', attendance: true },
});

export const newMinistry = (): Ministry => ({ id: uid('min'), name: 'New team', description: '', leader: '', contact: '', image: { src: '', alt: '' } });
export const newCell = (): Cell => ({ id: uid('cell'), name: 'New cell', area: '', meets: '', leader: '', contact: '', leaderPhoto: { src: '', alt: '' } });
export const newLeader = (): Leader => ({ id: uid('ld'), name: '', title: '', group: 'department', department: '', photo: { src: '', alt: '' }, bio: '', contact: '', hidden: false });
export const newVideo = (): VideoItem => ({ id: uid('v'), title: 'New video', speaker: '', date: '', category: 'pastor-chris', src: '', poster: { src: '', alt: '' }, description: '', downloadable: true, hidden: false });
export const newResource = (): Resource => ({ id: uid('r'), audience: 'technical', category: '', title: 'New resource', url: '', description: '', hidden: false });
export const newSocial = (): Social => ({ id: uid('s'), platform: 'instagram', label: '', url: '' });

/* ---------- site settings ---------- */

export const settingsGroups: { id: string; title: string; help?: string; fields: Field[] }[] = [
  {
    id: 'identity',
    title: 'Name, logo & identity',
    fields: [
      { k: 'siteName', label: 'Full name', type: 'text' },
      { k: 'shortName', label: 'Short name (header)', type: 'text' },
      { k: 'tagline', label: 'Tagline', type: 'text' },
      { k: 'description', label: 'One-sentence description', type: 'textarea', rows: 2 },
      { k: 'logo', label: 'Logo / crest', type: 'image' },
      { k: 'globalChurchMark', label: 'BLW global mark (footer)', type: 'image' },
      { k: 'universityLogo', label: 'University logo (footer)', type: 'image' },
      { k: 'showUniversityLogo', label: 'Show the university logo', type: 'toggle' },
      { k: 'zone', label: 'Zone', type: 'text' },
      { k: 'university', label: 'University', type: 'text' },
      { k: 'campus', label: 'Campus', type: 'text', help: 'Shown when a gathering has no venue yet.' },
      { k: 'timeZone', label: 'Time zone', type: 'text', help: 'Leave as Africa/Johannesburg.' },
    ],
  },
  {
    id: 'contact',
    title: 'Contact details',
    fields: [
      {
        k: 'contact',
        label: '',
        type: 'group',
        fields: [
          { k: 'whatsapp', label: 'WhatsApp number', type: 'tel', placeholder: '071 234 5678', help: 'Powers every “Message us on WhatsApp” button.' },
          { k: 'whatsappMessage', label: 'WhatsApp starter message', type: 'textarea', rows: 2 },
          { k: 'email', label: 'Email', type: 'email' },
          { k: 'phone', label: 'Phone', type: 'tel' },
          { k: 'address', label: 'Where to find you', type: 'text' },
          {
            k: 'mapEmbedUrl',
            label: 'Map embed link',
            type: 'url',
            help: 'Google Maps → Share → Embed a map → copy the src="…" link.',
          },
        ],
      },
    ],
  },
  {
    id: 'socials',
    title: 'Social handles',
    fields: [{ k: 'socials', label: 'Accounts', type: 'list', item: socialFields, itemLabel: 'account', titleKey: 'label', make: newSocial }],
  },
  {
    id: 'menu',
    title: 'Menu',
    help: 'The links in the header and footer. Link to a page with /page-address, e.g. /about.',
    fields: [
      {
        k: 'nav',
        label: 'Menu links',
        type: 'list',
        item: [
          { k: 'label', label: 'Text', type: 'text' },
          { k: 'href', label: 'Link', type: 'text', placeholder: '/about' },
        ],
        itemLabel: 'link',
        titleKey: 'label',
        make: () => ({ label: 'New link', href: '/' }),
      },
      { k: 'navCta', label: 'Header button', type: 'link' },
    ],
  },
  {
    id: 'announcement',
    title: 'Announcement bar',
    help: 'A thin strip across the top of every page — great for special services.',
    fields: [
      {
        k: 'announcement',
        label: '',
        type: 'group',
        fields: [
          { k: 'show', label: 'Show the announcement bar', type: 'toggle' },
          { k: 'text', label: 'Text', type: 'text', placeholder: 'Special service this Friday — bring a friend!' },
          { k: 'link', label: 'Link (optional)', type: 'text', placeholder: '/events' },
        ],
      },
    ],
  },
  {
    id: 'footer',
    title: 'Footer',
    fields: [
      {
        k: 'footer',
        label: '',
        type: 'group',
        fields: [
          { k: 'note', label: 'Footer note', type: 'textarea', rows: 2 },
          { k: 'copyright', label: 'Copyright line', type: 'text' },
          { k: 'affiliation', label: 'Affiliation line', type: 'text' },
        ],
      },
    ],
  },
  {
    id: 'seo',
    title: 'Search & sharing',
    help: 'How the site appears on Google and when the link is shared on WhatsApp.',
    fields: [
      {
        k: 'seo',
        label: '',
        type: 'group',
        fields: [
          { k: 'title', label: 'Title', type: 'text' },
          { k: 'description', label: 'Description', type: 'textarea', rows: 3 },
          { k: 'image', label: 'Share image', type: 'image' },
        ],
      },
    ],
  },
  {
    id: 'theme',
    title: 'Theme & motion',
    fields: [
      {
        k: 'theme',
        label: '',
        type: 'group',
        fields: [
          {
            k: 'defaultMode',
            label: 'Default look',
            type: 'select',
            options: [
              { value: 'dark', label: 'Dark (Midnight Glow)' },
              { value: 'light', label: 'Light (Daybreak)' },
              { value: 'system', label: 'Match the visitor’s phone' },
            ],
          },
          { k: 'allowToggle', label: 'Let visitors switch light / dark', type: 'toggle' },
          {
            k: 'heroBackground',
            label: 'Home hero background',
            type: 'select',
            options: [
              { value: 'css', label: 'Soft orbs (lightest)' },
              { value: 'webgl', label: 'Glowing shader orbs (WebGL)' },
            ],
          },
          { k: 'orbSpeed', label: 'Orb speed', type: 'number', min: 0.2, max: 3, step: 0.1, help: '1 is normal. Higher is faster.' },
          { k: 'orbIntensity', label: 'Orb brightness', type: 'number', min: 0, max: 2, step: 0.1, help: '0 turns them off.' },
          { k: 'cursorGlow', label: 'Glow that follows the mouse', type: 'toggle' },
          { k: 'showIntro', label: 'Crest intro on first visit', type: 'toggle' },
          { k: 'scrollProgress', label: 'Scroll progress bar', type: 'toggle' },
          { k: 'pageTransitions', label: 'Page fade transitions', type: 'toggle' },
          {
            k: 'colors',
            label: 'Brand colours',
            type: 'group',
            fields: [
              { k: 'gold', label: 'Gold (buttons)', type: 'color' },
              { k: 'teal', label: 'Teal', type: 'color' },
              { k: 'violet', label: 'Violet', type: 'color' },
              { k: 'magenta', label: 'Magenta', type: 'color' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'links',
    title: 'Rhapsody, PCDL, YouTube & KingsChat',
    help: 'Links and logos for the homepage buttons. Upload the official logos here.',
    fields: [
      {
        k: 'links',
        label: '',
        type: 'group',
        fields: [
          { k: 'rhapsodyUrl', label: 'Rhapsody of Realities link', type: 'url' },
          { k: 'rhapsodyReadUrl', label: 'Read Rhapsody online link', type: 'url', help: 'Opened inside the site where the Rhapsody site allows it.' },
          { k: 'rhapsodyLogo', label: 'Rhapsody logo', type: 'image' },
          { k: 'pcdlUrl', label: 'Pastor Chris Digital Library link', type: 'url' },
          { k: 'pcdlLogo', label: 'PCDL logo', type: 'image' },
          { k: 'youtubeUrl', label: 'YouTube channel link', type: 'url' },
          { k: 'youtubeChannel', label: 'YouTube channel ID or @handle (for the video list)', type: 'text' },
          { k: 'kingschatLogo', label: 'KingsChat logo', type: 'image' },
        ],
      },
    ],
  },
  {
    id: 'members',
    title: 'Member accounts',
    fields: [
      {
        k: 'members',
        label: '',
        type: 'group',
        fields: [
          { k: 'enabled', label: 'Let people create accounts', type: 'toggle' },
          { k: 'consentText', label: 'Consent text shown when they save their details', type: 'textarea', rows: 3 },
          { k: 'welcomeText', label: 'Welcome message after sign-up', type: 'textarea', rows: 2 },
        ],
      },
    ],
  },
  {
    id: 'forms',
    title: 'Form messages',
    fields: [
      {
        k: 'forms',
        label: '',
        type: 'group',
        fields: [
          { k: 'consentText', label: 'Consent text (POPIA)', type: 'textarea', rows: 3 },
          { k: 'visitSuccess', label: 'After “Save me a seat”', type: 'textarea', rows: 2 },
          { k: 'prayerSuccess', label: 'After a prayer request', type: 'textarea', rows: 2 },
          { k: 'contactSuccess', label: 'After a contact message', type: 'textarea', rows: 2 },
        ],
      },
    ],
  },
];

/* ---------- pages & sections ---------- */

export const pageFields: Field[] = [
  { k: 'title', label: 'Page title', type: 'text' },
  { k: 'slug', label: 'Address', type: 'text', help: 'Lowercase words and dashes only, e.g. youth-week → yoursite/youth-week.' },
  { k: 'navLabel', label: 'Name in menus', type: 'text' },
  { k: 'seoTitle', label: 'Search title (optional)', type: 'text' },
  { k: 'seoDescription', label: 'Search description (optional)', type: 'textarea', rows: 2 },
  { k: 'hidden', label: 'Hide this page from visitors', type: 'toggle', help: 'Hidden pages can still be previewed here.' },
];

const steps = (label: string): Field => ({
  k: 'steps',
  label,
  type: 'list',
  item: [
    { k: 'title', label: 'Title', type: 'text' },
    { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
  ],
  itemLabel: 'step',
  titleKey: 'title',
  make: () => ({ id: uid('s'), title: 'New step', text: '' }),
});

type BlockInfo = { label: string; description: string; fields: Field[]; make: () => Block };

const anchor: Field = { k: 'anchor', label: 'Anchor (optional)', type: 'text', help: 'Lets you link straight to this section with #anchor.' };

export const BLOCKS: Record<BlockType, BlockInfo> = {
  hero: {
    label: 'Hero',
    description: 'Big welcome with photo, buttons, countdown and scrolling words.',
    fields: [
      {
        k: 'eyebrowMode',
        label: 'Small pill above the heading',
        type: 'select',
        options: [
          { value: 'next', label: 'Next gathering (automatic)' },
          { value: 'custom', label: 'My own text' },
          { value: 'none', label: 'None' },
        ],
      },
      { k: 'eyebrow', label: 'Pill text (when “My own text”)', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'highlight', label: 'Gold ending', type: 'text', help: 'Shown in gold after the heading, e.g. “.” or “Sit with us.”' },
      { k: 'text', label: 'Intro text', type: 'textarea', rows: 3 },
      { k: 'primary', label: 'Main button', type: 'link' },
      { k: 'secondary', label: 'Second button', type: 'link' },
      { k: 'image', label: 'Photo', type: 'image' },
      { k: 'showCountdown', label: 'Show countdown to the next gathering', type: 'toggle' },
      { k: 'countdownVenueNote', label: 'Countdown place note', type: 'text', help: 'Shown when a gathering has no venue.' },
      { k: 'marquee', label: 'Scrolling words', type: 'strings', help: 'One per line.' },
      { k: 'typewriter', label: 'Type the heading out letter by letter, again and again', type: 'toggle' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'hero',
      eyebrowMode: 'next',
      eyebrow: '',
      heading: 'Your home\non campus',
      highlight: '.',
      text: '',
      primary: { label: 'Plan your first visit →', href: '/new-here' },
      secondary: { label: '', href: '' },
      image: { src: '', alt: '' },
      showCountdown: true,
      countdownVenueNote: '',
      marquee: [],
      typewriter: true,
    }),
  },
  pageHeader: {
    label: 'Page header',
    description: 'Title at the top of a page, with optional wide photo.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'highlight', label: 'Gold ending', type: 'text' },
      { k: 'text', label: 'Intro text', type: 'textarea', rows: 3 },
      { k: 'image', label: 'Wide photo (optional)', type: 'image' },
    ],
    make: () => ({ id: uid('b'), type: 'pageHeader', eyebrow: '', heading: 'New page', highlight: '.', text: '', image: { src: '', alt: '' } }),
  },
  gatherings: {
    label: 'Weekly gatherings',
    description: 'Cards for every gathering with “Next up”, venues and add-to-calendar.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      { k: 'showAddAll', label: 'Show “Add all to calendar”', type: 'toggle' },
      { k: 'showVenue', label: 'Show venues', type: 'toggle', help: 'Edit the gatherings themselves under Gatherings.' },
    ],
    make: () => ({ id: uid('b'), type: 'gatherings', heading: 'This week on campus', intro: '', showAddAll: true, showVenue: true }),
  },
  pillars: {
    label: 'What we’re about',
    description: 'Heading with a numbered list of values.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'highlight', label: 'Gold ending', type: 'text' },
      { k: 'text', label: 'Text', type: 'textarea', rows: 3 },
      { k: 'link', label: 'Link', type: 'link' },
      {
        k: 'items',
        label: 'Points',
        type: 'list',
        item: [
          { k: 'title', label: 'Title', type: 'text' },
          { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
        ],
        itemLabel: 'point',
        titleKey: 'title',
        make: () => ({ id: uid('p'), title: 'New point', text: '' }),
      },
    ],
    make: () => ({ id: uid('b'), type: 'pillars', eyebrow: '', heading: 'What we’re about', highlight: '.', text: '', link: { label: '', href: '' }, items: [] }),
  },
  message: {
    label: 'Sunday’s message',
    description: 'The newest Sunday message with scripture and links. Update it under Sunday message.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'primaryLabel', label: 'Watch / listen button text', type: 'text' },
      { k: 'rhapsodyLabel', label: 'Rhapsody button text', type: 'text' },
      { k: 'rhapsodyUrl', label: 'Rhapsody link', type: 'url' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'message',
      eyebrow: "From Sunday's message",
      primaryLabel: 'Listen to the message',
      rhapsodyLabel: "Today's Rhapsody of Realities",
      rhapsodyUrl: 'https://rhapsodyofrealities.org',
    }),
  },
  messageArchive: {
    label: 'Past messages',
    description: 'A grid of earlier Sunday messages.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      { k: 'limit', label: 'How many to show', type: 'number', min: 1, max: 100 },
    ],
    make: () => ({ id: uid('b'), type: 'messageArchive', heading: 'Past messages', intro: '', limit: 12 }),
  },
  gallery: {
    label: 'Photo & video gallery',
    description: 'Photos and videos that slide sideways as you scroll, a swipe row or a grid.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      {
        k: 'layout',
        label: 'Layout',
        type: 'select',
        options: [
          { value: 'pinned', label: 'Slides sideways on scroll' },
          { value: 'swipe', label: 'Swipe row' },
          { value: 'grid', label: 'Grid' },
        ],
      },
      {
        k: 'images',
        label: 'Photos',
        type: 'list',
        item: [
          { k: 'src', label: 'Photo', type: 'imageSrc' },
          { k: 'alt', label: 'Describe the photo', type: 'text', help: 'For screen readers and Google.' },
          { k: 'caption', label: 'Caption (optional)', type: 'text' },
          { k: 'video', label: 'Video instead (optional)', type: 'video', help: 'Plays muted; visitors tap to hear it. The photo is used as its cover.' },
        ],
        itemLabel: 'photo or video',
        titleKey: 'caption',
        make: () => ({ id: uid('img'), src: '', alt: '', caption: '', video: '' }),
      },
    ],
    make: () => ({ id: uid('b'), type: 'gallery', heading: 'Photos', intro: '', layout: 'grid', images: [] }),
  },
  events: {
    label: 'Events',
    description: 'Upcoming or all events. Add events under Events.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      {
        k: 'show',
        label: 'Show',
        type: 'select',
        options: [
          { value: 'upcoming', label: 'Upcoming only' },
          { value: 'all', label: 'All events' },
        ],
      },
      { k: 'limit', label: 'How many', type: 'number', min: 1, max: 100 },
    ],
    make: () => ({ id: uid('b'), type: 'events', heading: 'Coming up', intro: '', show: 'upcoming', limit: 3 }),
  },
  newHere: {
    label: 'New here? (visit form)',
    description: 'Three easy steps plus the “Save me a seat” form.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'highlight', label: 'Gold ending', type: 'text' },
      steps('Steps'),
      { k: 'showForm', label: 'Show the form', type: 'toggle' },
      { k: 'formTitle', label: 'Form title', type: 'text' },
      { k: 'buttonLabel', label: 'Button text', type: 'text' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'newHere',
      heading: 'New here?',
      highlight: 'Sit with us.',
      steps: [],
      showForm: true,
      formTitle: 'Save me a seat',
      buttonLabel: 'Save me a seat',
    }),
  },
  prayer: {
    label: 'Prayer request form',
    description: 'A private prayer request form.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
      { k: 'buttonLabel', label: 'Button text', type: 'text' },
    ],
    make: () => ({ id: uid('b'), type: 'prayer', heading: 'Can we pray for you?', text: '', buttonLabel: 'Send prayer request' }),
  },
  ministries: {
    label: 'Ministry teams',
    description: 'Cards for every team. Edit teams under Ministries & cells.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
    ],
    make: () => ({ id: uid('b'), type: 'ministries', heading: 'Ministry teams', intro: '' }),
  },
  cells: {
    label: 'Cell finder',
    description: 'Searchable list of cells by residence.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      { k: 'searchPlaceholder', label: 'Search box hint', type: 'text' },
    ],
    make: () => ({ id: uid('b'), type: 'cells', heading: 'Find a cell near your res', intro: '', searchPlaceholder: 'Search by residence or area…' }),
  },
  richText: {
    label: 'Text',
    description: 'A heading and paragraphs.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'body', label: 'Text', type: 'markdown', rows: 8 },
      {
        k: 'align',
        label: 'Alignment',
        type: 'select',
        options: [
          { value: 'left', label: 'Left' },
          { value: 'center', label: 'Centre' },
        ],
      },
    ],
    make: () => ({ id: uid('b'), type: 'richText', eyebrow: '', heading: 'Heading', body: '', align: 'left' }),
  },
  imageText: {
    label: 'Photo + text',
    description: 'Text beside a photo.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'body', label: 'Text', type: 'markdown', rows: 6 },
      { k: 'image', label: 'Photo', type: 'image' },
      {
        k: 'imageSide',
        label: 'Photo side',
        type: 'select',
        options: [
          { value: 'right', label: 'Right' },
          { value: 'left', label: 'Left' },
        ],
      },
      { k: 'link', label: 'Button (optional)', type: 'link' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'imageText',
      eyebrow: '',
      heading: 'Heading',
      body: '',
      image: { src: '', alt: '' },
      imageSide: 'right',
      link: { label: '', href: '' },
    }),
  },
  cta: {
    label: 'Call to action',
    description: 'A big glowing panel with buttons.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'textarea', rows: 2, help: HEADING_HELP },
      { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
      { k: 'primary', label: 'Main button', type: 'link' },
      { k: 'secondary', label: 'Second button', type: 'link' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'cta',
      heading: 'Come and see.',
      text: '',
      primary: { label: 'Plan your first visit', href: '/new-here' },
      secondary: { label: '', href: '' },
    }),
  },
  marquee: {
    label: 'Scrolling words',
    description: 'A band of words that drifts across the screen.',
    fields: [
      { k: 'words', label: 'Words', type: 'strings', help: 'One per line.' },
      {
        k: 'style',
        label: 'Style',
        type: 'select',
        options: [
          { value: 'bold', label: 'Bold' },
          { value: 'serif', label: 'Italic serif' },
        ],
      },
      { k: 'reverse', label: 'Scroll the other way', type: 'toggle' },
    ],
    make: () => ({ id: uid('b'), type: 'marquee', words: ['PRAYER', 'WORSHIP', 'THE WORD'], style: 'bold', reverse: false }),
  },
  scripture: {
    label: 'Scripture',
    description: 'A large verse.',
    fields: [
      { k: 'text', label: 'Verse', type: 'textarea', rows: 3 },
      { k: 'reference', label: 'Reference', type: 'text', placeholder: '2 Corinthians 5:17 (NKJV)' },
      { k: 'note', label: 'Note under it (optional)', type: 'text' },
    ],
    make: () => ({ id: uid('b'), type: 'scripture', text: '', reference: '', note: '' }),
  },
  rhapsody: {
    label: 'Rhapsody of Realities',
    description: 'A card linking to the daily devotional.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
      { k: 'url', label: 'Link', type: 'url' },
      { k: 'buttonLabel', label: 'Button text', type: 'text' },
      { k: 'image', label: 'Image (optional)', type: 'image' },
    ],
    make: () => ({
      id: uid('b'),
      type: 'rhapsody',
      heading: 'Rhapsody of Realities',
      text: '',
      url: 'https://rhapsodyofrealities.org',
      buttonLabel: "Read today's devotional",
      image: { src: '', alt: '' },
    }),
  },
  video: {
    label: 'Video',
    description: 'A YouTube video.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'url', label: 'YouTube link', type: 'url' },
      { k: 'caption', label: 'Caption', type: 'text' },
    ],
    make: () => ({ id: uid('b'), type: 'video', heading: '', url: '', caption: '' }),
  },
  faq: {
    label: 'Questions & answers',
    description: 'Questions that open to show the answer.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      {
        k: 'items',
        label: 'Questions',
        type: 'list',
        item: [
          { k: 'q', label: 'Question', type: 'text' },
          { k: 'a', label: 'Answer', type: 'textarea', rows: 3 },
        ],
        itemLabel: 'question',
        titleKey: 'q',
        make: () => ({ id: uid('q'), q: 'New question', a: '' }),
      },
    ],
    make: () => ({ id: uid('b'), type: 'faq', heading: 'Questions people ask', items: [] }),
  },
  contact: {
    label: 'Contact & map',
    description: 'Contact details, socials, map and a contact form. Details come from Site settings.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
      { k: 'showMap', label: 'Show the map', type: 'toggle' },
      { k: 'showForm', label: 'Show the contact form', type: 'toggle' },
    ],
    make: () => ({ id: uid('b'), type: 'contact', heading: 'Find us', text: '', showMap: true, showForm: true }),
  },
  give: {
    label: 'Giving / partnership',
    description: 'Giving details and a button.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'body', label: 'Details', type: 'markdown', rows: 6 },
      { k: 'button', label: 'Button', type: 'link' },
    ],
    make: () => ({ id: uid('b'), type: 'give', heading: 'How to give', body: '', button: { label: '', href: '' } }),
  },
  leaders: {
    label: 'Leaders',
    description: 'The Pastor / Coordinator (and vice), or everyone with department leaders below. Edit people under Leaders.',
    fields: [
      { k: 'eyebrow', label: 'Small label', type: 'text' },
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      {
        k: 'layout',
        label: 'Show',
        type: 'select',
        options: [
          { value: 'feature', label: 'The Pastor / Coordinator (homepage)' },
          { value: 'full', label: 'Pastor, vice and every department leader' },
        ],
      },
    ],
    make: () => ({ id: uid('b'), type: 'leaders', eyebrow: 'Leadership', heading: 'Our leaders', intro: '', layout: 'full' }),
  },
  quickLinks: {
    label: 'Rhapsody, PCDL & YouTube',
    description: 'Logo buttons for Rhapsody of Realities, the Pastor Chris Digital Library and YouTube. Links and logos are in Site settings.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      { k: 'showRhapsody', label: 'Show Rhapsody of Realities', type: 'toggle' },
      { k: 'showPcdl', label: 'Show PCDL', type: 'toggle' },
      { k: 'showYoutube', label: 'Show YouTube', type: 'toggle' },
    ],
    make: () => ({ id: uid('b'), type: 'quickLinks', heading: 'The Word, every day', intro: '', showRhapsody: true, showPcdl: true, showYoutube: true }),
  },
  videoLibrary: {
    label: 'Video library',
    description: 'Videos you uploaded under Videos, with save and download for members.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      {
        k: 'category',
        label: 'Which videos',
        type: 'select',
        options: [
          { value: 'all', label: 'All' },
          { value: 'pastor-chris', label: 'Pastor Chris' },
          { value: 'service', label: 'Our services' },
          { value: 'music', label: 'Music' },
          { value: 'testimony', label: 'Testimonies' },
          { value: 'other', label: 'Other' },
        ],
      },
      { k: 'limit', label: 'How many', type: 'number', min: 1, max: 100 },
    ],
    make: () => ({ id: uid('b'), type: 'videoLibrary', heading: 'Videos', intro: '', category: 'all', limit: 12 }),
  },
  youtubeChannel: {
    label: 'YouTube channel',
    description: 'The latest videos from a YouTube channel, playable here.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'intro', label: 'Intro', type: 'textarea', rows: 2 },
      { k: 'channel', label: 'Main channel ID or @handle', type: 'text', help: 'e.g. @WatchPastorChris. Used when the list below is empty.' },
      {
        k: 'channels',
        label: 'Channels (one per line: Name | channel ID or @handle)',
        type: 'textarea',
        rows: 4,
        help: 'Each becomes a tab, and searches only look inside these channels.',
      },
      { k: 'limit', label: 'How many', type: 'number', min: 1, max: 30 },
    ],
    make: () => ({
      id: uid('b'),
      type: 'youtubeChannel',
      heading: 'Watch Pastor Chris',
      intro: '',
      anchor: 'watch',
      channel: 'UCOGnLDJABiBR8RDNbXbRqgA',
      channels: 'Pastor Chris | UCOGnLDJABiBR8RDNbXbRqgA\nLoveWorld Singers | UCxBPQlR1pCiIPfD579J-WqQ',
      limit: 24,
    }),
  },
  attend: {
    label: 'Attendance register',
    description: 'Lets people mark themselves present at a gathering that is on now.',
    fields: [
      { k: 'heading', label: 'Heading', type: 'text' },
      { k: 'text', label: 'Text', type: 'textarea', rows: 2 },
    ],
    make: () => ({ id: uid('b'), type: 'attend', heading: 'You’re here!', text: '' }),
  },
};

export function blockFields(type: BlockType): Field[] {
  return [...(BLOCKS[type]?.fields ?? []), anchor];
}

export function blockSummary(b: Block): string {
  const r = b as unknown as Record<string, unknown>;
  const pick = ['heading', 'text', 'reference', 'eyebrow'].map((k) => r[k]).find((v) => typeof v === 'string' && v.trim());
  if (b.type === 'marquee') return b.words.join(' · ');
  return typeof pick === 'string' ? pick.replace(/\n/g, ' ') : '';
}

export function newPage(title: string, slug: string): Page {
  return {
    id: uid('page'),
    slug,
    title,
    navLabel: title,
    seoTitle: '',
    seoDescription: '',
    hidden: false,
    blocks: [{ ...(BLOCKS.pageHeader.make() as Block), heading: title } as Block],
  };
}
