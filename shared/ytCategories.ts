// YouTube's video categories, as YouTube names them on every video page (the extension reads the
// same names, so a rule matches them exactly). A–Z for scanning. These are the 15 a video can be
// filed under today; older names a rule may already hold keep working.
export const YT_CATEGORIES = [
  'Autos & Vehicles',
  'Comedy',
  'Education',
  'Entertainment',
  'Film & Animation',
  'Gaming',
  'Howto & Style',
  'Music',
  'News & Politics',
  'Nonprofits & Activism',
  'People & Blogs',
  'Pets & Animals',
  'Science & Technology',
  'Sports',
  'Travel & Events',
] as const
