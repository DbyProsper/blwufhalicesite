// Sections and pages added with member accounts (content version 2).
// Used by the starter content and to upgrade content that was saved before they existed.

import type { Block, Page, Resource } from './types';

const img = (src: string, alt: string) => ({ src, alt });

export const HOME_LINKS: Block = {
  id: 'home-links',
  type: 'quickLinks',
  heading: 'The Word, every day',
  intro: 'Read today’s Rhapsody of Realities, watch messages on the Pastor Chris Digital Library and catch Pastor Chris on YouTube.',
  showRhapsody: true,
  showPcdl: true,
  showYoutube: true,
};

export const HOME_LEADERS: Block = {
  id: 'home-leaders',
  type: 'leaders',
  eyebrow: 'Our leadership',
  heading: 'Meet our Pastor',
  intro: '',
  layout: 'feature',
};

export const ABOUT_LEADERS: Block = {
  id: 'about-leaders',
  type: 'leaders',
  eyebrow: 'Leadership',
  heading: 'The people who lead us',
  intro: 'Our pastor and coordinator, vice coordinator and the leaders of each department.',
  layout: 'full',
};

export const MEDIA_VIDEOS: Block = {
  id: 'media-videos',
  type: 'videoLibrary',
  heading: 'Videos',
  intro: 'Messages from Pastor Chris and our services. Tap the heart to save one for later.',
  category: 'all',
  limit: 24,
};

export const MEDIA_YOUTUBE: Block = {
  id: 'media-youtube',
  type: 'youtubeChannel',
  heading: 'Watch Pastor Chris',
  intro: 'The latest from Pastor Chris on YouTube.',
  channel: 'UCOGnLDJABiBR8RDNbXbRqgA',
  limit: 12,
};

const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

export const SEED_RESOURCES: Resource[] = [
  { id: 'r-sound-1', audience: 'technical', category: 'Sound engineering', title: 'Church sound mixing for beginners', url: yt('church sound mixing for beginners'), description: 'Gain staging, EQ and getting a clean vocal mix.', hidden: false },
  { id: 'r-sound-2', audience: 'technical', category: 'Sound engineering', title: 'Mixing live worship vocals and band', url: yt('mixing live worship vocals church'), description: 'Balancing the worship team so the congregation can sing along.', hidden: false },
  { id: 'r-sound-3', audience: 'technical', category: 'Sound engineering', title: 'Stopping feedback and setting monitors', url: yt('how to stop microphone feedback church monitors'), description: 'Ringing out monitors and mic placement.', hidden: false },
  { id: 'r-cam-1', audience: 'technical', category: 'Camera & photography', title: 'Filming a large audience on an iPhone', url: yt('iphone filming tips large crowd event'), description: 'Stable shots, exposure lock and framing a full hall.', hidden: false },
  { id: 'r-cam-2', audience: 'technical', category: 'Camera & photography', title: 'Church photography in low light', url: yt('church event photography low light iphone'), description: 'Getting sharp worship photos without flash.', hidden: false },
  { id: 'r-cam-3', audience: 'technical', category: 'Camera & photography', title: 'iPhone cinematic and pro settings', url: yt('iphone camera settings for video beginners'), description: 'Frame rates, resolution and audio for service recordings.', hidden: false },
  { id: 'r-sing-1', audience: 'singers', category: 'Music', title: 'LoveWorld Music videos', url: 'https://loveworldmusic.org/videos', description: 'Official LoveWorld music videos to learn and practise.', hidden: false },
  { id: 'r-sing-2', audience: 'singers', category: 'Lyrics', title: 'LoveWorld Lyrics', url: 'https://loveworldlyrics.com/', description: 'Official lyrics for LoveWorld songs.', hidden: false },
  { id: 'r-sing-3', audience: 'singers', category: 'Music', title: 'LoveWorld Singers on YouTube', url: 'https://www.youtube.com/@loveworldsingers', description: 'Songs to sing along with.', hidden: false },
  { id: 'r-ush-1', audience: 'ushers', category: 'Training', title: 'Ushering and welcoming well', url: yt('church usher training welcoming guests'), description: 'Greeting guests, seating and keeping order with grace.', hidden: false },
];

export const PRIVACY_PAGE: Page = {
  id: 'privacy',
  slug: 'privacy',
  title: 'Privacy policy',
  navLabel: 'Privacy',
  seoTitle: 'Privacy policy',
  seoDescription: 'How BLW Campus Ministry UFH Alice collects, uses and protects your personal information.',
  hidden: false,
  blocks: [
    { id: 'pv-header', type: 'pageHeader', eyebrow: 'Privacy', heading: 'Your information, handled with care', highlight: '.', text: 'How we collect, use and protect your personal information, in line with the Protection of Personal Information Act (POPIA).', image: img('', '') },
    {
      id: 'pv-body',
      type: 'richText',
      eyebrow: '',
      heading: 'Privacy policy',
      align: 'left',
      body: [
        '**Who we are.** BLW Campus Ministry UFH Alice (Believers’ LoveWorld, BLW SA Zone C) is responsible for the information you give us on this website. Questions or requests: [PRIVACY CONTACT EMAIL OR NUMBER].',
        '**What we collect.** When you create an account, record your attendance, say you will come to a gathering, register for an event or send us a form, we may keep: your name and surname, contact and WhatsApp numbers, student and personal email addresses, residence, degree and year of study, whether you have finished Foundation School, your role at church, the gatherings and events you attend or respond to, prayer requests you send, and the things you save on the site.',
        '**Why we keep it.** To run the church attendance register, welcome and follow up with you, remind you about gatherings you ask to be reminded about, organise events and departments, pray with you, and understand how the church is growing so we can serve students better. We only ask for what we need for these purposes.',
        '**Your consent.** We only keep your details when you tick the consent box. You can withdraw consent at any time; we will then stop using your details and delete them unless we must keep them by law.',
        '**Who can see it.** Church admins see the register. Department leaders see the details of people in, or asking to join, their department. Ushers see only names, so they can mark attendance. The prayer team manager sees prayer requests. We never sell your information or share it with anyone outside the ministry.',
        '**Where it is stored.** On secure cloud services (Supabase and Vercel) that protect it with encryption and access controls. Some of these servers may be outside South Africa; we only use providers with adequate protection.',
        '**How long we keep it.** Attendance records, responses, registrations and requests are deleted automatically after three years. Your profile stays until you delete your account or ask us to remove it, and admins regularly remove people who are no longer part of the church.',
        '**Your rights.** You may ask to see the information we hold about you, have it corrected, or have it deleted. You can edit your profile, or delete your account, at any time on your account page. You may also complain to the Information Regulator (South Africa) at inforeg.org.za.',
        '**Cookies.** We use only the cookies needed to keep you signed in, and your device remembers your light or dark mode choice. We do not use advertising cookies.',
        '**Changes.** If we change this policy, we will update this page and the date below.',
        'Last updated: [DATE]',
      ].join('\n\n'),
    },
  ],
};

export const ATTEND_PAGE: Page = {
  id: 'attend',
  slug: 'attend',
  title: 'Attendance',
  navLabel: 'Attendance',
  seoTitle: 'Record your attendance',
  seoDescription: 'Mark yourself present at a BLW UFH Alice gathering.',
  hidden: false,
  blocks: [
    { id: 'at-attend', type: 'attend', heading: 'You’re here!', text: 'Mark yourself present. It takes a few seconds and helps us know who to welcome and follow up.' },
  ],
};
