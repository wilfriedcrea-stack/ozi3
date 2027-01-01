export type SeriesGenre = 
  | 'Sci-Fi & Cyberpunk'
  | 'Action & Shonen'
  | 'Romance & Drame'
  | 'Mythologie & Histoire'
  | 'Thriller & Mystère'
  | 'Arts Martiaux'
  | 'Jeunesse & Aventure'
  | 'Horreur'
  | 'Comédie'
  | 'Seinen'
  | 'Tranche de vie';

export type SeriesStatus = 'ongoing' | 'completed' | 'hiatus' | 'coming_soon';

export type SeriesBadge = 'exclusivite' | 'coup_de_coeur' | 'tendance' | 'nouveau' | 'original_ozi';

export type AmbientAudioPreset = 'epic_action' | 'romance_soft' | 'mystery_suspense' | 'cyberpunk_urban' | 'traditional_fantasy' | 'none';

export interface AmbientAudioConfig {
  enabled: boolean;
  preset: AmbientAudioPreset;
  customAudioUrl?: string;
  audioFileName?: string;
  volume: number; // 0.0 to 1.0
  loop: boolean;
  autoPlayOnScroll: boolean;
}

export type ChapterPricingType = 'free' | 'coins' | 'ad_reward';

export interface Chapter {
  id: string;
  seriesId: string;
  chapterNumber: number;
  title: string;
  releaseDate: string;
  isFree: boolean;
  published?: boolean;
  publishedAt?: string | null;
  pricingType?: ChapterPricingType;
  coinsRequired: number;
  pages: string[];
  thumbnailUrl?: string;
  thumbnail?: string;
  likesCount: number;
  readTimeMinutes: number;
  summary?: string;
  novelContent?: string;
  wordCount?: number;
  audioConfig?: AmbientAudioConfig;
}

export interface SeriesShopItem {
  id: string;
  title: string;
  category?: string;
  image: string;
  priceCfa?: number;
  priceEur?: number;
  description?: string;
  linkUrl?: string;
  sizes?: string[];
}

export interface Series {
  id: string;
  title: string;
  slug: string;
  author: string;
  artist: string;
  authorPhotoUrl?: string;
  authorBio?: string;
  authorQuote?: string;
  showAuthorBio?: boolean;
  showAuthorQuote?: boolean;
  shopArticles?: SeriesShopItem[];
  studio?: string;
  country: string;
  synopsis: string;
  genre: SeriesGenre;
  format?: 'roman' | 'webtoon' | 'série' | 'film' | 'manga' | 'one-shot';
  mediaType?: string;
  secondaryGenres?: SeriesGenre[];
  tags: string[];
  coverUrl: string;
  coverStoragePath?: string;
  mobileCoverUrl?: string;
  bannerUrl: string;
  bannerStoragePath?: string;
  status: SeriesStatus;
  published?: boolean;
  publishedAt?: string | null;
  badges?: SeriesBadge[];
  rating: number;
  reviewsCount: number;
  totalReads: number;
  totalLikes: number;
  chaptersCount: number;
  isFeatured: boolean;
  isExclusive: boolean;
  isTrending: boolean;
  releaseYear: number;
  language: string;
  ageRating: 'Tous publics' | '12+' | '16+' | '18+';
  teaserVideoUrl?: string;
  updatedAt: string;
  chapters?: Chapter[];
}

export interface Teaser {
  id: string;
  title: string;
  seriesId?: string;
  seriesTitle?: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: string;
  viewsCount: number;
  description: string;
  type: 'trailer' | 'motion_comic' | 'interview' | 'teaser';
  releaseDate: string;
  featured?: boolean;
}

export type VideoTeaser = Teaser;

export interface Article {
  id: string;
  title: string;
  slug: string;
  image: string;
  publishedAt: string;
  category?: string;
  excerpt?: string;
  featured?: boolean;
  published?: boolean;
  layoutSize?: 'hero' | 'grid' | 'asymmetric-large' | 'asymmetric-small';
  alt?: string;
  author?: string;
  authorPhotoUrl?: string;
  readTime?: string;
  content?: string;
  galleryImages?: string[];
}

export interface PressRelease {
  id: string;
  title: string;
  slug: string;
  date: string;
  category: 'Lancement' | 'Partenariat' | 'Événement' | 'Récompense' | 'Mise à jour' | string;
  summary: string;
  content: string;
  author: string;
  pdfDownloadUrl?: string;
  imageUrl?: string;
  readTime?: string;
}

export interface MediaKitAsset {
  id: string;
  name: string;
  category: 'Logos Officiels' | 'Bannières Presse' | 'Affiches Séries HD' | 'Captures Écran App' | 'Charte Graphique' | string;
  format: 'SVG' | 'PNG HD' | 'PDF' | 'ZIP' | string;
  resolution: string;
  fileSize: string;
  previewUrl: string;
  downloadUrl: string;
}

export interface AppVersionInfo {
  version: string;
  buildNumber: number;
  releaseDate: string;
  apkDownloadUrl: string;
  downloadUrl?: string;
  apkSizeMb: number;
  minAndroidVersion: string;
  checksumSha256: string;
  isForceUpdateRequired?: boolean;
  pwaUrl: string;
  webAppUrl?: string;
  changelog: string[];
  downloadsCount: number;
}

export interface CreatorSubmission {
  id: string;
  creatorName: string;
  email: string;
  phone?: string;
  country: string;
  seriesTitle: string;
  genre: SeriesGenre;
  pitch: string;
  portfolioUrl?: string;
  samplePagesUrl?: string;
  status: 'pending' | 'reviewed' | 'accepted' | 'rejected' | 'contacted';
  submittedAt: string;
  notes?: string;
  editorialNotes?: string;
}

export interface AnalyticsOverview {
  totalReads: number;
  totalUsers: number;
  apkDownloads: number;
  creatorEarningsCfa: number;
  seriesCount: number;
  chaptersPublished: number;
  activeReadersToday: number;
  averageRating: number;
  dailyViewsHistory?: { date: string; views: number; reads: number }[];
  userGrowthHistory?: { date: string; newUsers: number; apkDownloads: number }[];
  revenueHistory?: { date: string; revenueXof: number; coinsBought: number }[];
}

export interface FirebaseSyncConfig {
  projectId: string;
  databaseId?: string;
  authDomain?: string;
  storageBucket?: string;
  isConnected: boolean;
  lastSyncedAt: string | null;
  autoSyncEnabled: boolean;
  syncState: 'idle' | 'syncing' | 'synced' | 'error';
  errorMessage?: string;
}

export type UserRole = 'reader' | 'creator' | 'moderator' | 'super_admin' | 'w.s.k';

export interface ReaderProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: 'reader';
  createdAt: string;
  updatedAt: string;
  bio?: string;
  coinsBalance?: number;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: UserRole;
  coinsBalance: number;
  isVip: boolean;
  vipExpiresAt?: string;
  isBanned: boolean;
  country: string;
  joinedAt: string;
  lastActiveAt: string;
  readChaptersCount: number;
  unlockedSeriesCount: number;
}

export type AdminAccountRole = 'w.s.k' | 'super_admin' | 'admin' | 'moderator';

export interface AdminAccountRecord {
  id: string;
  email: string;
  name: string;
  role: AdminAccountRole;
  permissions: string[];
  status: 'active' | 'suspended';
  photoURL?: string;
  userId?: string;
  addedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  email: string;
  name: string;
  role: 'Super Admin' | 'Admin Éditorial' | 'Modérateur' | 'Gestionnaire Financier';
  permissions: string[];
  lastLogin: string;
  is2FAEnabled: boolean;
  avatarUrl?: string;
}

export interface AdminAuthState {
  isAuthenticated: boolean;
  user: AdminUser | null;
  isSuperAdmin: boolean;
  isBypassActive: boolean;
  lastLoginAt?: string;
}

export interface AdminCredentials {
  allowedUsernames: string[];
  passwordHash: string;
  lastChangedAt: string;
}

export interface PaymentGateway {
  id: string;
  name: string;
  provider: 'Wave' | 'MTN Mobile Money' | 'Orange Money' | 'Moov Money' | 'Carte Bancaire / Stripe' | 'Paystack';
  countries: string[];
  isActive: boolean;
  feePercent: number;
}

export interface CoinPack {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceXof: number;
  priceEur: number;
  isPopular?: boolean;
  badge?: string;
}

export interface CoinTransaction {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  type: 'pack_purchase' | 'chapter_unlock' | 'ad_reward' | 'creator_payout' | 'admin_credit' | 'admin_debit';
  coins: number;
  amountXof?: number;
  seriesTitle?: string;
  chapterNumber?: number;
  description: string;
  timestamp: string;
  status: 'completed' | 'pending' | 'failed';
}

export interface CreatorPayout {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorEmail: string;
  seriesTitle: string;
  period: string;
  totalReads: number;
  coinsEarned: number;
  amountXof: number;
  status: 'pending' | 'processing' | 'paid' | 'rejected';
  paymentMethod: string;
  paymentAccount: string;
  requestedAt: string;
  processedAt?: string;
}

export interface MonetizationSettings {
  currency: 'XOF' | 'EUR' | 'USD';
  coinRateXof: number; // e.g. 5 FCFA = 1 Coin
  creatorRevenueSharePercent: number; // e.g. 70%
  vipMonthlyPriceXof: number; // e.g. 2900 FCFA
  freeChaptersThreshold: number; // e.g. 3 premiers chapitres gratuits
  defaultPaidChapterCoins: number; // e.g. 15 Coins
  supportedPaymentGateways: PaymentGateway[];
  coinPacks: CoinPack[];
  totalPlatformRevenueXof: number;
  totalPaidToCreatorsXof: number;
}

export interface ReportedComment {
  id: string;
  seriesId: string;
  seriesTitle: string;
  chapterNumber?: number;
  userEmail: string;
  userName: string;
  userAvatar?: string;
  commentText: string;
  reportedReason: 'spam' | 'inappropriate' | 'spoiler' | 'hate_speech' | 'copyright' | 'harassment';
  reportCount: number;
  status: 'pending' | 'approved' | 'hidden' | 'deleted';
  createdAt: string;
  moderatorNotes?: string;
}

export interface ModerationLog {
  id: string;
  moderatorEmail: string;
  action: string;
  targetType: 'series' | 'chapter' | 'submission' | 'comment' | 'payout' | 'monetization' | 'user' | 'ad';
  targetId: string;
  details: string;
  timestamp: string;
}

export type AdPlacement = 'hero_home' | 'interstitial_chapter' | 'footer_banner';

export interface AdBanner {
  id: string;
  title: string;
  advertiserName: string;
  placement: AdPlacement;
  imageUrl: string;
  redirectUrl: string;
  startDate: string;
  expiryDate: string;
  isActive: boolean;
  impressions: number;
  clicks: number;
  priority: number;
}

export interface LwsStorageFile {
  name: string;
  path: string;
  directory: 'covers' | 'banners' | 'chapters' | 'audio' | 'articles' | 'authors' | 'shop';
  size: number;
  sizeFormatted: string;
  mimeType: string;
  url: string;
  uploadedAt: string;
}

export interface HomeHeroSlide {
  id: string;
  title: string;
  imageUrl: string;
  logoUrl?: string;
  logoHeight?: number;
  formatStatus?: string;
  synopsis: string;
  buttonText?: string;
  seriesId?: string;
  chapterId?: string;
  active: boolean;
  order: number;
  gradientOverlay?: 'cinematic' | 'dark' | 'soft';
  createdAt?: string;
  updatedAt?: string;
}

export interface ArtistMerchItem {
  id: string;
  title: string;
  description?: string;
  image: string;
  galleryImages?: string[];
  priceCfa: number;
  priceEur?: number;
  sizes?: string[];
  category?: string;
  stock?: number | null;
  badge?: string;
  isAvailable: boolean;
  linkUrl?: string;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArtistPremiumPerk {
  id: string;
  title: string;
  description: string;
  image: string;
  imageFit: 'contain' | 'cover';
  bgClass: string;
  actionUrl?: string;
  enabled: boolean;
  order?: number;
}

export interface ArtistPremiumConfig {
  enabled: boolean;
  priceCfa: number;
  priceEur: number;
  characterImageUrl?: string;
  perks: ArtistPremiumPerk[];
}

export type ArtistVipSection = 'story' | 'gallery' | 'video' | 'note';

export interface ArtistVipContentItem {
  id: string;
  artistId: string;
  artistSlug: string;
  section: ArtistVipSection;
  title: string;
  description?: string;
  coverUrl?: string;
  mediaUrl?: string;
  contentText?: string;
  tag?: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArtistVipQuestion {
  id: string;
  artistId: string;
  artistSlug: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  questionText: string;
  answerText?: string;
  answeredAt?: string;
  answeredByName?: string;
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MerchPurchaseRecord {
  id: string;
  merchId: string;
  merchTitle: string;
  artistId?: string;
  artistName: string;
  size?: string;
  quantity?: number;
  priceXof: number;
  currency?: string;
  userId?: string;
  userName?: string;
  customerEmail?: string;
  userPhone?: string;
  paymentGateway: string;
  paymentReference: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  purchasedAt: string;
}

export type RevenueSourceType = 'artbook_purchase' | 'artist_subscription' | 'merch_purchase';

export interface RevenueLedgerEntry {
  id: string;
  source: RevenueSourceType;
  sourceLabel: string;
  itemTitle: string;
  details?: string;
  customerName?: string;
  customerEmail?: string;
  amountXof: number;
  currency: string;
  paymentReference: string;
  status: 'completed' | 'active' | 'expired' | 'pending' | 'failed';
  date: string;
  month: string;
}

export interface Artist {
  id: string;
  name: string;
  slug: string;
  photoUrl: string;
  bannerAvatarUrl?: string;
  country?: string;
  bio: string;
  specialties: string[];
  artbookIds: string[];
  bannerUrl?: string;
  socials?: {
    instagram?: string;
    twitter?: string;
    artstation?: string;
    youtube?: string;
  };
  featuredSeriesTitle?: string;
  merchItems?: ArtistMerchItem[];
  premiumConfig?: ArtistPremiumConfig;
  createdAt?: string;
  updatedAt?: string;
}

export interface Artbook {
  id: string;
  artistId: string;
  artistName: string;
  title: string;
  slug: string;
  description: string;
  coverUrl: string;
  alternateCoverUrl?: string; // Image alternative affichée instantanément au survol (CD, Vinyle, vue ouverte)
  previewImages: [string, string, string, string, string]; // exactly 5 preview images
  price: number; // in FCFA (0 if free)
  isFree: boolean;
  pageCount: number;
  releaseYear: number;
  tags: string[];
  fileSizeFormatted: string;
  downloadUrl?: string;
  pdfDownloadUrl?: string;
  epubDownloadUrl?: string;
  downloadsCount: number;
  rating?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArtbookDownloadRecord {
  id: string;
  artbookId: string;
  artbookTitle: string;
  artistName: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  consentedAt: string;
  downloadedAt: string;
  userId?: string;
}

export interface ArtbookPurchaseRecord {
  id: string;
  artbookId: string;
  artbookTitle: string;
  artistName: string;
  priceXof: number;
  userName: string;
  userEmail: string;
  userPhone: string;
  paymentGateway: string;
  paymentReference: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  purchasedAt: string;
  downloadAuthorized: boolean;
  userId?: string;
}

// ============================================================================
// SYSTEME PREMIUM PAR ŒUVRE (ACCÈS 30 JOURS PAYSTACK)
// ============================================================================

export type SubscriptionStatus = 'active' | 'expired' | 'pending' | 'failed';

export interface SubscriptionRecord {
  subscriptionId: string;
  uid: string;
  workId: string;
  startDate: string;
  expirationDate: string;
  status: SubscriptionStatus;
  paystackReference: string;
  amount: number;
  currency: string;
  customerEmail?: string;
  workTitle?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaystackInitResponse {
  success: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  reference?: string;
  message?: string;
}

export interface PremiumAccessCheckResult {
  hasAccess: boolean;
  subscription?: SubscriptionRecord;
  reason?: 'active' | 'no_subscription' | 'subscription_expired' | 'subscription_inactive' | 'invalid_params';
  remainingDays?: number;
  daysRemaining?: number;
  serverTime: string;
}

export interface ChapterReview {
  id: string;
  seriesId: string;
  seriesTitle?: string;
  chapterId?: string;
  chapterNumber?: number;
  parentReviewId?: string;
  uid: string;
  userId?: string | null;
  guestSessionId?: string;
  isGuest?: boolean;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  rating: number; // 1 to 5
  commentText: string;
  likesCount: number;
  likedBy?: string[];
  createdAt: string;
  status: 'approved' | 'pending' | 'hidden';
}

export interface ArtbookReview {
  id: string;
  artbookId: string;
  artbookTitle?: string;
  parentReviewId?: string;
  uid?: string;
  userId: string | null;
  guestSessionId?: string;
  isGuest?: boolean;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  rating: number; // 0 = sans note, 1 à 5 = étoiles attribuées sur 5
  commentText: string;
  likesCount: number;
  likedBy: string[];
  createdAt: string;
  updatedAt?: string;
  status: 'approved' | 'pending' | 'hidden';
}

export interface DiscussionReplyRef {
  id: string;
  authorName: string;
  excerpt: string;
}

export interface DiscussionMessage {
  id: string;
  text: string;
  authorName: string;
  authorPhotoURL: string;
  userId: string | null;
  guestSessionId?: string;
  isGuest: boolean;
  authorIsAdmin?: boolean;
  authorRole?: string;
  replyTo?: DiscussionReplyRef | null;
  createdAt: string;
}

export interface GalleryCreation {
  id: string;
  title: string;
  imageUrl: string;
  storagePath?: string;
  authorId: string;
  authorName: string;
  authorPhotoURL: string;
  authorIsAdmin?: boolean;
  authorRole?: string;
  likesCount: number;
  createdAt: string;
}

export interface BlockedEmailRecord {
  id: string;
  email: string;
  reason?: string;
  blockedBy?: string;
  blockedAt: string;
}

export interface ArtTask {
  id: string;
  title: string;
  deadline?: string; // YYYY-MM-DD (optionnel)
  imageDataUrl?: string; // URL Storage ou image encodée en Base64 une fois terminée
  storagePath?: string; // Chemin Firebase Storage si l'image est stockée dans Storage
  completedAt?: string; // YYYY-MM-DD (Date de réalisation obligatoire à la complétion)
  authorId?: string;
  createdAt: string;
  updatedAt?: string;
}

