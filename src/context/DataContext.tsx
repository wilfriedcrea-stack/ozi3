import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { 
  Series, 
  SeriesGenre,
  Teaser, 
  PressRelease, 
  MediaKitAsset, 
  AppVersionInfo, 
  CreatorSubmission, 
  AnalyticsOverview, 
  FirebaseSyncConfig, 
  Chapter,
  AdminUser,
  MonetizationSettings,
  CreatorPayout,
  ReportedComment,
  ModerationLog,
  CoinPack,
  PaymentGateway,
  UserAccount,
  CoinTransaction,
  AdBanner,
  LwsStorageFile,
  Article,
  AdminAuthState,
  AdminCredentials,
  HomeHeroSlide,
  ReaderProfile,
  Artist,
  Artbook,
  ArtbookDownloadRecord,
  ArtbookPurchaseRecord,
  SubscriptionRecord,
  AdminAccountRecord,
  AdminAccountRole,
  BlockedEmailRecord
} from '../types';
import { 
  INITIAL_SERIES, 
  INITIAL_TEASERS, 
  INITIAL_PRESS_RELEASES, 
  INITIAL_MEDIA_KIT, 
  INITIAL_APP_VERSION, 
  INITIAL_ANALYTICS,
  DEFAULT_ADMIN_USER,
  DEFAULT_ADMIN_CREDENTIALS,
  INITIAL_MONETIZATION,
  INITIAL_CREATOR_PAYOUTS,
  INITIAL_REPORTED_COMMENTS,
  INITIAL_MODERATION_LOGS,
  INITIAL_USERS,
  INITIAL_COIN_TRANSACTIONS,
  INITIAL_ADS,
  INITIAL_LWS_FILES,
  INITIAL_HERO_SLIDES
} from '../data/initialData';
import { INITIAL_ARTISTS, INITIAL_ARTBOOKS } from '../data/initialArtists';
import { initialArticles } from '../data/initialArticles';
import { ambientAudio } from '../lib/ambientAudioEngine';
import { 
  hashPassword, 
  verifyPassword, 
  generateAdminSessionToken, 
  verifyAdminSessionToken, 
  checkLoginRateLimit, 
  recordFailedLoginAttempt, 
  resetFailedLoginAttempts 
} from '../utils/securityUtils';
import { normalizeImageUrl } from '../utils/imageUtils';
import { isWilfriedEmail } from '../services/discussionService';
import {
  DEFAULT_OWNER_ADMIN_ACCOUNT,
  deleteAdminAccountFromFirestore,
  fetchMyAdminAccountRecord,
  mapAdminRoleToUserRole,
  normalizeAdminEmail,
  saveAdminAccountToFirestore,
  subscribeToAdminAccounts,
} from '../services/adminService';
import { 
  initializeFirebaseCustom, 
  testFirestoreConnection, 
  syncSeriesToFirestore, 
  deleteSeriesFromFirestore, 
  syncAppVersionToFirestore, 
  syncPressToFirestore, 
  deletePressFromFirestore,
  fetchPressFromFirestore,
  subscribeToFirestorePress,
  syncTeaserToFirestore, 
  deleteTeaserFromFirestore,
  fetchTeasersFromFirestore,
  subscribeToFirestoreTeasers,
  syncMonetizationToFirestore,
  fetchMonetizationFromFirestore,
  subscribeToFirestoreMonetization,
  syncSubmissionToFirestore,
  syncArticleToFirestore,
  deleteArticleFromFirestore,
  fetchArticlesFromFirestore,
  subscribeToFirestoreArticles,
  syncAllArticlesToFirestore,
  subscribeToFirestoreSeries,
  fetchFirestoreSeriesNow,
  subscribeToFirestoreAppVersion,
  getAppFirestoreDb,
  syncAdminSecurityToFirestore,
  fetchAdminSecurityFromFirestore,
  syncSiteSettingsToFirestore,
  fetchSiteSettingsFromFirestore,
  subscribeToFirestoreSiteSettings,
  recordDeletedSeriesToFirestore,
  deduplicateSeries,
  syncHeroSlidesToFirestore,
  fetchHeroSlidesFromFirestore,
  subscribeToFirestoreHeroSlides,
  syncArtistToFirestore,
  syncArtistToFirestoreDetailed,
  fetchArtistsFromFirestore,
  deleteArtistFromFirestore,
  deleteArtistFromFirestoreDetailed,
  syncArtbookToFirestore,
  syncArtbookToFirestoreDetailed,
  fetchArtbooksFromFirestore,
  deleteArtbookFromFirestore,
  deleteArtbookFromFirestoreDetailed,
  subscribeToFirestoreArtists,
  subscribeToFirestoreArtbooks,
  syncAllArtistsToFirestore,
  syncAllArtbooksToFirestore,
  recordArtbookDownloadInFirestore,
  recordArtbookPurchaseInFirestore,
  verifyArtbookPurchaseInFirestore,
  fetchUsersFromFirestore
} from '../services/firebaseService';
import { signInWithPopup, onAuthStateChanged, User, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  BLOCKED_EMAIL_ERROR_MESSAGE,
  blockEmailEverywhere,
  checkIsEmailBlocked,
  normalizeBlockedEmail,
  readCachedBlockedEmails,
  subscribeToBlockedEmails,
  subscribeToCurrentEmailBlockStatus,
  unblockEmailEverywhere
} from '../services/moderationService';
import {
  loginStudioServer,
  loginStudioServerWithGoogleIdToken,
  claimInitialAdminSetup as claimInitialAdminSetupOnServer,
  logoutStudioServer,
  checkStudioServerSession,
  changeStudioServerPassword,
  fetchStudioDataFromServer,
  pushStudioDataPatch,
  mergeEntitiesByRecency,
  mergeIdSets,
  clearInMemoryServerToken,
  syncAllowedAdminEmailsToServer,
  incrementReadMetricOnServer,
  incrementLikeMetricOnServer,
  incrementApkDownloadMetricOnServer
} from '../services/studioSyncService';
import { 
  signInReaderWithGoogle, 
  signInReaderWithEmail, 
  signUpReaderWithEmail, 
  sendReaderPasswordReset, 
  signOutReader, 
  updateReaderProfileInDb, 
  fetchOrCreateReaderProfile,
  mapAuthError 
} from '../services/authService';
import {
  fetchUserSubscriptions,
  fetchUserArtbookPurchases,
  fetchArtbookPurchasesByEmail,
  verifyPaystackPayment
} from '../services/paystackClientService';
import firebaseAppletConfig from '../../firebase-applet-config.json';

interface DataContextType {
  // Data
  series: Series[];
  teasers: Teaser[];
  pressReleases: PressRelease[];
  mediaKit: MediaKitAsset[];
  appVersion: AppVersionInfo;
  analytics: AnalyticsOverview;
  submissions: CreatorSubmission[];
  firebaseConfig: FirebaseSyncConfig;
  adminUser: AdminUser;
  adminAuth: AdminAuthState;
  adminCredentials: AdminCredentials;
  monetization: MonetizationSettings;
  creatorPayouts: CreatorPayout[];
  reportedComments: ReportedComment[];
  moderationLogs: ModerationLog[];
  users: UserAccount[];
  adminAccounts: AdminAccountRecord[];
  currentAdminRecord: AdminAccountRecord | null;
  coinTransactions: CoinTransaction[];
  ads: AdBanner[];
  lwsFiles: LwsStorageFile[];
  articles: Article[];
  artists: Artist[];
  artbooks: Artbook[];
  artbookDownloads: ArtbookDownloadRecord[];
  artbookPurchases: ArtbookPurchaseRecord[];

  // Auth actions (Admin)
  loginWithCredentials: (usernameInput: string, passwordInput: string, rememberMe?: boolean) => Promise<{ success: boolean; message?: string; isLocked?: boolean; remainingSeconds?: number; needsBootstrap?: boolean }>;
  claimInitialAdminSetup: (usernameInput: string, passwordInput: string) => Promise<{ success: boolean; message?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  logoutAdmin: () => void;
  setAdminUser: (user: AdminUser) => void;
  changeAdminPassword: (currentPass: string, newPass: string, isSuperAdminDirect?: boolean) => Promise<{ success: boolean; message?: string }>;
  isPasswordModalOpen: boolean;
  setIsPasswordModalOpen: (open: boolean) => void;
  openPasswordModal: () => void;
  isFirebaseAdminConnected: boolean;
  firebaseAuthEmail: string | null;
  lastCloudError: { message: string; needsGoogleAuth: boolean; code?: string } | null;
  clearLastCloudError: () => void;

  // Reader Firebase Authentication & Profile
  currentUser: User | null;
  readerProfile: ReaderProfile | null;
  isReaderAuthLoading: boolean;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  authModalInitialTab: 'login' | 'register' | 'forgot';
  openAuthModal: (tab?: 'login' | 'register' | 'forgot') => void;
  closeAuthModal: () => void;
  isProfileModalOpen: boolean;
  setIsProfileModalOpen: (open: boolean) => void;
  profileModalInitialTab: 'profile' | 'gallery' | 'artbooks';
  openProfileModal: (tab?: 'profile' | 'gallery' | 'artbooks') => void;
  closeProfileModal: () => void;
  discussionChannel: 'discussion' | 'galerie';
  setDiscussionChannel: (channel: 'discussion' | 'galerie') => void;
  isCartModalOpen: boolean;
  openCartModal: () => void;
  closeCartModal: () => void;
  signInReaderWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  signInReaderWithEmail: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signUpReaderWithEmail: (name: string, email: string, pass: string, photoURL?: string) => Promise<{ success: boolean; error?: string }>;
  sendReaderPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  logoutReader: () => Promise<void>;
  updateReaderProfileData: (updates: { displayName?: string; bio?: string; photoURL?: string }) => Promise<{ success: boolean; error?: string }>;

  // View state & standalone pages
  viewMode: 'accueil' | 'oeuvres' | 'articles' | 'discussion' | 'recherche' | 'admin' | 'article-detail' | 'oeuvre-detail' | 'artistes' | 'artiste-detail' | 'artiste-vip' | 'artbook-detail' | 'tache';
  setViewMode: (mode: 'accueil' | 'oeuvres' | 'articles' | 'discussion' | 'recherche' | 'admin' | 'article-detail' | 'oeuvre-detail' | 'artistes' | 'artiste-detail' | 'artiste-vip' | 'artbook-detail' | 'tache') => void;
  selectedArticleId: string | null;
  selectedOeuvreId: string | null;
  selectedArtistId: string | null;
  selectedArtbookId: string | null;
  openArticlePage: (articleIdOrSlug: string) => void;
  openOeuvrePage: (seriesIdOrSlug: string) => void;
  openArtistPage: (artistIdOrSlug: string) => void;
  openArtistVipPage: (artistIdOrSlug: string) => void;
  openArtbookPage: (artbookIdOrSlug: string) => void;
  recordArtbookDownload: (record: ArtbookDownloadRecord) => Promise<boolean>;
  recordArtbookPurchase: (record: ArtbookPurchaseRecord) => Promise<boolean>;
  confirmArtbookPurchaseLocal: (rawPurchase: Partial<ArtbookPurchaseRecord> & { artbookId: string; paymentReference: string }) => void;
  recoverArtbookPurchasesByEmail: (email: string) => Promise<{ success: boolean; count: number; message: string }>;
  validatedArtbookNotification: {
    artbookId: string;
    artbookTitle: string;
    artistName: string;
    priceXof: number;
    userName: string;
    userEmail: string;
    transactionRef: string;
  } | null;
  clearValidatedArtbookNotification: () => void;
  verifyArtbookPurchase: (purchaseId: string, reference: string) => Promise<{ verified: boolean; downloadAuthorized: boolean }>;

  // Artist & Artbook admin management
  addArtist: (artist: Omit<Artist, 'id' | 'slug' | 'createdAt'>) => Promise<boolean>;
  updateArtist: (id: string, updates: Partial<Artist>) => Promise<boolean>;
  deleteArtist: (id: string) => Promise<boolean>;
  addArtbook: (artbook: Omit<Artbook, 'id' | 'slug' | 'downloadsCount' | 'createdAt'>) => Promise<boolean>;
  updateArtbook: (id: string, updates: Partial<Artbook>) => Promise<boolean>;
  deleteArtbook: (id: string) => Promise<boolean>;

  // Webtoon Reader State
  activeReaderSeries: Series | null;
  activeReaderChapter: Chapter | null;
  openReader: (seriesId: string, chapterId?: string) => void;
  closeReader: () => void;

  // Video Teaser State
  activeVideoTeaser: Teaser | null;
  openTeaserModal: (teaser: Teaser) => void;
  closeTeaserModal: () => void;

  // Series actions
  addSeries: (series: Omit<Series, 'id' | 'slug' | 'totalReads' | 'totalLikes' | 'rating' | 'reviewsCount' | 'updatedAt'>) => void;
  updateSeries: (id: string, updates: Partial<Series>) => Promise<boolean>;
  deleteSeries: (id: string) => void;
  cleanupDuplicates: () => Promise<{ cleaned: number; message: string }>;
  addChapter: (seriesId: string, chapter: Omit<Chapter, 'id' | 'seriesId' | 'releaseDate' | 'likesCount'>) => void;
  updateChapter: (seriesId: string, chapterId: string, updates: Partial<Chapter>) => void;
  deleteChapter: (seriesId: string, chapterId: string) => void;

  // Teasers actions
  addTeaser: (teaser: Omit<Teaser, 'id' | 'viewsCount' | 'releaseDate'>) => void;
  updateTeaser: (id: string, updates: Partial<Teaser>) => void;
  deleteTeaser: (id: string) => void;

  // Articles actions
  addArticle: (article: Omit<Article, 'id' | 'slug'>) => void;
  updateArticle: (id: string, updates: Partial<Article>) => void;
  deleteArticle: (id: string) => void;

  // Press actions
  addPressRelease: (press: Omit<PressRelease, 'id' | 'slug' | 'date'>) => void;
  updatePressRelease: (id: string, updates: Partial<PressRelease>) => void;
  deletePressRelease: (id: string) => void;

  // Version actions
  updateAppVersion: (updates: Partial<AppVersionInfo>) => void;
  recordApkDownload: () => void;

  // Creator submissions
  submitCreatorProject: (submission: Omit<CreatorSubmission, 'id' | 'status' | 'submittedAt'>) => Promise<{ success: boolean; error?: string }>;
  updateSubmissionStatus: (id: string, status: CreatorSubmission['status'], notes?: string) => void;

  // Moderation Actions & Email Blocking
  blockedEmails: BlockedEmailRecord[];
  isCurrentUserBlocked: boolean;
  isEmailBlockedFn: (email?: string | null) => boolean;
  blockUserEmail: (email: string, reason?: string) => Promise<{ success: boolean; error?: string }>;
  unblockUserEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  moderateComment: (commentId: string, action: 'approved' | 'hidden' | 'deleted', notes?: string) => void;
  deleteReportedComment: (commentId: string) => void;
  addModerationLog: (action: string, targetType: ModerationLog['targetType'], targetId: string, details: string) => void;

  // Monetization Actions
  updateMonetizationSettings: (updates: Partial<MonetizationSettings>) => void;
  updateCoinPack: (packId: string, updates: Partial<CoinPack>) => void;
  addCoinPack: (pack: Omit<CoinPack, 'id'>) => void;
  deleteCoinPack: (packId: string) => void;
  togglePaymentGateway: (gatewayId: string) => void;
  approvePayout: (payoutId: string) => void;
  rejectPayout: (payoutId: string, reason?: string) => void;
  createPayoutRequest: (payout: Omit<CreatorPayout, 'id' | 'status' | 'requestedAt'>) => void;

  // Users management
  updateUserRole: (userId: string, newRole: UserAccount['role']) => void;
  adjustUserCoins: (userId: string, amount: number, reason: string) => void;
  toggleUserBan: (userId: string) => void;
  toggleUserVip: (userId: string) => void;

  // Administrators management
  upsertAdminAccount: (input: {
    email: string;
    name: string;
    role: AdminAccountRole;
    permissions: string[];
    status?: 'active' | 'suspended';
    photoURL?: string;
    userId?: string;
  }) => Promise<{ success: boolean; syncedToCloud: boolean; error?: string }>;
  toggleAdminAccountStatus: (email: string) => Promise<{ success: boolean; error?: string }>;
  removeAdminAccount: (email: string) => Promise<{ success: boolean; error?: string }>;

  // Ads & Banners
  addAdBanner: (ad: Omit<AdBanner, 'id' | 'impressions' | 'clicks'>) => void;
  updateAdBanner: (id: string, updates: Partial<AdBanner>) => void;
  deleteAdBanner: (id: string) => void;
  toggleAdStatus: (id: string) => void;
  recordAdClick: (id: string) => void;

  // LWS Media Storage
  addLwsFile: (file: LwsStorageFile) => void;
  deleteLwsFile: (path: string) => void;

  // Firebase Firestore actions
  updateFirebaseConfig: (updates: Partial<FirebaseSyncConfig>) => void;
  testFirebaseConnection: () => Promise<{ success: boolean; message: string }>;
  triggerManualSync: () => Promise<void>;
  refreshCatalogueFromFirestore: () => Promise<boolean>;
  isRefreshingCatalogue: boolean;
  isCatalogHydrated: boolean;

  // Site Header Banner
  siteBannerUrl: string;
  updateSiteBannerUrl: (url: string) => Promise<boolean>;

  // Home Hero Slides Showcase
  heroSlides: HomeHeroSlide[];
  addHeroSlide: (slide: Omit<HomeHeroSlide, 'id' | 'createdAt'>) => void;
  updateHeroSlide: (id: string, updates: Partial<HomeHeroSlide>) => void;
  deleteHeroSlide: (id: string) => void;
  reorderHeroSlides: (slides: HomeHeroSlide[]) => void;
  syncHeroSlidesToFirestoreNow: () => Promise<{ success: boolean; message: string }>;
  isSyncingHeroSlides: boolean;

  // Artists & Artbooks Cloud Synchronization
  syncAllArtistsToFirestoreNow: () => Promise<{ success: boolean; message: string }>;
  syncAllArtbooksToFirestoreNow: () => Promise<{ success: boolean; message: string }>;
  isSyncingArtists: boolean;
  isSyncingArtbooks: boolean;

  // Articles Cloud Synchronization (Multi-devices)
  syncAllArticlesToFirestoreNow: () => Promise<{ success: boolean; message: string; count?: number }>;
  isSyncingArticlesCloud: boolean;

  // Interactions
  likeSeries: (seriesId: string) => void;
  likeChapter: (seriesId: string, chapterId: string) => void;

  // Premium Subscriptions & Paystack Access
  userSubscriptions: SubscriptionRecord[];
  hasWorkAccess: (workId: string) => boolean;
  refreshUserSubscriptions: () => Promise<void>;
  isVerifyingPaystackCallback: boolean;
  vipAccessRefreshKey: number;
  paystackToast: {
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
    workTitle?: string;
    paymentType?: 'work_pass' | 'artbook_purchase' | 'coin_pack';
    artbookId?: string;
  } | null;
  setPaystackToast: (toast: {
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
    workTitle?: string;
    paymentType?: 'work_pass' | 'artbook_purchase' | 'coin_pack';
    artbookId?: string;
  } | null) => void;
}


const DataContext = createContext<DataContextType | null>(null);

const STORAGE_KEYS = {
  SERIES: 'ozi_series_data_v3',
  TEASERS: 'ozi_teasers_data_v1',
  PRESS: 'ozi_press_data_v1',
  VERSION: 'ozi_app_version_v1',
  SUBMISSIONS: 'ozi_submissions_v1',
  ANALYTICS: 'ozi_analytics_v1',
  FIREBASE: 'ozi_firebase_config_v1',
  MONETIZATION: 'ozi_monetization_v1',
  PAYOUTS: 'ozi_payouts_v1',
  COMMENTS: 'ozi_reported_comments_v1',
  MOD_LOGS: 'ozi_mod_logs_v1',
  ADMIN_USER: 'ozi_admin_user_v1',
  ADMIN_CREDENTIALS: 'ozi_admin_credentials_v2',
  USERS: 'ozi_users_data_v1',
  TRANSACTIONS: 'ozi_transactions_v1',
  ADS: 'ozi_ads_banners_v1',
  LWS_FILES: 'ozi_lws_files_v1',
  ARTICLES: 'ozi_articles_data_v1',
  SITE_BANNER: 'ozi_site_banner_url_v1',
  DELETED_SERIES: 'ozi_deleted_series_ids_v1',
  HERO_SLIDES: 'ozi_hero_slides_v1',
  ARTISTS: 'ozi_artists_data_v1',
  DELETED_ARTISTS: 'ozi_deleted_artists_ids_v1',
  ARTBOOKS: 'ozi_artbooks_data_v1',
  DELETED_ARTBOOKS: 'ozi_deleted_artbooks_ids_v1',
  ARTBOOK_DOWNLOADS: 'ozi_artbook_downloads_v1',
  ARTBOOK_PURCHASES: 'ozi_artbook_purchases_v1',
  ADMIN_ACCOUNTS: 'ozi_admin_accounts_v1'
};

export const KNOWN_DELETED_SERIES_IDS: string[] = [];

export const isSeriesPermanentlyDeleted = (s: Series, deletedSet: Set<string>): boolean => {
  if (!s || !s.id) return true;
  const idLower = (s.id || '').trim().toLowerCase();
  const slugLower = (s.slug || '').trim().toLowerCase();
  if (deletedSet.has(s.id) || deletedSet.has(idLower)) return true;
  if (s.slug && (deletedSet.has(s.slug) || deletedSet.has(slugLower))) return true;
  return false;
};

type ViewModeType = 'accueil' | 'oeuvres' | 'articles' | 'discussion' | 'recherche' | 'admin' | 'article-detail' | 'oeuvre-detail' | 'artistes' | 'artiste-detail' | 'artiste-vip' | 'artbook-detail' | 'tache';

interface ParsedRoute {
  mode: ViewModeType;
  id: string | null;
}

const safeDecodeRouteParam = (value: string): string => {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
};

const normalizeSlugCandidate = (value?: string | null): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const parseCurrentRoute = (): ParsedRoute => {
  if (typeof window === 'undefined') return { mode: 'accueil', id: null };
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const hash = window.location.hash.toLowerCase();
  const searchParams = new URLSearchParams(window.location.search);

  // 0. Retour Paystack callback : rediriger directement vers l'artbook ou l'oeuvre ciblé
  if (path.includes('/paystack/callback') || hash.includes('/paystack/callback')) {
    const rawHashQuery = window.location.hash.includes('?')
      ? window.location.hash.split('?').slice(1).join('?')
      : '';
    const cbHashParams = new URLSearchParams(rawHashQuery);
    const cbType = (searchParams.get('type') || cbHashParams.get('type') || '').toLowerCase();
    const cbTarget = searchParams.get('target') || cbHashParams.get('target') || '';
    if (cbTarget && cbType === 'artbook_purchase') {
      return { mode: 'artbook-detail', id: safeDecodeRouteParam(cbTarget) };
    }
    if (cbTarget && cbType === 'work_pass') {
      return { mode: 'oeuvre-detail', id: safeDecodeRouteParam(cbTarget) };
    }
    if (cbType === 'artist_subscription') {
      const cbSlug = searchParams.get('slug') || cbHashParams.get('slug') || cbTarget || 'wil-soleil-k';
      return { mode: 'artiste-vip', id: safeDecodeRouteParam(cbSlug) };
    }
  }

  // 1. Artbook standalone page check (/artbook/slug, #/artbook/slug or ?artbook=slug)
  const artbookPathMatch = window.location.pathname.match(/^\/artbook\/([^/?#]+)/i);
  const artbookHashMatch = window.location.hash.match(/^#\/?artbook\/([^/?#]+)/i);
  const artbookParam = searchParams.get('artbook');

  if (artbookPathMatch && artbookPathMatch[1]) {
    return { mode: 'artbook-detail', id: safeDecodeRouteParam(artbookPathMatch[1]) };
  }
  if (artbookHashMatch && artbookHashMatch[1]) {
    return { mode: 'artbook-detail', id: safeDecodeRouteParam(artbookHashMatch[1]) };
  }
  if (artbookParam) {
    return { mode: 'artbook-detail', id: safeDecodeRouteParam(artbookParam) };
  }

  // 2a. Artist VIP member space (/artiste/slug/vip or #/artiste/slug/vip)
  const artistVipPathMatch = window.location.pathname.match(/^\/(artiste|artist)\/([^/?#]+)\/vip\/?$/i);
  const artistVipHashMatch = window.location.hash.match(/^#\/?(artiste|artist)\/([^/?#]+)\/vip\/?$/i);
  if (artistVipPathMatch && artistVipPathMatch[2]) {
    return { mode: 'artiste-vip', id: safeDecodeRouteParam(artistVipPathMatch[2]) };
  }
  if (artistVipHashMatch && artistVipHashMatch[2]) {
    return { mode: 'artiste-vip', id: safeDecodeRouteParam(artistVipHashMatch[2]) };
  }

  // 2b. Artist standalone page check (/artiste/slug, /artist/slug, #/artiste/slug or ?artiste=slug)
  const artistPathMatch = window.location.pathname.match(/^\/(artiste|artist)\/([^/?#]+)/i);
  const artistHashMatch = window.location.hash.match(/^#\/?(artiste|artist)\/([^/?#]+)/i);
  const artistParam = searchParams.get('artiste') || searchParams.get('artist');

  if (artistPathMatch && artistPathMatch[2]) {
    return { mode: 'artiste-detail', id: safeDecodeRouteParam(artistPathMatch[2]) };
  }
  if (artistHashMatch && artistHashMatch[2]) {
    return { mode: 'artiste-detail', id: safeDecodeRouteParam(artistHashMatch[2]) };
  }
  if (artistParam) {
    return { mode: 'artiste-detail', id: safeDecodeRouteParam(artistParam) };
  }

  // 3. Article standalone page check (/article/slug, #/article/slug or ?article=slug)
  const articlePathMatch = window.location.pathname.match(/^\/article\/([^/?#]+)/i);
  const articleHashMatch = window.location.hash.match(/^#\/?article\/([^/?#]+)/i);
  const articleParam = searchParams.get('article');

  if (articlePathMatch && articlePathMatch[1]) {
    return { mode: 'article-detail', id: safeDecodeRouteParam(articlePathMatch[1]) };
  }
  if (articleHashMatch && articleHashMatch[1]) {
    return { mode: 'article-detail', id: safeDecodeRouteParam(articleHashMatch[1]) };
  }
  if (articleParam) {
    return { mode: 'article-detail', id: safeDecodeRouteParam(articleParam) };
  }

  // 4. Oeuvre / Series standalone page check (/oeuvre/slug, /series/slug, #/oeuvre/slug or ?oeuvre=slug)
  const oeuvrePathMatch = window.location.pathname.match(/^\/(oeuvre|series)\/([^/?#]+)/i);
  const oeuvreHashMatch = window.location.hash.match(/^#\/?(oeuvre|series)\/([^/?#]+)/i);
  const oeuvreParam = searchParams.get('oeuvre') || searchParams.get('series');

  if (oeuvrePathMatch && oeuvrePathMatch[2]) {
    return { mode: 'oeuvre-detail', id: safeDecodeRouteParam(oeuvrePathMatch[2]) };
  }
  if (oeuvreHashMatch && oeuvreHashMatch[2]) {
    return { mode: 'oeuvre-detail', id: safeDecodeRouteParam(oeuvreHashMatch[2]) };
  }
  if (oeuvreParam) {
    return { mode: 'oeuvre-detail', id: safeDecodeRouteParam(oeuvreParam) };
  }

  // 5. Search page check (/recherche, /search, #/recherche, ?search= or ?q=)
  if (
    path === '/recherche' ||
    path.startsWith('/recherche/') ||
    path === '/search' ||
    path.startsWith('/search/') ||
    hash === '#recherche' ||
    hash === '#/recherche' ||
    hash === '#search' ||
    hash === '#/search' ||
    searchParams.has('search') ||
    searchParams.has('q')
  ) {
    return { mode: 'recherche', id: null };
  }

  // 6. Admin view check (/admin, #admin, #/admin)
  if (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#admin' ||
    hash === '#/admin' ||
    searchParams.has('admin')
  ) {
    return { mode: 'admin', id: null };
  }

  // 7. Artistes catalog check (/artistes, /artists, #artistes, #/artistes)
  if (
    path === '/artistes' ||
    path.startsWith('/artistes/') ||
    path === '/artists' ||
    path.startsWith('/artists/') ||
    hash === '#artistes' ||
    hash === '#/artistes' ||
    hash === '#artists' ||
    hash === '#/artists' ||
    searchParams.has('artistes') ||
    searchParams.has('artists')
  ) {
    return { mode: 'artistes', id: null };
  }

  // 8. Oeuvres list catalog check (/oeuvres, #oeuvres, #/oeuvres)
  if (
    path === '/oeuvres' ||
    path.startsWith('/oeuvres/') ||
    hash === '#oeuvres' ||
    hash === '#/oeuvres' ||
    searchParams.has('oeuvres')
  ) {
    return { mode: 'oeuvres', id: null };
  }

  // 9. Articles list check (/articles, #articles, #/articles)
  if (
    path === '/articles' ||
    path.startsWith('/articles/') ||
    hash === '#articles' ||
    hash === '#/articles' ||
    searchParams.has('articles')
  ) {
    return { mode: 'articles', id: null };
  }

  // 10. Discussion page check (/discussion, #discussion, #/discussion)
  if (
    path === '/discussion' ||
    path.startsWith('/discussion/') ||
    hash === '#discussion' ||
    hash === '#/discussion' ||
    searchParams.has('discussion')
  ) {
    return { mode: 'discussion', id: null };
  }

  // 11. Artistic Tasks page check (/tache, /taches, #tache, #/tache)
  if (
    path === '/tache' ||
    path.startsWith('/tache/') ||
    path === '/taches' ||
    path.startsWith('/taches/') ||
    hash === '#tache' ||
    hash === '#/tache' ||
    hash === '#taches' ||
    hash === '#/taches' ||
    searchParams.has('tache')
  ) {
    return { mode: 'tache', id: null };
  }

  return { mode: 'accueil', id: null };
};

const buildPathForRoute = (mode: ViewModeType, slugOrId?: string | null): string => {
  switch (mode) {
    case 'oeuvres':
      return '/oeuvres';
    case 'artistes':
      return '/artistes';
    case 'articles':
      return '/articles';
    case 'discussion':
      return '/discussion';
    case 'recherche':
      return '/recherche';
    case 'admin':
      return '/admin';
    case 'tache':
      return '/tache';
    case 'oeuvre-detail':
      return slugOrId ? `/oeuvre/${encodeURIComponent(slugOrId)}` : '/oeuvres';
    case 'artiste-detail':
      return slugOrId ? `/artiste/${encodeURIComponent(slugOrId)}` : '/artistes';
    case 'artiste-vip':
      return slugOrId ? `/artiste/${encodeURIComponent(slugOrId)}/vip` : '/artistes';
    case 'article-detail':
      return slugOrId ? `/article/${encodeURIComponent(slugOrId)}` : '/articles';
    case 'artbook-detail':
      return slugOrId ? `/artbook/${encodeURIComponent(slugOrId)}` : '/artistes';
    case 'accueil':
    default:
      return '/';
  }
};

const isLegacyRouteHash = (rawHash: string): boolean => {
  const hash = (rawHash || '').trim().toLowerCase();
  if (!hash || hash === '#') return false;
  if (hash.startsWith('#/')) return true;
  return [
    '#accueil',
    '#oeuvres',
    '#artistes',
    '#artists',
    '#articles',
    '#discussion',
    '#recherche',
    '#search',
    '#admin',
    '#tache',
    '#taches',
  ].includes(hash);
};

const upsertMetaTag = (selectorAttr: 'name' | 'property', key: string, content: string): void => {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${selectorAttr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(selectorAttr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertCanonicalLink = (href: string): void => {
  if (typeof document === 'undefined') return;
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
};

const upsertJsonLd = (schema: Record<string, unknown>): void => {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('ozi-dynamic-jsonld') as HTMLScriptElement | null;
  if (!el) {
    el = document.querySelector('script[type="application/ld+json"]') as HTMLScriptElement | null;
    if (el) el.id = 'ozi-dynamic-jsonld';
  }
  if (!el) {
    el = document.createElement('script');
    el.id = 'ozi-dynamic-jsonld';
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(schema);
};

const LEGACY_FAKE_SEED_SERIES_IDS = new Set([
  'arcane-zaun-abidjan',
  'dakar-drift',
  'gladiator-kolwezi',
  'kaguya-love-war',
  'kemet-legend',
  'la-vie-est-belle',
  'le-robot-sauvage',
  'neo-abidjan-2088',
  'ombre-baobab',
  'reine-ebene',
  'seigneur-anneaux-sahara',
  'series-1787959963374',
  'series-1790073139111',
  'simbba-twilight',
  'voyage-chihiro-ancestral'
]);

const FAKE_CHAPTER_LIKES = new Set([14200, 11300, 9800, 9200, 7800, 150]);
const FAKE_SUBMISSION_IDS = new Set(['sub-1', 'sub-2']);
const FAKE_REPORT_IDS = new Set(['rep-001', 'rep-002', 'rep-003']);
const FAKE_MOD_LOG_IDS = new Set(['log-001', 'log-002', 'log-003']);

function sanitizeLegacyFakeDataInLocalStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (localStorage.getItem('ozi_sanitized_fake_data_v1') === '1') return;

    const rawSeries = localStorage.getItem(STORAGE_KEYS.SERIES);
    if (rawSeries) {
      const parsed = JSON.parse(rawSeries);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.map((s: any) => {
          if (!s) return s;
          const isLegacySeed = LEGACY_FAKE_SEED_SERIES_IDS.has(s.id);
          const nextChapters = Array.isArray(s.chapters)
            ? s.chapters.map((ch: any) => ({
                ...ch,
                likesCount: isLegacySeed || FAKE_CHAPTER_LIKES.has(ch?.likesCount) ? 0 : (ch?.likesCount || 0)
              }))
            : [];
          if (isLegacySeed) {
            return {
              ...s,
              rating: 0,
              reviewsCount: 0,
              totalReads: 0,
              totalLikes: 0,
              chapters: nextChapters
            };
          }
          return { ...s, chapters: nextChapters };
        });
        localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(cleaned));
      }
    }

    const rawTeasers = localStorage.getItem(STORAGE_KEYS.TEASERS);
    if (rawTeasers) {
      const parsed = JSON.parse(rawTeasers);
      if (Array.isArray(parsed)) {
        const fakeTeaserIds = new Set(['teaser-1', 'teaser-2', 'teaser-3']);
        const fakeViews = new Set([94200, 68500, 41200]);
        const cleaned = parsed.map((t: any) =>
          t && (fakeTeaserIds.has(t.id) || fakeViews.has(t.viewsCount))
            ? { ...t, viewsCount: 0 }
            : t
        );
        localStorage.setItem(STORAGE_KEYS.TEASERS, JSON.stringify(cleaned));
      }
    }

    const rawPress = localStorage.getItem(STORAGE_KEYS.PRESS);
    if (rawPress) {
      const parsed = JSON.parse(rawPress);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.map((p: any) =>
          p && p.id === 'press-1' && typeof p.summary === 'string' && p.summary.includes('50 000 lecteurs actifs')
            ? {
                ...p,
                summary:
                  'La plateforme panafricaine de webtoons OZI lance sa nouvelle version mobile et son infrastructure de publication unifiée avec synchronisation Firestore temps réel.'
              }
            : p
        );
        localStorage.setItem(STORAGE_KEYS.PRESS, JSON.stringify(cleaned));
      }
    }

    const rawVersion = localStorage.getItem(STORAGE_KEYS.VERSION);
    if (rawVersion) {
      const parsed = JSON.parse(rawVersion);
      if (parsed && parsed.downloadsCount === 52450) {
        localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify({ ...parsed, downloadsCount: 0 }));
      }
    }

    const rawAnalytics = localStorage.getItem(STORAGE_KEYS.ANALYTICS);
    if (rawAnalytics) {
      const parsed = JSON.parse(rawAnalytics);
      if (
        parsed &&
        (parsed.totalReads === 1082500 ||
          parsed.totalUsers === 54320 ||
          parsed.apkDownloads === 52400 ||
          parsed.averageRating === 4.88)
      ) {
        localStorage.setItem(STORAGE_KEYS.ANALYTICS, JSON.stringify(INITIAL_ANALYTICS));
      }
    }

    const rawSubs = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
    if (rawSubs) {
      const parsed = JSON.parse(rawSubs);
      if (Array.isArray(parsed)) {
        localStorage.setItem(
          STORAGE_KEYS.SUBMISSIONS,
          JSON.stringify(parsed.filter((s: any) => s && !FAKE_SUBMISSION_IDS.has(s.id)))
        );
      }
    }

    const rawComments = localStorage.getItem(STORAGE_KEYS.COMMENTS);
    if (rawComments) {
      const parsed = JSON.parse(rawComments);
      if (Array.isArray(parsed)) {
        localStorage.setItem(
          STORAGE_KEYS.COMMENTS,
          JSON.stringify(parsed.filter((c: any) => c && !FAKE_REPORT_IDS.has(c.id)))
        );
      }
    }

    const rawLogs = localStorage.getItem(STORAGE_KEYS.MOD_LOGS);
    if (rawLogs) {
      const parsed = JSON.parse(rawLogs);
      if (Array.isArray(parsed)) {
        localStorage.setItem(
          STORAGE_KEYS.MOD_LOGS,
          JSON.stringify(parsed.filter((l: any) => l && !FAKE_MOD_LOG_IDS.has(l.id)))
        );
      }
    }

    const rawUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (rawUsers) {
      const parsed = JSON.parse(rawUsers);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.map((u: any) =>
          u && u.id === 'usr-001' && (u.coinsBalance === 99999 || u.readChaptersCount === 1420 || u.unlockedSeriesCount === 18)
            ? { ...u, coinsBalance: 0, readChaptersCount: 0, unlockedSeriesCount: 0 }
            : u
        );
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(cleaned));
      }
    }

    const rawAds = localStorage.getItem(STORAGE_KEYS.ADS);
    if (rawAds) {
      const parsed = JSON.parse(rawAds);
      if (Array.isArray(parsed)) {
        const fakeImpressions = new Set([142500, 89300, 210000]);
        const fakeClicks = new Set([8640, 5120, 14300]);
        const cleaned = parsed.map((a: any) =>
          a && (fakeImpressions.has(a.impressions) || fakeClicks.has(a.clicks))
            ? { ...a, impressions: 0, clicks: 0 }
            : a
        );
        localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(cleaned));
      }
    }

    localStorage.setItem('ozi_sanitized_fake_data_v1', '1');
  } catch {
    // Ignore localStorage sanitization errors
  }
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [_sanitizedOnce] = useState(() => {
    sanitizeLegacyFakeDataInLocalStorage();
    return true;
  });

  // Navigation & Page routing state
  const initialRoute = parseCurrentRoute();
  const [viewMode, setViewModeState] = useState<ViewModeType>(initialRoute.mode);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(initialRoute.mode === 'article-detail' ? initialRoute.id : null);
  const [selectedOeuvreId, setSelectedOeuvreId] = useState<string | null>(initialRoute.mode === 'oeuvre-detail' ? initialRoute.id : null);
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(
    initialRoute.mode === 'artiste-detail' || initialRoute.mode === 'artiste-vip' ? initialRoute.id : null
  );
  const [selectedArtbookId, setSelectedArtbookId] = useState<string | null>(initialRoute.mode === 'artbook-detail' ? initialRoute.id : null);
  const [isCatalogHydrated, setIsCatalogHydrated] = useState<boolean>(false);

  const [artists, setArtists] = useState<Artist[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ARTISTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const DEMO_IDS = new Set([
            'artist-kofi-mensah',
            'artist-tidiane-traore',
            'artist-nathalie-kouame',
            'artist-cherif-keita',
            'artist-fatou-sow',
            'artist-emeka-okafor',
            'artist-aissata-diallo',
            'artist-malick-sidibe-jr',
            'artist-zainab-al-mansoor',
            'artist-baba-kante'
          ]);
          return parsed.filter((a: any) => a && a.id && !DEMO_IDS.has(a.id));
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [artbooks, setArtbooks] = useState<Artbook[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ARTBOOKS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const DEMO_AB_IDS = new Set([
            'artbook-kemet-celeste',
            'artbook-gardiens-nil',
            'artbook-neo-abidjan-bible',
            'artbook-abidjan-neon-sketches',
            'artbook-reine-ebene-royaume',
            'artbook-soundiata-chroniques',
            'artbook-dakar-rouge-artbook',
            'artbook-lagos-mecha-design',
            'artbook-mami-wata-art',
            'artbook-sahel-souvenirs',
            'artbook-dakar-racers-garage'
          ]);
          return parsed.filter((ab: any) => ab && ab.id && !DEMO_AB_IDS.has(ab.id));
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [artbookDownloads, setArtbookDownloads] = useState<ArtbookDownloadRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ARTBOOK_DOWNLOADS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [artbookPurchases, setArtbookPurchases] = useState<ArtbookPurchaseRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ARTBOOK_PURCHASES);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeReaderSeries, setActiveReaderSeries] = useState<Series | null>(null);
  const [activeReaderChapter, setActiveReaderChapter] = useState<Chapter | null>(null);
  const [activeVideoTeaser, setActiveVideoTeaser] = useState<Teaser | null>(null);

  // Reader Firebase Authentication & Profile State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [readerProfile, setReaderProfile] = useState<ReaderProfile | null>(null);
  const [isReaderAuthLoading, setIsReaderAuthLoading] = useState<boolean>(true);
  const [lastCloudError, setLastCloudError] = useState<{ message: string; needsGoogleAuth: boolean; code?: string } | null>(null);
  const clearLastCloudError = useCallback(() => setLastCloudError(null), []);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ADMIN_ACCOUNTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed
            .filter((item: any) => item && typeof item.email === 'string')
            .map((item: any) => {
              const email = normalizeAdminEmail(item.email);
              const isOwner = isWilfriedEmail(email);
              return {
                ...item,
                id: email,
                email,
                role: isOwner ? ('w.s.k' as const) : (item.role || 'admin'),
                status: isOwner ? ('active' as const) : (item.status === 'suspended' ? 'suspended' : 'active'),
                permissions: Array.isArray(item.permissions) ? item.permissions : DEFAULT_OWNER_ADMIN_ACCOUNT.permissions,
              } as AdminAccountRecord;
            });
          const hasOwner = normalized.some((a) => isWilfriedEmail(a.email));
          return hasOwner ? normalized : [DEFAULT_OWNER_ADMIN_ACCOUNT, ...normalized];
        }
      }
    } catch {}
    return [DEFAULT_OWNER_ADMIN_ACCOUNT];
  });
  const adminAccountsRef = useRef<AdminAccountRecord[]>(adminAccounts);
  useEffect(() => {
    adminAccountsRef.current = adminAccounts;
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_ACCOUNTS, JSON.stringify(adminAccounts));
    } catch {}
  }, [adminAccounts]);

  const [blockedEmails, setBlockedEmails] = useState<BlockedEmailRecord[]>(() => readCachedBlockedEmails());
  const blockedEmailsRef = useRef<BlockedEmailRecord[]>(blockedEmails);
  useEffect(() => {
    blockedEmailsRef.current = blockedEmails;
  }, [blockedEmails]);
  const [isCurrentUserBlocked, setIsCurrentUserBlocked] = useState<boolean>(false);

  const firebaseAuthEmail = currentUser?.email || null;
  const isFirebaseAdminConnected = Boolean(
    firebaseAuthEmail &&
      (isWilfriedEmail(firebaseAuthEmail) ||
        adminAccounts.some(
          (a) =>
            normalizeAdminEmail(a.email) === normalizeAdminEmail(firebaseAuthEmail) &&
            a.status === 'active'
        ))
  );
  const isFirebaseAdminConnectedRef = useRef<boolean>(isFirebaseAdminConnected);
  useEffect(() => { isFirebaseAdminConnectedRef.current = isFirebaseAdminConnected; }, [isFirebaseAdminConnected]);

  const loadStoredIdSet = (key: string): Set<string> => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      const set = new Set<string>();
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (id && typeof id === 'string') {
            const trimmed = id.trim();
            if (trimmed) {
              set.add(trimmed);
              set.add(trimmed.toLowerCase());
            }
          }
        });
      }
      return set;
    } catch {
      return new Set<string>();
    }
  };

  const deletedArtistIdsRef = useRef<Set<string>>(loadStoredIdSet(STORAGE_KEYS.DELETED_ARTISTS));
  const deletedArtbookIdsRef = useRef<Set<string>>(loadStoredIdSet(STORAGE_KEYS.DELETED_ARTBOOKS));
  const deletedSeriesIdsRef = useRef<Set<string>>(loadStoredIdSet(STORAGE_KEYS.DELETED_SERIES));

  const artistsRef = useRef<Artist[]>(artists);
  const artbooksRef = useRef<Artbook[]>(artbooks);
  useEffect(() => { artistsRef.current = artists; }, [artists]);
  useEffect(() => { artbooksRef.current = artbooks; }, [artbooks]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalInitialTab, setProfileModalInitialTab] = useState<'profile' | 'gallery' | 'artbooks'>('profile');
  const [discussionChannel, setDiscussionChannel] = useState<'discussion' | 'galerie'>('discussion');
  const [isCartModalOpen, setIsCartModalOpen] = useState<boolean>(false);

  const openAuthModal = useCallback((tab: 'login' | 'register' | 'forgot' = 'login') => {
    setAuthModalInitialTab(tab);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const openProfileModal = useCallback((tab: 'profile' | 'gallery' | 'artbooks' = 'profile') => {
    setProfileModalInitialTab(tab);
    setIsProfileModalOpen(true);
  }, []);

  const closeProfileModal = useCallback(() => {
    setIsProfileModalOpen(false);
  }, []);

  const openCartModal = useCallback(() => {
    setIsCartModalOpen(true);
  }, []);

  const closeCartModal = useCallback(() => {
    setIsCartModalOpen(false);
  }, []);

  // Listen to Firebase Auth state for Readers
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setCurrentUser(firebaseUser);
      setIsAuthReady(true);
      if (firebaseUser) {
        try {
          const profile = await fetchOrCreateReaderProfile(firebaseUser);
          setReaderProfile(profile);
          if (profile) {
            const isWilfried = isWilfriedEmail(profile.email);
            const matchedAdminRecord =
              adminAccountsRef.current.find(
                (a) =>
                  normalizeAdminEmail(a.email) === normalizeAdminEmail(profile.email) &&
                  a.status === 'active'
              ) || (await fetchMyAdminAccountRecord(profile.email));
            const derivedStaffRole = isWilfried
              ? ('w.s.k' as const)
              : matchedAdminRecord && matchedAdminRecord.status === 'active'
              ? mapAdminRoleToUserRole(matchedAdminRecord.role)
              : null;

            if (matchedAdminRecord && matchedAdminRecord.status === 'active') {
              setAdminAccounts((prev) => {
                const exists = prev.some(
                  (a) => normalizeAdminEmail(a.email) === normalizeAdminEmail(matchedAdminRecord.email)
                );
                const updatedItem: AdminAccountRecord = {
                  ...matchedAdminRecord,
                  userId: profile.uid,
                  photoURL: profile.photoURL || matchedAdminRecord.photoURL,
                  name: matchedAdminRecord.name || profile.displayName || 'Administrateur OZI',
                };
                return exists
                  ? prev.map((a) =>
                      normalizeAdminEmail(a.email) === normalizeAdminEmail(matchedAdminRecord.email)
                        ? updatedItem
                        : a
                    )
                  : [...prev, updatedItem];
              });
            }

            setUsers((prev) => {
              const alreadyExists = prev.some(u => u.id === profile.uid || (u.email && u.email.toLowerCase() === profile.email.toLowerCase()));
              if (alreadyExists) {
                return prev.map(u => (u.id === profile.uid || (u.email && u.email.toLowerCase() === profile.email.toLowerCase())) ? {
                  ...u,
                  id: profile.uid,
                  name: profile.displayName || u.name,
                  email: profile.email || u.email,
                  avatarUrl: profile.photoURL || u.avatarUrl,
                  ...(derivedStaffRole ? { role: derivedStaffRole } : {})
                } : u);
              }
              const newUser: UserAccount = {
                id: profile.uid,
                email: profile.email,
                name: profile.displayName || 'Lecteur Ozi',
                avatarUrl: profile.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${profile.uid}`,
                role: derivedStaffRole || 'reader',
                coinsBalance: 0,
                isVip: false,
                isBanned: false,
                country: 'Côte d\'Ivoire',
                joinedAt: profile.createdAt || new Date().toISOString(),
                lastActiveAt: profile.updatedAt || new Date().toISOString(),
                readChaptersCount: 0,
                unlockedSeriesCount: 0
              };
              return [...prev, newUser];
            });
          }
        } catch (err) {
          console.warn('Reader profile load note:', err);
        }
      } else {
        setReaderProfile(null);
      }
      setIsReaderAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInReaderWithGoogleAction = useCallback(async () => {
    const res = await signInReaderWithGoogle();
    if (res.success && res.profile) {
      setReaderProfile(res.profile);
      setIsAuthModalOpen(false);
    }
    return res;
  }, []);

  const signInReaderWithEmailAction = useCallback(async (email: string, pass: string) => {
    const res = await signInReaderWithEmail(email, pass);
    if (res.success && res.profile) {
      setReaderProfile(res.profile);
      setIsAuthModalOpen(false);
    }
    return res;
  }, []);

  const signUpReaderWithEmailAction = useCallback(async (name: string, email: string, pass: string, photoURL?: string) => {
    const res = await signUpReaderWithEmail(name, email, pass, photoURL);
    if (res.success && res.profile) {
      setReaderProfile(res.profile);
      setIsAuthModalOpen(false);
    }
    return res;
  }, []);

  const sendReaderPasswordResetAction = useCallback(async (email: string) => {
    return await sendReaderPasswordReset(email);
  }, []);

  const logoutReaderAction = useCallback(async () => {
    await signOutReader();
    setCurrentUser(null);
    setReaderProfile(null);
    setIsProfileModalOpen(false);
  }, []);

  const updateReaderProfileDataAction = useCallback(async (updates: { displayName?: string; bio?: string; photoURL?: string }) => {
    if (!currentUser) return { success: false, error: 'Non authentifié' };
    const res = await updateReaderProfileInDb(currentUser.uid, updates);
    if (res.success) {
      setReaderProfile(prev => prev ? ({ ...prev, ...updates, updatedAt: new Date().toISOString() }) : null);
      if (updates.photoURL !== undefined || updates.displayName !== undefined) {
        setUsers(prev =>
          prev.map(u =>
            u.id === currentUser.uid
              ? {
                  ...u,
                  name: updates.displayName !== undefined ? updates.displayName : u.name,
                  avatarUrl: updates.photoURL !== undefined ? updates.photoURL : u.avatarUrl,
                }
              : u
          )
        );
      }
    }
    return res;
  }, [currentUser]);

  // Premium Subscriptions State
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isVerifyingPaystackCallback, setIsVerifyingPaystackCallback] = useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return Boolean(
      window.location.pathname.includes('/paystack/callback') ||
      window.location.hash.includes('/paystack/callback') ||
      sp.get('reference') ||
      sp.get('trxref') ||
      sp.get('ref')
    );
  });
  const [vipAccessRefreshKey, setVipAccessRefreshKey] = useState(0);
  const [userSubscriptions, setUserSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [paystackToast, setPaystackToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
    workTitle?: string;
    paymentType?: 'work_pass' | 'artbook_purchase' | 'coin_pack';
    artbookId?: string;
  } | null>(null);
  const processedPaystackRefsRef = useRef<Set<string>>(new Set());

  const refreshUserSubscriptions = useCallback(async () => {
    if (currentUser?.uid) {
      const subs = await fetchUserSubscriptions(currentUser.uid);
      setUserSubscriptions(subs);
    }
  }, [currentUser]);

  const [validatedArtbookNotification, setValidatedArtbookNotification] = useState<{
    artbookId: string;
    artbookTitle: string;
    artistName: string;
    priceXof: number;
    userName: string;
    userEmail: string;
    transactionRef: string;
  } | null>(null);

  const clearValidatedArtbookNotification = useCallback(() => {
    setValidatedArtbookNotification(null);
  }, []);

  // Helper to mark a verified artbook purchase as completed & unlocked in state/localStorage
  const upsertVerifiedArtbookPurchaseLocal = useCallback((rawPurchase: Partial<ArtbookPurchaseRecord> & {
    artbookId: string;
    paymentReference: string;
  }) => {
    if (!rawPurchase.artbookId) return;
    setArtbookPurchases((prev) => {
      const ref = rawPurchase.paymentReference;
      const existingIdx = prev.findIndex(
        (p) =>
          (ref && p.paymentReference === ref) ||
          (rawPurchase.id && p.id === rawPurchase.id)
      );
      const matchedAb = (artbooksRef.current || []).find(
        (a) => a.id === rawPurchase.artbookId || a.slug === rawPurchase.artbookId
      );
      const nextRecord: ArtbookPurchaseRecord = {
        id: rawPurchase.id || (existingIdx >= 0 ? prev[existingIdx].id : `pur_${ref || Date.now()}`),
        artbookId: rawPurchase.artbookId,
        artbookTitle: rawPurchase.artbookTitle || matchedAb?.title || (existingIdx >= 0 ? prev[existingIdx].artbookTitle : 'Artbook OZI'),
        artistName: rawPurchase.artistName || matchedAb?.artistName || (existingIdx >= 0 ? prev[existingIdx].artistName : 'Artiste OZI'),
        priceXof: Number(rawPurchase.priceXof ?? matchedAb?.price ?? (existingIdx >= 0 ? prev[existingIdx].priceXof : 0)),
        userName: rawPurchase.userName || (existingIdx >= 0 ? prev[existingIdx].userName : 'Lecteur OZI'),
        userEmail: rawPurchase.userEmail || (existingIdx >= 0 ? prev[existingIdx].userEmail : ''),
        userPhone: rawPurchase.userPhone || '',
        paymentGateway: 'paystack',
        paymentReference: ref,
        status: 'completed',
        purchasedAt: rawPurchase.purchasedAt || (existingIdx >= 0 ? prev[existingIdx].purchasedAt : new Date().toISOString()),
        downloadAuthorized: true,
        userId: rawPurchase.userId || (existingIdx >= 0 ? prev[existingIdx].userId : undefined),
      };

      if (existingIdx >= 0) {
        const clone = [...prev];
        clone[existingIdx] = nextRecord;
        return clone;
      }
      return [nextRecord, ...prev];
    });
  }, []);

  // Load subscriptions & server artbook purchases on user change
  useEffect(() => {
    if (currentUser?.uid) {
      fetchUserSubscriptions(currentUser.uid).then(setUserSubscriptions);
      fetchUserArtbookPurchases(currentUser.uid).then((serverPurchases) => {
        if (!Array.isArray(serverPurchases) || serverPurchases.length === 0) return;
        serverPurchases.forEach((raw: any) => {
          const st = String(raw.status || '').toLowerCase();
          if (st === 'active' || st === 'completed' || raw.downloadAuthorized) {
            upsertVerifiedArtbookPurchaseLocal({
              id: raw.id || raw.purchaseId,
              artbookId: raw.artbookId,
              artbookTitle: raw.artbookTitle,
              artistName: raw.artistName,
              priceXof: Number(raw.priceXof ?? raw.amount ?? 0),
              userName: raw.userName || currentUser.displayName || 'Lecteur OZI',
              userEmail: raw.userEmail || raw.customerEmail || currentUser.email || '',
              paymentReference: raw.paymentReference || raw.paystackReference || '',
              purchasedAt: raw.purchasedAt || raw.createdAt,
              userId: raw.userId || raw.uid || currentUser.uid,
            });
          }
        });
      });
    } else {
      setUserSubscriptions([]);
    }
  }, [currentUser, upsertVerifiedArtbookPurchaseLocal]);

  const recoverArtbookPurchasesByEmail = useCallback(async (email: string): Promise<{ success: boolean; count: number; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return {
        success: false,
        count: 0,
        message: 'Veuillez saisir une adresse e-mail valide.',
      };
    }

    const res = await fetchArtbookPurchasesByEmail(cleanEmail);
    if (!res.success) {
      return {
        success: false,
        count: 0,
        message: res.message || 'Impossible de rechercher vos achats pour le moment.',
      };
    }

    const found = res.purchases || [];
    if (found.length === 0) {
      return {
        success: true,
        count: 0,
        message: `Aucun achat Paystack confirmé trouvé pour ${cleanEmail}.`,
      };
    }

    found.forEach((raw: any) => {
      const resolvedArtbookId = raw.artbookId || '';
      if (!resolvedArtbookId) return;
      upsertVerifiedArtbookPurchaseLocal({
        id: raw.id || raw.purchaseId,
        artbookId: resolvedArtbookId,
        artbookTitle: raw.artbookTitle,
        artistName: raw.artistName,
        priceXof: Number(raw.priceXof ?? raw.amount ?? 0),
        userName: raw.userName || currentUser?.displayName || 'Lecteur OZI',
        userEmail: raw.userEmail || raw.customerEmail || cleanEmail,
        paymentReference: raw.paymentReference || raw.paystackReference || '',
        purchasedAt: raw.purchasedAt || raw.createdAt,
        userId: raw.userId || raw.uid,
      });
    });

    return {
      success: true,
      count: found.length,
      message: found.length === 1
        ? '1 artbook payé retrouvé et ajouté à votre panier !'
        : `${found.length} artbooks payés retrouvés et ajoutés à votre panier !`,
    };
  }, [currentUser, upsertVerifiedArtbookPurchaseLocal]);

  // Automatic detection of Paystack redirect callback parameters (?reference=... or ?trxref=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash || '';
    const hashQuery = rawHash.includes('?') ? rawHash.split('?').slice(1).join('?') : '';
    const hashParams = new URLSearchParams(hashQuery);

    const reference =
      searchParams.get('reference') ||
      searchParams.get('trxref') ||
      searchParams.get('ref') ||
      hashParams.get('reference') ||
      hashParams.get('trxref') ||
      hashParams.get('ref');

    if (!reference) {
      setIsVerifyingPaystackCallback(false);
      return;
    }
    if (processedPaystackRefsRef.current.has(reference)) return;

    // Wait for Firebase Auth session hydration before locking & verifying the callback
    if (!isAuthReady) {
      setIsVerifyingPaystackCallback(true);
      return;
    }

    processedPaystackRefsRef.current.add(reference);
    setIsVerifyingPaystackCallback(true);

    let pendingArtbook: any = null;
    try {
      const rawPending = localStorage.getItem('ozi_pending_paystack_artbook');
      if (rawPending) pendingArtbook = JSON.parse(rawPending);
    } catch {}

    const urlType = (searchParams.get('type') || hashParams.get('type') || '').trim();
    const urlSlug = (searchParams.get('slug') || hashParams.get('slug') || '').trim();
    const urlTarget = (
      searchParams.get('target') ||
      hashParams.get('target') ||
      searchParams.get('artbookId') ||
      hashParams.get('artbookId') ||
      searchParams.get('workId') ||
      hashParams.get('workId') ||
      ''
    ).trim();

    let pendingArtistSub: {
      artistId?: string;
      artistSlug?: string;
      artistName?: string;
      uid?: string;
    } | null = null;
    try {
      const rawPendingArtist = localStorage.getItem('ozi_pending_paystack_artist_sub');
      if (rawPendingArtist) pendingArtistSub = JSON.parse(rawPendingArtist);
    } catch {}

    let inferredType: 'work_pass' | 'artbook_purchase' | 'coin_pack' | 'artist_subscription' | 'merch_purchase' | undefined;
    if (
      urlType === 'artbook_purchase' ||
      urlType === 'work_pass' ||
      urlType === 'coin_pack' ||
      urlType === 'artist_subscription' ||
      urlType === 'merch_purchase'
    ) {
      inferredType = urlType;
    } else if (reference.startsWith('ozi_art_') || (pendingArtbook && pendingArtbook.reference === reference)) {
      inferredType = 'artbook_purchase';
    } else if (reference.startsWith('ozi_merch_')) {
      inferredType = 'merch_purchase';
    } else if (reference.startsWith('ozi_coin_')) {
      inferredType = 'coin_pack';
    } else if (reference.startsWith('ozi_sub_')) {
      inferredType = pendingArtistSub ? 'artist_subscription' : 'work_pass';
    }

    const effectiveTarget =
      urlTarget ||
      (pendingArtbook && pendingArtbook.reference === reference ? pendingArtbook.artbookId : '') ||
      (pendingArtistSub?.artistId || '') ||
      selectedOeuvreId ||
      '';

    const effectiveUid =
      currentUser?.uid ||
      (pendingArtbook && pendingArtbook.reference === reference ? pendingArtbook.uid : '') ||
      pendingArtistSub?.uid ||
      undefined;

    (async () => {
      try {
        const res = await verifyPaystackPayment(
          reference,
          effectiveUid,
          effectiveTarget || undefined,
          inferredType
        );

        const resolvedType =
          (res.paymentType as 'work_pass' | 'artbook_purchase' | 'coin_pack' | 'artist_subscription' | 'merch_purchase' | undefined) ||
          inferredType ||
          (res.purchase ? 'artbook_purchase' : 'work_pass');

        if (res.success && res.verified) {
          if (resolvedType === 'artbook_purchase') {
            const p = res.purchase || {};
            const resolvedArtbookId = p.artbookId || effectiveTarget || pendingArtbook?.artbookId || '';
            const matchedAb = (artbooksRef.current || []).find(
              (a) => a.id === resolvedArtbookId || a.slug === resolvedArtbookId
            );
            const title = p.artbookTitle || pendingArtbook?.artbookTitle || matchedAb?.title || 'Artbook OZI';

            if (resolvedArtbookId) {
              const verifiedUserName = p.userName || pendingArtbook?.userName || currentUser?.displayName || 'Lecteur OZI';
              const verifiedUserEmail = p.userEmail || p.customerEmail || pendingArtbook?.userEmail || currentUser?.email || '';
              const verifiedPriceXof = Number(p.priceXof ?? p.amount ?? pendingArtbook?.priceXof ?? matchedAb?.price ?? 0);
              const verifiedRef = p.paymentReference || p.paystackReference || reference;
              const verifiedArtistName = p.artistName || pendingArtbook?.artistName || matchedAb?.artistName || 'Artiste OZI';

              upsertVerifiedArtbookPurchaseLocal({
                id: p.id || p.purchaseId || pendingArtbook?.purchaseId,
                artbookId: resolvedArtbookId,
                artbookTitle: title,
                artistName: verifiedArtistName,
                priceXof: verifiedPriceXof,
                userName: verifiedUserName,
                userEmail: verifiedUserEmail,
                paymentReference: verifiedRef,
                purchasedAt: p.purchasedAt || new Date().toISOString(),
                userId: p.userId || p.uid || currentUser?.uid,
              });

              setValidatedArtbookNotification({
                artbookId: resolvedArtbookId,
                artbookTitle: title,
                artistName: verifiedArtistName,
                priceXof: verifiedPriceXof,
                userName: verifiedUserName,
                userEmail: verifiedUserEmail,
                transactionRef: verifiedRef,
              });
            }

            try {
              localStorage.removeItem('ozi_pending_paystack_artbook');
            } catch {}

            setPaystackToast({
              visible: true,
              type: 'success',
              paymentType: 'artbook_purchase',
              artbookId: resolvedArtbookId,
              workTitle: title,
              message: '🎉 Paiement validé ! Téléchargement PDF & EPUB lancé et artbook ajouté à votre panier.',
            });

            if (resolvedArtbookId) {
              const targetSlug = matchedAb?.slug || resolvedArtbookId;
              setSelectedArtbookId(targetSlug);
              setViewModeState('artbook-detail');
              window.history.replaceState(
                { viewMode: 'artbook-detail', id: targetSlug },
                document.title,
                `/artbook/${encodeURIComponent(targetSlug)}`
              );
              return;
            }
          } else if (resolvedType === 'merch_purchase') {
            const targetArtistSlug = urlSlug || (artistsRef.current?.[0]?.slug) || 'wil-soleil-k';
            setPaystackToast({
              visible: true,
              type: 'success',
              paymentType: 'artbook_purchase',
              workTitle: res.purchase?.merchTitle || 'Article Merch',
              message: '🎉 Commande Merch confirmée avec succès ! Merci pour votre soutien.',
            });
            setSelectedArtistId(targetArtistSlug);
            setViewModeState('artiste-detail');
            window.history.replaceState(
              { viewMode: 'artiste-detail', id: targetArtistSlug },
              document.title,
              `/artiste/${encodeURIComponent(targetArtistSlug)}`
            );
            return;
          } else if (resolvedType === 'artist_subscription' || (pendingArtistSub && (!resolvedType || resolvedType === 'work_pass'))) {
            const matchedArtist = (artistsRef.current || []).find(
              (a) =>
                a.id === (res.subscription?.workId || effectiveTarget || pendingArtistSub?.artistId) ||
                a.slug === (pendingArtistSub?.artistSlug || urlSlug || effectiveTarget)
            );
            const targetArtistSlug =
              matchedArtist?.slug || pendingArtistSub?.artistSlug || urlSlug || 'wil-soleil-k';
            const targetArtistName =
              matchedArtist?.name || pendingArtistSub?.artistName || 'Wil Soleil K';

            try {
              localStorage.removeItem('ozi_pending_paystack_artist_sub');
            } catch {}

            await refreshUserSubscriptions().catch(() => {});
            setVipAccessRefreshKey((k) => k + 1);

            setPaystackToast({
              visible: true,
              type: 'success',
              paymentType: 'work_pass',
              workTitle: `PREMIUM + · ${targetArtistName}`,
              message: `🎉 Abonnement actif ! Bienvenue dans l'espace membre VIP de ${targetArtistName}.`,
            });

            setSelectedArtistId(targetArtistSlug);
            setViewModeState('artiste-vip');
            window.history.replaceState(
              { viewMode: 'artiste-vip', id: targetArtistSlug },
              document.title,
              `/artiste/${encodeURIComponent(targetArtistSlug)}/vip`
            );
            return;
          } else {
            setPaystackToast({
              visible: true,
              type: 'success',
              paymentType: 'artbook_purchase',
              workTitle: res.subscription?.workTitle,
              message: '🎉 Paiement confirmé avec succès !',
            });
            const resolvedWorkId = res.subscription?.workId || effectiveTarget;
            if (resolvedWorkId) {
              const matchedSeries = (seriesRef.current || []).find(
                (s) => s.id === resolvedWorkId || s.slug === resolvedWorkId
              );
              const targetSlug = matchedSeries?.slug || resolvedWorkId;
              setSelectedOeuvreId(targetSlug);
              setViewModeState('oeuvre-detail');
              window.history.replaceState(
                { viewMode: 'oeuvre-detail', id: targetSlug },
                document.title,
                `/oeuvre/${encodeURIComponent(targetSlug)}`
              );
              return;
            }
          }
        } else if (resolvedType === 'artbook_purchase' && effectiveTarget) {
          setPaystackToast({
            visible: true,
            type: 'info',
            paymentType: 'artbook_purchase',
            artbookId: effectiveTarget,
            message: 'Paiement annulé ou en attente de validation.',
          });
          const matchedAb = (artbooksRef.current || []).find(
            (a) => a.id === effectiveTarget || a.slug === effectiveTarget
          );
          const targetSlug = matchedAb?.slug || effectiveTarget;
          setSelectedArtbookId(targetSlug);
          setViewModeState('artbook-detail');
          window.history.replaceState(
            { viewMode: 'artbook-detail', id: targetSlug },
            document.title,
            `/artbook/${encodeURIComponent(targetSlug)}`
          );
          return;
        } else if (resolvedType === 'artist_subscription' || pendingArtistSub || resolvedType === 'merch_purchase') {
          const targetArtistSlug =
            urlSlug || pendingArtistSub?.artistSlug || (artistsRef.current?.[0]?.slug) || 'wil-soleil-k';
          try {
            localStorage.removeItem('ozi_pending_paystack_artist_sub');
          } catch {}
          setPaystackToast({
            visible: true,
            type: 'info',
            paymentType: resolvedType === 'artist_subscription' ? 'work_pass' : 'artbook_purchase',
            message: 'Paiement annulé ou en attente de validation.',
          });
          setSelectedArtistId(targetArtistSlug);
          setViewModeState('artiste-detail');
          window.history.replaceState(
            { viewMode: 'artiste-detail', id: targetArtistSlug },
            document.title,
            `/artiste/${encodeURIComponent(targetArtistSlug)}`
          );
          return;
        }

        // Nettoyage propre de l'URL de callback si aucune redirection spécifique n'a eu lieu
        if (rawHash.includes('/paystack/callback') || window.location.pathname.includes('/paystack/callback')) {
          window.history.replaceState({ viewMode: 'accueil', id: null }, document.title, '/');
          setViewModeState('accueil');
        } else {
          window.history.replaceState({}, document.title, window.location.pathname || '/');
        }
      } catch (err) {
        console.error('[DataContext] Error processing Paystack callback:', err);
      } finally {
        setIsVerifyingPaystackCallback(false);
      }
    })();
  }, [isAuthReady, currentUser, selectedOeuvreId, upsertVerifiedArtbookPurchaseLocal, refreshUserSubscriptions]);

  // Record free artbook download
  const recordArtbookDownload = useCallback(async (record: ArtbookDownloadRecord) => {
    setArtbookDownloads(prev => [record, ...prev]);
    setArtbooks(prev => prev.map(a => a.id === record.artbookId ? { ...a, downloadsCount: (a.downloadsCount || 0) + 1 } : a));
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await recordArtbookDownloadInFirestore(fb.db, record);
      }
    } catch (err) {
      console.warn('Sync download to Firestore notice:', err);
    }
    return true;
  }, []);

  // Record paid artbook purchase in local pending UI state (authoritative verification occurs server-side via Paystack)
  const recordArtbookPurchase = useCallback(async (record: ArtbookPurchaseRecord) => {
    setArtbookPurchases(prev => [record, ...prev]);
    return true;
  }, []);

  // Verify paid artbook purchase via backend Paystack / read-only Firestore check
  const verifyArtbookPurchaseAction = useCallback(async (purchaseId: string, reference: string) => {
    try {
      const serverCheck = await verifyPaystackPayment(reference, currentUser?.uid, undefined, 'artbook_purchase');
      if (serverCheck.success && serverCheck.verified) {
        setArtbookPurchases(prev => prev.map(p => (p.id === purchaseId || p.paymentReference === reference) ? { ...p, status: 'completed', downloadAuthorized: true } : p));
        return { verified: true, downloadAuthorized: true };
      }

      const fb = initializeFirebaseCustom();
      if (fb.db) {
        const res = await verifyArtbookPurchaseInFirestore(fb.db, purchaseId, reference);
        if (res.verified && res.downloadAuthorized) {
          setArtbookPurchases(prev => prev.map(p => p.id === purchaseId ? { ...p, status: 'completed', downloadAuthorized: true } : p));
          return res;
        }
      }
    } catch (err) {
      console.warn('Verify purchase error:', err);
    }
    return { verified: false, downloadAuthorized: false };
  }, [currentUser?.uid]);

  const persistArtistsLocally = useCallback((nextArtists: Artist[]) => {
    artistsRef.current = nextArtists;
    setArtists(nextArtists);
    try {
      localStorage.setItem(STORAGE_KEYS.ARTISTS, JSON.stringify(nextArtists));
    } catch (storageErr) {
      console.warn('Unable to persist artists to localStorage:', storageErr);
    }
  }, []);

  const persistArtbooksLocally = useCallback((nextArtbooks: Artbook[]) => {
    artbooksRef.current = nextArtbooks;
    setArtbooks(nextArtbooks);
    try {
      localStorage.setItem(STORAGE_KEYS.ARTBOOKS, JSON.stringify(nextArtbooks));
    } catch (storageErr) {
      console.warn('Unable to persist artbooks to localStorage:', storageErr);
    }
  }, []);

  const addArtist = useCallback(async (artistData: Omit<Artist, 'id' | 'slug' | 'createdAt'>): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const slug = artistData.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newArtist: Artist = {
      ...artistData,
      photoUrl: normalizeImageUrl(artistData.photoUrl),
      bannerAvatarUrl: artistData.bannerAvatarUrl ? normalizeImageUrl(artistData.bannerAvatarUrl) : '',
      bannerUrl: artistData.bannerUrl ? normalizeImageUrl(artistData.bannerUrl) : '',
      id: `artist-${slug}-${Date.now().toString(36)}`,
      slug: slug || `artist-${Date.now().toString(36)}`,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    const previousArtists = artistsRef.current;
    const nextArtists = [newArtist, ...previousArtists];
    persistArtistsLocally(nextArtists);

    const srvRes = await pushStudioDataPatch({
      artists: nextArtists,
      deletedArtistIds: Array.from(deletedArtistIdsRef.current)
    });

    if (srvRes.unauthorized) {
      persistArtistsLocally(previousArtists);
      clearInMemoryServerToken();
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    let firestoreSaved = false;
    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          const fbRes = await syncArtistToFirestoreDetailed(fb.db, newArtist);
          firestoreSaved = fbRes.success;
        }
      } catch {}
    }

    if (!srvRes.success && !firestoreSaved) {
      persistArtistsLocally(previousArtists);
      setLastCloudError({
        message: srvRes.error || 'Impossible d\'enregistrer sur le serveur. Veuillez réessayer.',
        needsGoogleAuth: false
      });
      return false;
    }

    setLastCloudError(null);
    return true;
  }, [persistArtistsLocally]);

  const updateArtist = useCallback(async (id: string, updates: Partial<Artist>): Promise<boolean> => {
    const previousArtists = artistsRef.current;
    const existing = previousArtists.find(a => a.id === id);
    if (!existing) {
      setLastCloudError({
        message: 'Artiste introuvable dans la session actuelle.',
        needsGoogleAuth: false
      });
      return false;
    }
    const nextBannerAvatarRaw = updates.bannerAvatarUrl !== undefined ? updates.bannerAvatarUrl : existing.bannerAvatarUrl;
    const nextBannerRaw = updates.bannerUrl !== undefined ? updates.bannerUrl : existing.bannerUrl;
    const updatedArtist: Artist = {
      ...existing,
      ...updates,
      photoUrl: normalizeImageUrl(updates.photoUrl !== undefined ? updates.photoUrl : existing.photoUrl),
      bannerAvatarUrl: nextBannerAvatarRaw ? normalizeImageUrl(nextBannerAvatarRaw) : '',
      bannerUrl: nextBannerRaw ? normalizeImageUrl(nextBannerRaw) : '',
      updatedAt: new Date().toISOString()
    };
    const nextArtists = previousArtists.map(a => (a.id === id ? updatedArtist : a));
    persistArtistsLocally(nextArtists);

    const srvRes = await pushStudioDataPatch({
      artists: nextArtists,
      deletedArtistIds: Array.from(deletedArtistIdsRef.current)
    });

    if (srvRes.unauthorized) {
      persistArtistsLocally(previousArtists);
      clearInMemoryServerToken();
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    let firestoreSaved = false;
    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          const fbRes = await syncArtistToFirestoreDetailed(fb.db, updatedArtist);
          firestoreSaved = fbRes.success;
        }
      } catch {}
    }

    if (!srvRes.success && !firestoreSaved) {
      persistArtistsLocally(previousArtists);
      setLastCloudError({
        message: srvRes.error || 'Impossible d\'enregistrer les modifications sur le serveur.',
        needsGoogleAuth: false
      });
      return false;
    }

    setLastCloudError(null);
    return true;
  }, [persistArtistsLocally]);

  const deleteArtist = useCallback(async (id: string): Promise<boolean> => {
    const target = artistsRef.current.find(a => a.id === id);
    deletedArtistIdsRef.current.add(id);
    deletedArtistIdsRef.current.add(id.toLowerCase());
    if (target?.slug) {
      deletedArtistIdsRef.current.add(target.slug);
      deletedArtistIdsRef.current.add(target.slug.toLowerCase());
    }
    const deletedArr = Array.from(deletedArtistIdsRef.current);
    try {
      localStorage.setItem(STORAGE_KEYS.DELETED_ARTISTS, JSON.stringify(deletedArr));
    } catch {}

    const nextArtists = artistsRef.current.filter(a => a.id !== id);
    persistArtistsLocally(nextArtists);

    const srvRes = await pushStudioDataPatch({
      artists: nextArtists,
      deletedArtistIds: deletedArr
    });
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await deleteArtistFromFirestoreDetailed(fb.db, id).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, [persistArtistsLocally]);

  const addArtbook = useCallback(async (artbookData: Omit<Artbook, 'id' | 'slug' | 'downloadsCount' | 'createdAt'>): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const slug = artbookData.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newArtbook: Artbook = {
      ...artbookData,
      coverUrl: normalizeImageUrl(artbookData.coverUrl),
      alternateCoverUrl: artbookData.alternateCoverUrl ? normalizeImageUrl(artbookData.alternateCoverUrl) : '',
      id: `artbook-${slug}-${Date.now().toString(36)}`,
      slug: slug || `artbook-${Date.now().toString(36)}`,
      downloadsCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    const nextArtbooks = [newArtbook, ...artbooksRef.current];
    persistArtbooksLocally(nextArtbooks);

    let updatedLinkedArtist: Artist | null = null;
    let nextArtists = artistsRef.current;
    if (newArtbook.artistId) {
      nextArtists = artistsRef.current.map(a => {
        if (a.id === newArtbook.artistId && !(a.artbookIds || []).includes(newArtbook.id)) {
          updatedLinkedArtist = {
            ...a,
            artbookIds: [...(a.artbookIds || []), newArtbook.id],
            updatedAt: nowIso
          };
          return updatedLinkedArtist;
        }
        return a;
      });
      if (updatedLinkedArtist) {
        persistArtistsLocally(nextArtists);
      }
    }

    const patch: Record<string, unknown> = {
      artbooks: nextArtbooks,
      deletedArtbookIds: Array.from(deletedArtbookIdsRef.current)
    };
    if (updatedLinkedArtist) {
      patch.artists = nextArtists;
    }

    const srvRes = await pushStudioDataPatch(patch);
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          if (updatedLinkedArtist) {
            await syncArtistToFirestoreDetailed(fb.db, updatedLinkedArtist).catch(() => {});
          }
          await syncArtbookToFirestoreDetailed(fb.db, newArtbook).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, [persistArtbooksLocally, persistArtistsLocally]);

  const updateArtbook = useCallback(async (id: string, updates: Partial<Artbook>): Promise<boolean> => {
    const existing = artbooksRef.current.find(a => a.id === id);
    if (!existing) {
      setLastCloudError({
        message: 'Artbook introuvable dans la session actuelle.',
        needsGoogleAuth: false
      });
      return false;
    }
    const updatedArtbook: Artbook = {
      ...existing,
      ...updates,
      coverUrl: normalizeImageUrl(updates.coverUrl !== undefined ? updates.coverUrl : existing.coverUrl),
      alternateCoverUrl: (updates.alternateCoverUrl !== undefined ? updates.alternateCoverUrl : existing.alternateCoverUrl)
        ? normalizeImageUrl(updates.alternateCoverUrl !== undefined ? updates.alternateCoverUrl : existing.alternateCoverUrl)
        : '',
      updatedAt: new Date().toISOString()
    };
    const nextArtbooks = artbooksRef.current.map(a => (a.id === id ? updatedArtbook : a));
    persistArtbooksLocally(nextArtbooks);

    const srvRes = await pushStudioDataPatch({
      artbooks: nextArtbooks,
      deletedArtbookIds: Array.from(deletedArtbookIdsRef.current)
    });
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncArtbookToFirestoreDetailed(fb.db, updatedArtbook).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, [persistArtbooksLocally]);

  const deleteArtbook = useCallback(async (id: string): Promise<boolean> => {
    const target = artbooksRef.current.find(a => a.id === id);
    deletedArtbookIdsRef.current.add(id);
    deletedArtbookIdsRef.current.add(id.toLowerCase());
    if (target?.slug) {
      deletedArtbookIdsRef.current.add(target.slug);
      deletedArtbookIdsRef.current.add(target.slug.toLowerCase());
    }
    const deletedAbArr = Array.from(deletedArtbookIdsRef.current);
    try {
      localStorage.setItem(STORAGE_KEYS.DELETED_ARTBOOKS, JSON.stringify(deletedAbArr));
    } catch {}

    const nextArtbooks = artbooksRef.current.filter(a => a.id !== id);
    persistArtbooksLocally(nextArtbooks);

    let updatedArtist: Artist | null = null;
    const nowIso = new Date().toISOString();
    const nextArtists = artistsRef.current.map(a => {
      if (a.artbookIds?.includes(id)) {
        updatedArtist = { ...a, artbookIds: a.artbookIds.filter(abId => abId !== id), updatedAt: nowIso };
        return updatedArtist;
      }
      return a;
    });
    if (updatedArtist) {
      persistArtistsLocally(nextArtists);
    }

    const patch: Record<string, unknown> = {
      artbooks: nextArtbooks,
      deletedArtbookIds: deletedAbArr
    };
    if (updatedArtist) {
      patch.artists = nextArtists;
    }

    const srvRes = await pushStudioDataPatch(patch);
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          if (updatedArtist) {
            await syncArtistToFirestoreDetailed(fb.db, updatedArtist).catch(() => {});
          }
          await deleteArtbookFromFirestoreDetailed(fb.db, id).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, [persistArtbooksLocally, persistArtistsLocally]);

  // Sync artists & artbooks to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ARTISTS, JSON.stringify(artists));
    } catch {}
  }, [artists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ARTBOOKS, JSON.stringify(artbooks));
    } catch {}
  }, [artbooks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ARTBOOK_DOWNLOADS, JSON.stringify(artbookDownloads));
    } catch {}
  }, [artbookDownloads]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ARTBOOK_PURCHASES, JSON.stringify(artbookPurchases));
    } catch {}
  }, [artbookPurchases]);

  // Cross-device synchronization for Artists & Artbooks (Server/LWS primary + timestamp-merged Firestore)
  useEffect(() => {
    const DEMO_ARTIST_IDS = new Set([
      'artist-kofi-mensah',
      'artist-tidiane-traore',
      'artist-nathalie-kouame',
      'artist-cherif-keita',
      'artist-fatou-sow',
      'artist-emeka-okafor',
      'artist-aissata-diallo',
      'artist-malick-sidibe-jr',
      'artist-zainab-al-mansoor',
      'artist-baba-kante'
    ]);
    const DEMO_AB_IDS = new Set([
      'artbook-kemet-celeste',
      'artbook-gardiens-nil',
      'artbook-neo-abidjan-bible',
      'artbook-abidjan-neon-sketches',
      'artbook-reine-ebene-royaume',
      'artbook-soundiata-chroniques',
      'artbook-dakar-rouge-artbook',
      'artbook-lagos-mecha-design',
      'artbook-mami-wata-art',
      'artbook-sahel-souvenirs',
      'artbook-dakar-racers-garage'
    ]);

    const filterUserArtists = (list: Artist[]) =>
      list.filter(a => a && a.id && !DEMO_ARTIST_IDS.has(a.id));

    const filterUserArtbooks = (list: Artbook[]) =>
      list.filter(ab => ab && ab.id && !DEMO_AB_IDS.has(ab.id));

    // 1. Initial baseline fetch from Server/LWS and Firestore merged strictly by recency
    const initRemoteArtistsAndArtbooks = async () => {
      try {
        const [serverData, remoteArtists, remoteArtbooks] = await Promise.all([
          fetchStudioDataFromServer(),
          fetchArtistsFromFirestore(),
          fetchArtbooksFromFirestore()
        ]);

        if (serverData) {
          if (Array.isArray(serverData.deletedArtistIds)) {
            deletedArtistIdsRef.current = mergeIdSets(deletedArtistIdsRef.current, serverData.deletedArtistIds);
            try {
              localStorage.setItem(STORAGE_KEYS.DELETED_ARTISTS, JSON.stringify(Array.from(deletedArtistIdsRef.current)));
            } catch {}
          }
          if (Array.isArray(serverData.deletedArtbookIds)) {
            deletedArtbookIdsRef.current = mergeIdSets(deletedArtbookIdsRef.current, serverData.deletedArtbookIds);
            try {
              localStorage.setItem(STORAGE_KEYS.DELETED_ARTBOOKS, JSON.stringify(Array.from(deletedArtbookIdsRef.current)));
            } catch {}
          }

          if (Array.isArray(serverData.artists)) {
            const mergedSrvArtists = mergeEntitiesByRecency(
              filterUserArtists(artistsRef.current),
              filterUserArtists(serverData.artists),
              deletedArtistIdsRef.current
            );
            persistArtistsLocally(mergedSrvArtists);
          }

          if (Array.isArray(serverData.artbooks)) {
            const mergedSrvArtbooks = mergeEntitiesByRecency(
              filterUserArtbooks(artbooksRef.current),
              filterUserArtbooks(serverData.artbooks),
              deletedArtbookIdsRef.current
            );
            persistArtbooksLocally(mergedSrvArtbooks);
          }
        }

        if (remoteArtists && remoteArtists.length > 0) {
          const mergedFbArtists = mergeEntitiesByRecency(
            filterUserArtists(artistsRef.current),
            filterUserArtists(remoteArtists),
            deletedArtistIdsRef.current
          );
          persistArtistsLocally(mergedFbArtists);
        }

        if (remoteArtbooks && remoteArtbooks.length > 0) {
          const mergedFbArtbooks = mergeEntitiesByRecency(
            filterUserArtbooks(artbooksRef.current),
            filterUserArtbooks(remoteArtbooks),
            deletedArtbookIdsRef.current
          );
          persistArtbooksLocally(mergedFbArtbooks);
        }
      } catch (err) {
        console.warn('Initial artists/artbooks sync notice:', err);
      } finally {
        setIsCatalogHydrated(true);
      }
    };
    initRemoteArtistsAndArtbooks();

    // 2. Persistent real-time onSnapshot listener: merges by recency so stale Firestore never wipes local/LWS edits
    const unsubscribeArtists = subscribeToFirestoreArtists((liveArtists) => {
      if (!liveArtists || liveArtists.length === 0) return;
      const merged = mergeEntitiesByRecency(
        filterUserArtists(artistsRef.current),
        filterUserArtists(liveArtists),
        deletedArtistIdsRef.current
      );
      persistArtistsLocally(merged);
    });

    const unsubscribeArtbooks = subscribeToFirestoreArtbooks((liveArtbooks) => {
      if (!liveArtbooks || liveArtbooks.length === 0) return;
      const merged = mergeEntitiesByRecency(
        filterUserArtbooks(artbooksRef.current),
        filterUserArtbooks(liveArtbooks),
        deletedArtbookIdsRef.current
      );
      persistArtbooksLocally(merged);
    });

    return () => {
      unsubscribeArtists();
      unsubscribeArtbooks();
    };
  }, [persistArtistsLocally, persistArtbooksLocally]);



  const normalizeChapterMedia = (ch: any) => {
    const rawPages = Array.isArray(ch?.pages) ? ch.pages : [];
    const normalizedPages = rawPages
      .map((p: any) => (typeof p === 'string' ? normalizeImageUrl(p) : ''))
      .filter(Boolean);
    const rawThumb =
      typeof ch?.thumbnailUrl === 'string' && ch.thumbnailUrl.trim()
        ? ch.thumbnailUrl
        : typeof ch?.thumbnail === 'string'
        ? ch.thumbnail
        : '';
    const normalizedThumb = rawThumb ? normalizeImageUrl(rawThumb) : undefined;
    return {
      ...ch,
      ...(normalizedThumb !== undefined ? { thumbnailUrl: normalizedThumb } : {}),
      pages: normalizedPages
    };
  };

  // Sanitization utilities to guarantee zero rendering crashes on bad/incomplete data
  const cleanSeries = (s: any, fallback?: Series): Series => {
    const base = fallback || INITIAL_SERIES[0];
    const chapters = (Array.isArray(s?.chapters) && s.chapters.length > 0)
      ? s.chapters
      : (fallback?.chapters && fallback.chapters.length > 0 ? fallback.chapters : []);
    const rawShopArticles = Array.isArray(s?.shopArticles) ? s.shopArticles : (fallback?.shopArticles || []);
    const normalizedShopArticles = rawShopArticles.map((item: any) => ({
      ...item,
      image: item?.image ? normalizeImageUrl(item.image) : ''
    }));

    return {
      id: String(s?.id || fallback?.id || 'series-default'),
      title: String(s?.title || s?.name || fallback?.title || 'Série OZI'),
      slug: String(s?.slug || (s?.title ? s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : fallback?.slug || 'serie')),
      author: String(s?.author || s?.writer || fallback?.author || 'Auteur OZI'),
      artist: String(s?.artist || s?.illustrator || fallback?.artist || 'Artiste OZI'),
      authorPhotoUrl: normalizeImageUrl(s?.authorPhotoUrl || fallback?.authorPhotoUrl || ''),
      authorBio: typeof s?.authorBio === 'string' ? s.authorBio : (fallback?.authorBio || ''),
      authorQuote: typeof s?.authorQuote === 'string'
        ? s.authorQuote.trim()
        : (typeof fallback?.authorQuote === 'string' ? fallback.authorQuote.trim() : ''),
      showAuthorBio: s?.showAuthorBio !== undefined ? s.showAuthorBio !== false : (fallback?.showAuthorBio !== false),
      showAuthorQuote: s?.showAuthorQuote !== undefined ? s.showAuthorQuote !== false : (fallback?.showAuthorQuote !== false),
      shopArticles: normalizedShopArticles,
      country: String(s?.country || fallback?.country || 'Côte d\'Ivoire'),
      synopsis: String(s?.synopsis || s?.description || fallback?.synopsis || 'Découvrez cette œuvre sur OZI.'),
      genre: (s?.genre || fallback?.genre || 'Action & Shonen') as SeriesGenre,
      secondaryGenres: Array.isArray(s?.secondaryGenres) ? s.secondaryGenres : (fallback?.secondaryGenres || []),
      tags: Array.isArray(s?.tags) ? s.tags : (fallback?.tags || []),
      coverUrl: normalizeImageUrl(String(s?.coverUrl || s?.cover || s?.thumbnailUrl || fallback?.coverUrl || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80')),
      mobileCoverUrl: normalizeImageUrl(String(s?.mobileCoverUrl || (s as any)?.mobileCover || fallback?.mobileCoverUrl || '')),
      bannerUrl: normalizeImageUrl(String(s?.bannerUrl || s?.banner || s?.coverUrl || fallback?.bannerUrl || 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1600&q=80')),
      status: s?.status || fallback?.status || 'ongoing',
      format: (s?.format || fallback?.format || (chapters.length > 1 ? 'série' : 'webtoon')) as any,
      published: s?.published !== undefined ? !!s.published : (fallback?.published !== undefined ? !!fallback.published : true),
      publishedAt: s?.publishedAt || fallback?.publishedAt || null,
      badges: Array.isArray(s?.badges) ? s.badges : (fallback?.badges || []),
      teaserVideoUrl: s?.teaserVideoUrl || fallback?.teaserVideoUrl,
      rating: typeof s?.rating === 'number' && !isNaN(s.rating) ? s.rating : (fallback?.rating ?? 0),
      reviewsCount: typeof s?.reviewsCount === 'number' && !isNaN(s.reviewsCount) ? s.reviewsCount : (fallback?.reviewsCount ?? 0),
      totalReads: typeof s?.totalReads === 'number' && !isNaN(s.totalReads) ? s.totalReads : (fallback?.totalReads ?? 0),
      totalLikes: typeof s?.totalLikes === 'number' && !isNaN(s.totalLikes) ? s.totalLikes : (fallback?.totalLikes ?? 0),
      chaptersCount: typeof s?.chaptersCount === 'number' && !isNaN(s.chaptersCount) ? s.chaptersCount : (chapters.length || 1),
      isFeatured: !!(s?.isFeatured ?? fallback?.isFeatured),
      isExclusive: !!(s?.isExclusive ?? fallback?.isExclusive),
      isTrending: !!(s?.isTrending ?? fallback?.isTrending),
      releaseYear: typeof s?.releaseYear === 'number' ? s.releaseYear : (fallback?.releaseYear ?? 2026),
      language: String(s?.language || fallback?.language || 'Français'),
      ageRating: (s?.ageRating || fallback?.ageRating || 'Tous publics') as '18+' | 'Tous publics' | '16+' | '12+',
      updatedAt: String(s?.updatedAt || fallback?.updatedAt || new Date().toISOString().split('T')[0]),
      chapters: chapters.map((ch: any) => normalizeChapterMedia(ch))
    };
  };

  // Helper to deduplicate series list by ID, slug and normalized title
  const deduplicateSeriesList = useCallback((seriesList: Series[]): { list: Series[]; discardedIds: string[] } => {
    const { deduplicated, duplicateIds } = deduplicateSeries(seriesList);
    return { list: deduplicated, discardedIds: duplicateIds };
  }, []);

  // Core Data
  const [series, setSeries] = useState<Series[]>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('ozi_series_data_v1');
        window.localStorage.removeItem('ozi_series_data');
        window.localStorage.removeItem('ozi_series_data_v2');
      }

      const saved = localStorage.getItem(STORAGE_KEYS.SERIES);
      if (saved) {
        const parsed: Series[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleanedSaved = parsed.map((s) => cleanSeries(s));
          const { deduplicated } = deduplicateSeries(cleanedSaved);
          return deduplicated;
        }
      }
      const initial = INITIAL_SERIES.map((s) => cleanSeries(s));
      const { deduplicated } = deduplicateSeries(initial);
      return deduplicated;
    } catch {
      return INITIAL_SERIES;
    }
  });

  const [teasers, setTeasers] = useState<Teaser[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TEASERS);
      return saved ? JSON.parse(saved) : INITIAL_TEASERS;
    } catch {
      return INITIAL_TEASERS;
    }
  });

  const [pressReleases, setPressReleases] = useState<PressRelease[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRESS);
      return saved ? JSON.parse(saved) : INITIAL_PRESS_RELEASES;
    } catch {
      return INITIAL_PRESS_RELEASES;
    }
  });

  const [articles, setArticles] = useState<Article[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ARTICLES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      return initialArticles;
    } catch {
      return initialArticles;
    }
  });

  const [heroSlides, setHeroSlides] = useState<HomeHeroSlide[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HERO_SLIDES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s: HomeHeroSlide, idx: number) => ({
            ...s,
            imageUrl: normalizeImageUrl(s.imageUrl),
            logoUrl: s.logoUrl ? normalizeImageUrl(s.logoUrl) : (s.id === 'slide-arcane' ? '/images/arcane-logo.svg' : (s.id === 'slide-dakar' ? '/images/dakar-logo.svg' : '')),
            buttonText: (s.buttonText && s.buttonText !== 'Lire le premier chapitre') ? s.buttonText : 'Voir le manhwa',
            formatStatus: s.formatStatus || 'WEBTOON • EN COURS',
            order: s.order ?? (idx + 1)
          }));
        }
      }
      return INITIAL_HERO_SLIDES.map(s => ({
        ...s,
        imageUrl: normalizeImageUrl(s.imageUrl),
        logoUrl: s.logoUrl ? normalizeImageUrl(s.logoUrl) : ''
      }));
    } catch {
      return INITIAL_HERO_SLIDES;
    }
  });

  const [mediaKit] = useState<MediaKitAsset[]>(INITIAL_MEDIA_KIT);

  const [appVersion, setAppVersion] = useState<AppVersionInfo>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VERSION);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure valid official APK download URL
        if (!parsed.downloadUrl || parsed.downloadUrl.includes('ozi-app.lws.fr') || parsed.downloadUrl === './ozi-reader.apk') {
          parsed.downloadUrl = 'https://ozibd.net/ozi-reader.apk';
          parsed.apkDownloadUrl = 'https://ozibd.net/ozi-reader.apk';
        }
        // Always make sure apkDownloadUrl is synced with downloadUrl
        if (parsed.downloadUrl) {
          parsed.apkDownloadUrl = parsed.downloadUrl;
        }
        return parsed;
      }
      return INITIAL_APP_VERSION;
    } catch {
      return INITIAL_APP_VERSION;
    }
  });
  const seriesRef = useRef<Series[]>(series);
  const teasersRef = useRef<Teaser[]>(teasers);
  const pressReleasesRef = useRef<PressRelease[]>(pressReleases);
  const articlesRef = useRef<Article[]>(articles);
  const heroSlidesRef = useRef<HomeHeroSlide[]>(heroSlides);
  const appVersionRef = useRef<AppVersionInfo>(appVersion);
  useEffect(() => { seriesRef.current = series; }, [series]);
  useEffect(() => { teasersRef.current = teasers; }, [teasers]);
  useEffect(() => { pressReleasesRef.current = pressReleases; }, [pressReleases]);
  useEffect(() => { articlesRef.current = articles; }, [articles]);
  useEffect(() => { heroSlidesRef.current = heroSlides; }, [heroSlides]);
  useEffect(() => { appVersionRef.current = appVersion; }, [appVersion]);

  const setViewMode = useCallback((mode: ViewModeType) => {
    setViewModeState(mode);
    if (mode !== 'article-detail') setSelectedArticleId(null);
    if (mode !== 'oeuvre-detail') setSelectedOeuvreId(null);
    if (mode !== 'artiste-detail' && mode !== 'artiste-vip') setSelectedArtistId(null);
    if (mode !== 'artbook-detail') setSelectedArtbookId(null);

    if (typeof window !== 'undefined') {
      const targetPath = buildPathForRoute(mode);
      const currentFull = `${window.location.pathname}${window.location.hash}`;
      if (currentFull !== targetPath) {
        window.history.pushState({ viewMode: mode, id: null }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  const openArticlePage = useCallback((articleIdOrSlug: string) => {
    const queryLower = articleIdOrSlug.toLowerCase();
    const matched = (articlesRef.current || []).find(
      a => a.id === articleIdOrSlug || a.slug?.toLowerCase() === queryLower || normalizeSlugCandidate(a.title) === queryLower
    );
    const canonicalSlug = matched?.slug || articleIdOrSlug;
    setSelectedArticleId(canonicalSlug);
    setViewModeState('article-detail');
    if (typeof window !== 'undefined') {
      const targetPath = buildPathForRoute('article-detail', canonicalSlug);
      if (`${window.location.pathname}${window.location.hash}` !== targetPath) {
        window.history.pushState({ viewMode: 'article-detail', id: canonicalSlug }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  const openOeuvrePage = useCallback((seriesIdOrSlug: string) => {
    const queryLower = seriesIdOrSlug.toLowerCase();
    const matched = (seriesRef.current || []).find(
      s => s.id === seriesIdOrSlug || s.slug?.toLowerCase() === queryLower || normalizeSlugCandidate(s.title) === queryLower
    );
    const canonicalSlug = matched?.slug || seriesIdOrSlug;
    setSelectedOeuvreId(canonicalSlug);
    setViewModeState('oeuvre-detail');
    if (typeof window !== 'undefined') {
      const targetPath = buildPathForRoute('oeuvre-detail', canonicalSlug);
      if (`${window.location.pathname}${window.location.hash}` !== targetPath) {
        window.history.pushState({ viewMode: 'oeuvre-detail', id: canonicalSlug }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  const openArtistPage = useCallback((artistIdOrSlug: string) => {
    const queryLower = artistIdOrSlug.toLowerCase();
    const matched = (artistsRef.current || []).find(
      a => a.id === artistIdOrSlug || a.slug?.toLowerCase() === queryLower || normalizeSlugCandidate(a.name) === queryLower
    );
    const canonicalSlug = matched?.slug || artistIdOrSlug;
    setSelectedArtistId(canonicalSlug);
    setViewModeState('artiste-detail');
    if (typeof window !== 'undefined') {
      const targetPath = buildPathForRoute('artiste-detail', canonicalSlug);
      if (`${window.location.pathname}${window.location.hash}` !== targetPath) {
        window.history.pushState({ viewMode: 'artiste-detail', id: canonicalSlug }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  const openArtistVipPage = useCallback((artistIdOrSlug: string) => {
    const q = (artistIdOrSlug || '').toLowerCase();
    const matched = artistsRef.current.find(
      a => a.id === artistIdOrSlug || a.slug?.toLowerCase() === q || normalizeSlugCandidate(a.name) === q
    );
    const canonicalSlug = matched?.slug || artistIdOrSlug;
    setSelectedArtistId(canonicalSlug);
    setViewModeState('artiste-vip');
    try {
      const targetPath = buildPathForRoute('artiste-vip', canonicalSlug);
      if (window.location.pathname !== targetPath || window.location.hash) {
        window.history.pushState({ viewMode: 'artiste-vip', id: canonicalSlug }, '', targetPath);
      }
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openArtbookPage = useCallback((artbookIdOrSlug: string) => {
    const queryLower = artbookIdOrSlug.toLowerCase();
    const matched = (artbooksRef.current || []).find(
      a => a.id === artbookIdOrSlug || a.slug?.toLowerCase() === queryLower || normalizeSlugCandidate(a.title) === queryLower
    );
    const canonicalSlug = matched?.slug || artbookIdOrSlug;
    setSelectedArtbookId(canonicalSlug);
    setViewModeState('artbook-detail');
    if (typeof window !== 'undefined') {
      const targetPath = buildPathForRoute('artbook-detail', canonicalSlug);
      if (`${window.location.pathname}${window.location.hash}` !== targetPath) {
        window.history.pushState({ viewMode: 'artbook-detail', id: canonicalSlug }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  // Backward compatibility: seamlessly convert legacy hash URLs (/ #oeuvres, /#/artiste/slug) to clean History API URLs without reload
  // and handle browser back/forward navigation (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const convertLegacyHashToCleanUrl = () => {
      const rawHash = window.location.hash || '';
      if (!rawHash || rawHash.includes('/paystack/callback')) return false;

      const sp = new URLSearchParams(window.location.search);
      const hasPaystackRef = sp.has('reference') || sp.has('trxref') || sp.has('ref');
      if (hasPaystackRef) return false;

      if (isLegacyRouteHash(rawHash)) {
        const route = parseCurrentRoute();
        const cleanPath = buildPathForRoute(route.mode, route.id);
        const search = window.location.search || '';
        window.history.replaceState({ viewMode: route.mode, id: route.id }, document.title, `${cleanPath}${search}`);
        return true;
      }
      return false;
    };

    const syncRouteFromLocation = () => {
      convertLegacyHashToCleanUrl();
      const route = parseCurrentRoute();
      setViewModeState(route.mode);
      setSelectedArticleId(route.mode === 'article-detail' ? route.id : null);
      setSelectedOeuvreId(route.mode === 'oeuvre-detail' ? route.id : null);
      setSelectedArtistId(route.mode === 'artiste-detail' || route.mode === 'artiste-vip' ? route.id : null);
      setSelectedArtbookId(route.mode === 'artbook-detail' ? route.id : null);
      window.scrollTo(0, 0);
    };

    // Convert initial legacy hash URL immediately on mount without page reload
    convertLegacyHashToCleanUrl();

    window.addEventListener('popstate', syncRouteFromLocation);
    window.addEventListener('hashchange', syncRouteFromLocation);

    return () => {
      window.removeEventListener('popstate', syncRouteFromLocation);
      window.removeEventListener('hashchange', syncRouteFromLocation);
    };
  }, []);

  // Dynamic SEO (<title>, meta description, robots, OpenGraph, Twitter, canonical, JSON-LD) per route
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const origin = window.location.hostname.includes('ozibd.net')
      ? 'https://ozibd.net'
      : window.location.origin;
    const defaultImage = 'https://ozibd.net/REF.png';

    let seoTitle = 'OZI — Plateforme & Studio de Webtoons, Mangas & BD';
    let seoDescription =
      'Découvrez OZI (ozibd.net), la plateforme officielle de lecture de Webtoons, Mangas et Bandes Dessinées ivoiriennes et africaines.';
    let seoRobots = 'index, follow';
    let seoOgType = 'website';
    let seoImage = defaultImage;
    let activeSlug = selectedOeuvreId || selectedArtistId || selectedArticleId || selectedArtbookId;
    let schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'OZI — Webtoons, Mangas & BD',
      alternateName: 'OZIBD',
      url: `${origin}/`,
      description: seoDescription,
    };

    if (viewMode === 'oeuvres') {
      seoTitle = 'Catalogue des Œuvres — Webtoons, Mangas & Romans | OZI';
      seoDescription =
        'Parcourez le catalogue complet des webtoons, mangas, bandes dessinées et romans originaux publiés par OZI.';
      schema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: seoTitle,
        url: `${origin}/oeuvres`,
        description: seoDescription,
      };
    } else if (viewMode === 'artistes') {
      seoTitle = 'Artistes & Artbooks — Créateurs OZI | ozibd.net';
      seoDescription =
        'Découvrez les dessinateurs, scénaristes et artistes partenaires de OZI ainsi que leurs artbooks et recueils exclusifs.';
      schema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: seoTitle,
        url: `${origin}/artistes`,
        description: seoDescription,
      };
    } else if (viewMode === 'articles') {
      seoTitle = 'Articles & Actualités — Studio OZI';
      seoDescription =
        'Toute l’actualité, interviews d’auteurs, coulisses et analyses autour des bandes dessinées et romans OZI.';
      schema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: seoTitle,
        url: `${origin}/articles`,
        description: seoDescription,
      };
    } else if (viewMode === 'discussion') {
      seoTitle = 'Communauté & Discussion — Salon des lecteurs | OZI';
      seoDescription =
        'Échangez avec la communauté des lecteurs et partagez vos fanarts et créations sur OZI.';
    } else if (viewMode === 'recherche') {
      seoTitle = 'Rechercher une œuvre, un artiste ou un article | OZI';
      seoDescription =
        'Recherchez rapidement vos séries, chapitres, romans, artistes et articles favoris sur OZI.';
      seoRobots = 'noindex, follow';
    } else if (viewMode === 'admin') {
      seoTitle = 'OZI Studio — Tableau de bord Créateur & Administration';
      seoDescription =
        'Interface d’administration et de publication des séries, chapitres, artistes, artbooks et articles OZI.';
      seoRobots = 'noindex, nofollow';
    } else if (viewMode === 'tache') {
      seoTitle = 'Suivi des Tâches Artistiques — Galerie & Frise Annuelle | OZI';
      seoDescription =
        'Organisez vos créations artistiques sous forme de galerie visuelle sombre et suivez votre productivité mois par mois.';
      seoRobots = 'noindex, nofollow';
    } else if (viewMode === 'artiste-detail') {
      const q = (selectedArtistId || '').toLowerCase();
      const artist =
        artists.find(
          a => a.id === selectedArtistId || a.slug?.toLowerCase() === q || normalizeSlugCandidate(a.name) === q
        ) || artists[0];
      if (artist) {
        activeSlug = artist.slug || artist.id;
        seoTitle = `${artist.name} — Artiste, Bio & Œuvres | OZI`;
        const cleanBio = (artist.bio || '').replace(/\s+/g, ' ').trim();
        seoDescription = cleanBio
          ? `${cleanBio.slice(0, 155)}${cleanBio.length > 155 ? '…' : ''}`
          : `Découvrez le profil, la démarche artistique, les œuvres et les artbooks de ${artist.name} sur OZI.`;
        seoOgType = 'profile';
        seoImage = normalizeImageUrl(artist.bannerAvatarUrl || artist.photoUrl || artist.bannerUrl, defaultImage);
        schema = {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: artist.name,
          url: `${origin}${buildPathForRoute('artiste-detail', activeSlug)}`,
          image: seoImage,
          description: cleanBio || seoDescription,
          jobTitle: artist.specialties?.length ? artist.specialties.join(', ') : 'Auteur & Illustrateur',
          ...(artist.country ? { nationality: artist.country } : {}),
        };
      }
    } else if (viewMode === 'oeuvre-detail') {
      const q = (selectedOeuvreId || '').toLowerCase();
      const visibleSeries = isAuthenticated ? series : series.filter(s => s.published !== false);
      const matchedRaw = series.find(
        s => s.id === selectedOeuvreId || s.slug?.toLowerCase() === q || normalizeSlugCandidate(s.title) === q
      );
      const work =
        matchedRaw && (matchedRaw.published !== false || isAuthenticated)
          ? matchedRaw
          : (!matchedRaw ? visibleSeries[0] : undefined);
      if (work) {
        activeSlug = work.slug || work.id;
        seoTitle = `${work.title} — Lire sur OZI Webtoons & Mangas`;
        const cleanSynopsis = (work.synopsis || '').replace(/\s+/g, ' ').trim();
        seoDescription = cleanSynopsis
          ? `${cleanSynopsis.slice(0, 155)}${cleanSynopsis.length > 155 ? '…' : ''}`
          : `Découvrez "${work.title}"${work.author ? ` par ${work.author}` : ''} sur OZI (ozibd.net).`;
        seoOgType = 'book';
        seoImage = normalizeImageUrl(work.coverUrl, defaultImage);
        schema = {
          '@context': 'https://schema.org',
          '@type': 'Book',
          name: work.title,
          url: `${origin}${buildPathForRoute('oeuvre-detail', activeSlug)}`,
          image: seoImage,
          description: seoDescription,
          inLanguage: 'fr',
          ...(work.author ? { author: { '@type': 'Person', name: work.author } } : {}),
          ...(work.genre ? { genre: work.genre } : {}),
        };
      }
    } else if (viewMode === 'article-detail') {
      const q = (selectedArticleId || '').toLowerCase();
      const art =
        articles.find(
          a => a.id === selectedArticleId || a.slug?.toLowerCase() === q || normalizeSlugCandidate(a.title) === q
        ) || articles[0];
      if (art) {
        activeSlug = art.slug || art.id;
        seoTitle = `${art.title} — Articles OZI`;
        const cleanExcerpt = (art.excerpt || art.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        seoDescription = cleanExcerpt
          ? `${cleanExcerpt.slice(0, 155)}${cleanExcerpt.length > 155 ? '…' : ''}`
          : `Lisez "${art.title}" sur le blog officiel OZI.`;
        seoOgType = 'article';
        seoImage = normalizeImageUrl((art as { imageUrl?: string; coverUrl?: string }).imageUrl || (art as { coverUrl?: string }).coverUrl, defaultImage);
        schema = {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: art.title,
          url: `${origin}${buildPathForRoute('article-detail', activeSlug)}`,
          image: seoImage,
          description: seoDescription,
          author: { '@type': 'Person', name: art.author || 'OZI' },
          publisher: { '@type': 'Organization', name: 'OZI' },
        };
      }
    } else if (viewMode === 'artbook-detail') {
      const q = (selectedArtbookId || '').toLowerCase();
      const ab =
        artbooks.find(
          a => a.id === selectedArtbookId || a.slug?.toLowerCase() === q || normalizeSlugCandidate(a.title) === q
        ) || artbooks[0];
      if (ab) {
        activeSlug = ab.slug || ab.id;
        seoTitle = `${ab.title}${ab.artistName ? ` — ${ab.artistName}` : ''} | Artbook OZI`;
        const cleanDesc = (ab.description || '').replace(/\s+/g, ' ').trim();
        seoDescription = cleanDesc
          ? `${cleanDesc.slice(0, 155)}${cleanDesc.length > 155 ? '…' : ''}`
          : `Découvrez l'artbook "${ab.title}" de ${ab.artistName} sur OZI.`;
        seoOgType = 'book';
        seoImage = normalizeImageUrl(ab.coverUrl, defaultImage);
        schema = {
          '@context': 'https://schema.org',
          '@type': 'Book',
          name: ab.title,
          url: `${origin}${buildPathForRoute('artbook-detail', activeSlug)}`,
          image: seoImage,
          description: seoDescription,
          bookFormat: 'https://schema.org/EBook',
          ...(ab.artistName ? { author: { '@type': 'Person', name: ab.artistName } } : {}),
        };
      }
    }

    const canonicalUrl = `${origin}${buildPathForRoute(viewMode, activeSlug)}`;

    document.title = seoTitle;
    upsertMetaTag('name', 'description', seoDescription);
    upsertMetaTag('name', 'robots', seoRobots);
    upsertMetaTag('property', 'og:type', seoOgType);
    upsertMetaTag('property', 'og:title', seoTitle);
    upsertMetaTag('property', 'og:description', seoDescription);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', seoImage);
    upsertMetaTag('name', 'twitter:title', seoTitle);
    upsertMetaTag('name', 'twitter:description', seoDescription);
    upsertMetaTag('name', 'twitter:image', seoImage);
    upsertCanonicalLink(canonicalUrl);
    upsertJsonLd(schema);
  }, [
    viewMode,
    selectedArticleId,
    selectedOeuvreId,
    selectedArtistId,
    selectedArtbookId,
    artists,
    artbooks,
    series,
    articles,
  ]);

  const [analytics, setAnalytics] = useState<AnalyticsOverview>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ANALYTICS);
      if (saved) {
        const parsed: AnalyticsOverview = JSON.parse(saved);
        if (parsed.creatorEarningsCfa === 38450000) {
          return { ...parsed, creatorEarningsCfa: 0, revenueHistory: [] };
        }
        return parsed;
      }
      return INITIAL_ANALYTICS;
    } catch {
      return INITIAL_ANALYTICS;
    }
  });

  const [submissions, setSubmissions] = useState<CreatorSubmission[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
      if (saved) {
        const parsed: CreatorSubmission[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(s => s && !FAKE_SUBMISSION_IDS.has(s.id));
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [adminUser, setAdminUserState] = useState<AdminUser>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ADMIN_USER);
      return saved ? JSON.parse(saved) : DEFAULT_ADMIN_USER;
    } catch {
      return DEFAULT_ADMIN_USER;
    }
  });

  const [adminCredentials, setAdminCredentials] = useState<AdminCredentials>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ADMIN_CREDENTIALS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      allowedUsernames: DEFAULT_ADMIN_CREDENTIALS.allowedUsernames,
      passwordHash: DEFAULT_ADMIN_CREDENTIALS.defaultPasswordHash,
      lastChangedAt: '2026-09-01T00:00:00Z'
    };
  });

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState<boolean>(false);
  const openPasswordModal = useCallback(() => setIsPasswordModalOpen(true), []);

  // Admin session is strictly hydrated via HttpOnly server cookie + in-memory verification (never localStorage)
  const adminSessionTokenRef = useRef<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // Subscribe in real time to Firestore admin_accounts & blocked_emails when authenticated as admin/staff
  useEffect(() => {
    if (!currentUser && !isAuthenticated) return;
    const unsubscribe = subscribeToAdminAccounts((incoming) => {
      setAdminAccounts(incoming);
    });
    return () => unsubscribe();
  }, [currentUser, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated && !isFirebaseAdminConnected) return;
    const unsubscribe = subscribeToBlockedEmails((records) => {
      setBlockedEmails(records);
    });
    return () => unsubscribe();
  }, [isAuthenticated, isFirebaseAdminConnected]);

  // Monitor whether the currently signed-in reader email is blocked
  const activeReaderEmail = currentUser?.email || readerProfile?.email || '';
  useEffect(() => {
    if (!activeReaderEmail) {
      setIsCurrentUserBlocked(false);
      return;
    }
    const unsubscribe = subscribeToCurrentEmailBlockStatus(activeReaderEmail, (blocked) => {
      setIsCurrentUserBlocked(blocked);
    });
    return () => unsubscribe();
  }, [activeReaderEmail]);

  // Continuous Cryptographic & Server Cookie Session Audit
  useEffect(() => {
    let isMounted = true;
    try {
      sessionStorage.removeItem('ozi_admin_session_v2');
      localStorage.removeItem('ozi_admin_session_v2');
    } catch {}

    async function auditSession() {
      if (typeof window === 'undefined') return;
      const srvSession = await checkStudioServerSession();
      if (!isMounted) return;

      if (srvSession.reachable) {
        if (srvSession.authenticated) {
          setIsAuthenticated(true);
        } else {
          clearInMemoryServerToken();
          adminSessionTokenRef.current = null;
          setIsAuthenticated(false);
        }
        return;
      }

      // Offline fallback: verify in-memory token only
      const rawToken = adminSessionTokenRef.current;
      if (!rawToken) {
        if (isAuthenticated) setIsAuthenticated(false);
        return;
      }

      const res = await verifyAdminSessionToken(rawToken, adminCredentials.passwordHash, adminCredentials.allowedUsernames);
      if (!res.valid && isMounted) {
        adminSessionTokenRef.current = null;
        setIsAuthenticated(false);
      }
    }

    auditSession();
    return () => { isMounted = false; };
  }, [adminCredentials.passwordHash, adminCredentials.allowedUsernames, isAuthenticated]);

  // Admin Inactivity Auto-Lockout (30 minutes of no user interaction)
  useEffect(() => {
    if (!isAuthenticated || viewMode !== 'admin') return;

    let timeoutId: NodeJS.Timeout;
    const INACTIVITY_LIMIT = 30 * 60 * 1000;

    const resetInactivity = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        adminSessionTokenRef.current = null;
        setIsAuthenticated(false);
        logoutStudioServer().catch(() => {});
      }, INACTIVITY_LIMIT);
    };

    resetInactivity();
    const userEvents = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    userEvents.forEach(evt => window.addEventListener(evt, resetInactivity, { passive: true }));

    return () => {
      clearTimeout(timeoutId);
      userEvents.forEach(evt => window.removeEventListener(evt, resetInactivity));
    };
  }, [isAuthenticated, viewMode]);

  // Admin Auth State - strictly guarded by authentication
  const adminAuth: AdminAuthState = {
    isAuthenticated,
    user: isAuthenticated ? adminUser : null,
    isSuperAdmin: isAuthenticated && (adminUser.email.toLowerCase() === 'wilfriedcrea@gmail.com' || adminUser.role === 'Super Admin'),
    isBypassActive: false,
    lastLoginAt: adminUser.lastLogin
  };

  // All webtoon works & chapters are freely readable (only artbooks & author shop products are paid)
  const hasWorkAccess = useCallback((_workId: string): boolean => {
    return true;
  }, []);

  const [monetization, setMonetization] = useState<MonetizationSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MONETIZATION);
      if (saved) {
        const parsed: MonetizationSettings = JSON.parse(saved);
        return {
          ...parsed,
          totalPlatformRevenueXof: parsed.totalPlatformRevenueXof === 54900000 ? 0 : (parsed.totalPlatformRevenueXof || 0),
          totalPaidToCreatorsXof: parsed.totalPaidToCreatorsXof === 38450000 ? 0 : (parsed.totalPaidToCreatorsXof || 0),
        };
      }
      return INITIAL_MONETIZATION;
    } catch {
      return INITIAL_MONETIZATION;
    }
  });
  const monetizationRef = useRef<MonetizationSettings>(monetization);
  useEffect(() => { monetizationRef.current = monetization; }, [monetization]);

  const [creatorPayouts, setCreatorPayouts] = useState<CreatorPayout[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PAYOUTS);
      if (saved) {
        const parsed: CreatorPayout[] = JSON.parse(saved);
        const mockIds = new Set(['payout-101', 'payout-102', 'payout-103', 'payout-104']);
        return parsed.filter(p => !mockIds.has(p.id));
      }
      return INITIAL_CREATOR_PAYOUTS;
    } catch {
      return INITIAL_CREATOR_PAYOUTS;
    }
  });

  const [reportedComments, setReportedComments] = useState<ReportedComment[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COMMENTS);
      if (saved) {
        const parsed: ReportedComment[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(c => c && !FAKE_REPORT_IDS.has(c.id));
        }
      }
      return INITIAL_REPORTED_COMMENTS;
    } catch {
      return INITIAL_REPORTED_COMMENTS;
    }
  });

  const [moderationLogs, setModerationLogs] = useState<ModerationLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MOD_LOGS);
      if (saved) {
        const parsed: ModerationLog[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(l => l && !FAKE_MOD_LOG_IDS.has(l.id));
        }
      }
      return INITIAL_MODERATION_LOGS;
    } catch {
      return INITIAL_MODERATION_LOGS;
    }
  });

  const [users, setUsers] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USERS);
      if (saved) {
        const parsed: UserAccount[] = JSON.parse(saved);
        const mockIds = new Set(['usr-002', 'usr-003', 'usr-004', 'usr-005', 'usr-006']);
        const cleaned = parsed
          .filter(u => !mockIds.has(u.id))
          .map(u => isWilfriedEmail(u.email) ? { ...u, role: 'w.s.k' as const } : u);
        const hasAdmin = cleaned.some(u => u.role === 'w.s.k' || u.role === 'super_admin' || isWilfriedEmail(u.email));
        return hasAdmin ? cleaned : [INITIAL_USERS[0], ...cleaned];
      }
      return INITIAL_USERS;
    } catch {
      return INITIAL_USERS;
    }
  });

  const [coinTransactions, setCoinTransactions] = useState<CoinTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
      if (saved) {
        const parsed: CoinTransaction[] = JSON.parse(saved);
        const mockTxIds = new Set(['tx-001', 'tx-002', 'tx-003', 'tx-004']);
        return parsed.filter(t => !mockTxIds.has(t.id));
      }
      return INITIAL_COIN_TRANSACTIONS;
    } catch {
      return INITIAL_COIN_TRANSACTIONS;
    }
  });

  const [ads, setAds] = useState<AdBanner[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ADS);
      return saved ? JSON.parse(saved) : INITIAL_ADS;
    } catch {
      return INITIAL_ADS;
    }
  });

  const [lwsFiles, setLwsFiles] = useState<LwsStorageFile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LWS_FILES);
      return saved ? JSON.parse(saved) : INITIAL_LWS_FILES;
    } catch {
      return INITIAL_LWS_FILES;
    }
  });

  const [firebaseConfig, setFirebaseConfig] = useState<FirebaseSyncConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.FIREBASE);
      return saved ? JSON.parse(saved) : {
        projectId: firebaseAppletConfig.projectId,
        databaseId: firebaseAppletConfig.firestoreDatabaseId,
        authDomain: firebaseAppletConfig.authDomain,
        storageBucket: firebaseAppletConfig.storageBucket,
        isConnected: true,
        lastSyncedAt: new Date().toISOString(),
        autoSyncEnabled: true,
        syncState: 'synced'
      };
    } catch {
      return {
        projectId: firebaseAppletConfig.projectId,
        databaseId: firebaseAppletConfig.firestoreDatabaseId,
        authDomain: firebaseAppletConfig.authDomain,
        storageBucket: firebaseAppletConfig.storageBucket,
        isConnected: true,
        lastSyncedAt: new Date().toISOString(),
        autoSyncEnabled: true,
        syncState: 'synced'
      };
    }
  });

  const [isRefreshingCatalogue, setIsRefreshingCatalogue] = useState(false);

  // Site Header Banner State (synchronized across devices via Firestore config/site_settings)
  const [siteBannerUrl, setSiteBannerUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SITE_BANNER);
      return saved && saved.trim() ? saved : 'https://ozibd.net/REF.png';
    } catch {
      return 'https://ozibd.net/REF.png';
    }
  });

  // Real-time Server/LWS + Firestore sync listener (keeps Web and APK synchronized without overwriting newer edits)
  useEffect(() => {
    let hasServerBanner = false;

    const fetchInitial = async () => {
      try {
        const serverData = await fetchStudioDataFromServer();
        if (serverData) {
          if (Array.isArray(serverData.deletedSeriesIds)) {
            deletedSeriesIdsRef.current = mergeIdSets(deletedSeriesIdsRef.current, serverData.deletedSeriesIds);
            try {
              localStorage.setItem(STORAGE_KEYS.DELETED_SERIES, JSON.stringify(Array.from(deletedSeriesIdsRef.current)));
            } catch {}
          }
          if (typeof serverData.siteBannerUrl === 'string' && serverData.siteBannerUrl.trim()) {
            hasServerBanner = true;
            const normBanner = normalizeImageUrl(serverData.siteBannerUrl);
            setSiteBannerUrl(normBanner);
            try {
              localStorage.setItem(STORAGE_KEYS.SITE_BANNER, normBanner);
            } catch {}
          }
          if (Array.isArray(serverData.heroSlides) && serverData.heroSlides.length > 0) {
            const normSlides = serverData.heroSlides.map((s, idx) => ({
              ...s,
              imageUrl: normalizeImageUrl(s.imageUrl),
              logoUrl: s.logoUrl ? normalizeImageUrl(s.logoUrl) : '',
              order: s.order ?? (idx + 1)
            }));
            heroSlidesRef.current = normSlides;
            setHeroSlides(normSlides);
            try {
              localStorage.setItem(STORAGE_KEYS.HERO_SLIDES, JSON.stringify(normSlides));
            } catch {}
          }
          const srvMetrics = serverData.metrics;
          const applyServerMetricsToSeriesList = (list: Series[]): Series[] => {
            if (!srvMetrics) return list;
            return list.map(s => {
              const mReads = typeof srvMetrics.seriesReads?.[s.id] === 'number' ? srvMetrics.seriesReads[s.id] : 0;
              const mLikes = typeof srvMetrics.seriesLikes?.[s.id] === 'number' ? srvMetrics.seriesLikes[s.id] : 0;
              const updatedChapters = Array.isArray(s.chapters)
                ? s.chapters.map(ch => {
                    const chLikes = typeof srvMetrics.chapterLikes?.[ch.id] === 'number' ? srvMetrics.chapterLikes[ch.id] : 0;
                    return { ...ch, likesCount: Math.max(ch.likesCount || 0, chLikes) };
                  })
                : s.chapters;
              return {
                ...s,
                totalReads: Math.max(s.totalReads || 0, mReads),
                totalLikes: Math.max(s.totalLikes || 0, mLikes),
                ...(updatedChapters ? { chapters: updatedChapters } : {}),
              };
            });
          };

          if (Array.isArray(serverData.series) && serverData.series.length > 0) {
            const cleanedSrv = serverData.series.map(s => cleanSeries(s));
            const mergedSrv = mergeEntitiesByRecency(seriesRef.current, cleanedSrv, deletedSeriesIdsRef.current);
            const { deduplicated } = deduplicateSeries(mergedSrv);
            const withMetrics = applyServerMetricsToSeriesList(deduplicated);
            seriesRef.current = withMetrics;
            setSeries(withMetrics);
            try {
              localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(withMetrics));
            } catch {}
          } else if (srvMetrics && seriesRef.current.length > 0) {
            const withMetrics = applyServerMetricsToSeriesList(seriesRef.current);
            seriesRef.current = withMetrics;
            setSeries(withMetrics);
            try {
              localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(withMetrics));
            } catch {}
          }
          if (Array.isArray(serverData.articles) && serverData.articles.length > 0) {
            const mergedArticles = mergeEntitiesByRecency(articlesRef.current, serverData.articles);
            articlesRef.current = mergedArticles;
            setArticles(mergedArticles);
            try {
              localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(mergedArticles));
            } catch {}
          }
          if (Array.isArray(serverData.teasers) && serverData.teasers.length > 0) {
            const mergedTeasers = mergeEntitiesByRecency(teasersRef.current, serverData.teasers);
            teasersRef.current = mergedTeasers;
            setTeasers(mergedTeasers);
            try {
              localStorage.setItem(STORAGE_KEYS.TEASERS, JSON.stringify(mergedTeasers));
            } catch {}
          }
          if (Array.isArray(serverData.pressReleases) && serverData.pressReleases.length > 0) {
            const mergedPress = mergeEntitiesByRecency(pressReleasesRef.current, serverData.pressReleases);
            pressReleasesRef.current = mergedPress;
            setPressReleases(mergedPress);
            try {
              localStorage.setItem(STORAGE_KEYS.PRESS, JSON.stringify(mergedPress));
            } catch {}
          }
          const srvDownloadsCount = Math.max(
            typeof serverData.appVersion?.downloadsCount === 'number' ? serverData.appVersion.downloadsCount : 0,
            typeof srvMetrics?.apkDownloads === 'number' ? srvMetrics.apkDownloads : 0
          );
          if ((serverData.appVersion && serverData.appVersion.version) || srvDownloadsCount > 0) {
            setAppVersion(prev => {
              const next: AppVersionInfo = {
                ...prev,
                ...(serverData.appVersion || {}),
                downloadsCount: Math.max(prev.downloadsCount || 0, srvDownloadsCount),
              };
              appVersionRef.current = next;
              try {
                localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify(next));
              } catch {}
              return next;
            });
          }
        }

        const fb = initializeFirebaseCustom();
        if (fb.db) {
          try {
            const remoteSec = await fetchAdminSecurityFromFirestore(fb.db);
            if (remoteSec && remoteSec.passwordHash) {
              setAdminCredentials((prev) => {
                const updated = {
                  ...prev,
                  passwordHash: remoteSec.passwordHash,
                  allowedUsernames: remoteSec.allowedUsernames || prev.allowedUsernames,
                  lastChangedAt: remoteSec.lastChangedAt || prev.lastChangedAt
                };
                try {
                  localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(updated));
                } catch {}
                return updated;
              });
            }
          } catch {}

          if (!hasServerBanner) {
            try {
              const remoteSettings = await fetchSiteSettingsFromFirestore(fb.db);
              if (remoteSettings && remoteSettings.headerBannerUrl && !localStorage.getItem(STORAGE_KEYS.SITE_BANNER)) {
                setSiteBannerUrl(remoteSettings.headerBannerUrl);
                try {
                  localStorage.setItem(STORAGE_KEYS.SITE_BANNER, remoteSettings.headerBannerUrl);
                } catch {}
              }
            } catch {}
          }

          try {
            const remoteSlides = await fetchHeroSlidesFromFirestore(fb.db);
            if (remoteSlides && remoteSlides.length > 0) {
              const mergedSlides = mergeEntitiesByRecency(heroSlidesRef.current, remoteSlides);
              heroSlidesRef.current = mergedSlides;
              setHeroSlides(mergedSlides);
              try {
                localStorage.setItem(STORAGE_KEYS.HERO_SLIDES, JSON.stringify(mergedSlides));
              } catch {}
            }
          } catch {}

          const initialData = await fetchFirestoreSeriesNow(fb.db);
          if (initialData && initialData.length > 0) {
            const cleanedRemote = initialData.map(s => cleanSeries(s));
            const mergedSeries = mergeEntitiesByRecency(seriesRef.current, cleanedRemote, deletedSeriesIdsRef.current);
            const { deduplicated } = deduplicateSeries(mergedSeries);
            seriesRef.current = deduplicated;
            setSeries(deduplicated);
            try {
              localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(deduplicated));
            } catch {}
          }
        }

        const remoteArticles = await fetchArticlesFromFirestore();
        if (remoteArticles && remoteArticles.length > 0) {
          const mergedArticles = mergeEntitiesByRecency(articlesRef.current, remoteArticles);
          articlesRef.current = mergedArticles;
          setArticles(mergedArticles);
          try {
            localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(mergedArticles));
          } catch {}
        }

        const remoteTeasers = await fetchTeasersFromFirestore();
        if (remoteTeasers && remoteTeasers.length > 0) {
          const mergedTeasers = mergeEntitiesByRecency(teasersRef.current, remoteTeasers);
          teasersRef.current = mergedTeasers;
          setTeasers(mergedTeasers);
          try {
            localStorage.setItem(STORAGE_KEYS.TEASERS, JSON.stringify(mergedTeasers));
          } catch {}
        }

        const remotePress = await fetchPressFromFirestore();
        if (remotePress && remotePress.length > 0) {
          const mergedPress = mergeEntitiesByRecency(pressReleasesRef.current, remotePress);
          pressReleasesRef.current = mergedPress;
          setPressReleases(mergedPress);
          try {
            localStorage.setItem(STORAGE_KEYS.PRESS, JSON.stringify(mergedPress));
          } catch {}
        }

        const remoteMonetization = await fetchMonetizationFromFirestore();
        if (remoteMonetization) {
          setMonetization(remoteMonetization);
          try {
            localStorage.setItem(STORAGE_KEYS.MONETIZATION, JSON.stringify(remoteMonetization));
          } catch {}
        }

        try {
          const remoteUsers = await fetchUsersFromFirestore(fb.db);
          if (remoteUsers && remoteUsers.length > 0) {
            setUsers((prev) => {
              const foundOwner = prev.find(u => isWilfriedEmail(u.email) || u.role === 'w.s.k' || u.role === 'super_admin') || INITIAL_USERS[0];
              const ownerUser: UserAccount = isWilfriedEmail(foundOwner.email)
                ? { ...foundOwner, role: 'w.s.k' }
                : foundOwner;
              const otherUsers = remoteUsers.filter(u => !isWilfriedEmail(u.email));
              const merged = [ownerUser, ...otherUsers];
              try {
                localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }
        } catch {}
      } catch (err) {
        console.warn('Initial catalog fetch note:', err);
      }
    };
    fetchInitial();

    // 2. Real-time persistent onSnapshot listener (merges strictly by recency)
    const unsubscribeArticles = subscribeToFirestoreArticles((remoteArticles) => {
      if (remoteArticles && remoteArticles.length > 0) {
        const merged = mergeEntitiesByRecency(articlesRef.current, remoteArticles);
        articlesRef.current = merged;
        setArticles(merged);
        try {
          localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(merged));
        } catch {}
      }
    });

    const unsubscribeSeries = subscribeToFirestoreSeries((firestoreSeries) => {
      if (firestoreSeries && firestoreSeries.length > 0) {
        const currentMetricsMap = new Map<string, { reads: number; likes: number; chLikes: Map<string, number> }>();
        for (const existing of seriesRef.current) {
          const chMap = new Map<string, number>();
          for (const c of existing.chapters || []) {
            chMap.set(c.id, c.likesCount || 0);
          }
          currentMetricsMap.set(existing.id, {
            reads: existing.totalReads || 0,
            likes: existing.totalLikes || 0,
            chLikes: chMap,
          });
        }
        const cleanedRemote = firestoreSeries.map(s => cleanSeries(s));
        const merged = mergeEntitiesByRecency(seriesRef.current, cleanedRemote, deletedSeriesIdsRef.current);
        const { deduplicated } = deduplicateSeries(merged);
        const preserved = deduplicated.map(s => {
          const prevMetrics = currentMetricsMap.get(s.id);
          if (!prevMetrics) return s;
          return {
            ...s,
            totalReads: Math.max(s.totalReads || 0, prevMetrics.reads),
            totalLikes: Math.max(s.totalLikes || 0, prevMetrics.likes),
            chapters: Array.isArray(s.chapters)
              ? s.chapters.map(c => ({
                  ...c,
                  likesCount: Math.max(c.likesCount || 0, prevMetrics.chLikes.get(c.id) || 0),
                }))
              : s.chapters,
          };
        });
        seriesRef.current = preserved;
        setSeries(preserved);
        try {
          localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(preserved));
        } catch {}
      }
    });

    const unsubscribeVersion = subscribeToFirestoreAppVersion((remoteVersion) => {
      if (remoteVersion && remoteVersion.version) {
        setAppVersion((prev) => {
          const next = {
            ...prev,
            ...remoteVersion,
            downloadsCount: Math.max(prev.downloadsCount || 0, remoteVersion.downloadsCount || 0),
          };
          appVersionRef.current = next;
          try {
            localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify(next));
          } catch {}
          return next;
        });
      }
    });

    const unsubscribeBanner = subscribeToFirestoreSiteSettings((settings) => {
      if (settings?.headerBannerUrl && !hasServerBanner && !localStorage.getItem(STORAGE_KEYS.SITE_BANNER)) {
        setSiteBannerUrl(settings.headerBannerUrl);
        try {
          localStorage.setItem(STORAGE_KEYS.SITE_BANNER, settings.headerBannerUrl);
        } catch {}
      }
    });

    const unsubscribeHeroSlides = subscribeToFirestoreHeroSlides((remoteSlides) => {
      if (remoteSlides && remoteSlides.length > 0) {
        const merged = mergeEntitiesByRecency(heroSlidesRef.current, remoteSlides);
        heroSlidesRef.current = merged;
        setHeroSlides(merged);
        try {
          localStorage.setItem(STORAGE_KEYS.HERO_SLIDES, JSON.stringify(merged));
        } catch {}
      }
    });

    const unsubscribeTeasers = subscribeToFirestoreTeasers((remoteTeasers) => {
      if (remoteTeasers && remoteTeasers.length > 0) {
        const merged = mergeEntitiesByRecency(teasersRef.current, remoteTeasers);
        teasersRef.current = merged;
        setTeasers(merged);
        try {
          localStorage.setItem(STORAGE_KEYS.TEASERS, JSON.stringify(merged));
        } catch {}
      }
    });

    const unsubscribePress = subscribeToFirestorePress((remotePress) => {
      if (remotePress && remotePress.length > 0) {
        const merged = mergeEntitiesByRecency(pressReleasesRef.current, remotePress);
        pressReleasesRef.current = merged;
        setPressReleases(merged);
        try {
          localStorage.setItem(STORAGE_KEYS.PRESS, JSON.stringify(merged));
        } catch {}
      }
    });

    const unsubscribeMonetization = subscribeToFirestoreMonetization((remoteMonetization) => {
      if (remoteMonetization) {
        setMonetization(remoteMonetization);
        try {
          localStorage.setItem(STORAGE_KEYS.MONETIZATION, JSON.stringify(remoteMonetization));
        } catch {}
      }
    });

    return () => {
      unsubscribeArticles();
      unsubscribeSeries();
      unsubscribeVersion();
      unsubscribeBanner();
      unsubscribeHeroSlides();
      unsubscribeTeasers();
      unsubscribePress();
      unsubscribeMonetization();
    };
  }, []);

  // LocalStorage sync
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(series));
  }, [series]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TEASERS, JSON.stringify(teasers));
  }, [teasers]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRESS, JSON.stringify(pressReleases));
  }, [pressReleases]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify(appVersion));
  }, [appVersion]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions));
  }, [submissions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ANALYTICS, JSON.stringify(analytics));
  }, [analytics]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.FIREBASE, JSON.stringify(firebaseConfig));
  }, [firebaseConfig]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MONETIZATION, JSON.stringify(monetization));
  }, [monetization]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PAYOUTS, JSON.stringify(creatorPayouts));
  }, [creatorPayouts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.COMMENTS, JSON.stringify(reportedComments));
  }, [reportedComments]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MOD_LOGS, JSON.stringify(moderationLogs));
  }, [moderationLogs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_USER, JSON.stringify(adminUser));
  }, [adminUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(coinTransactions));
  }, [coinTransactions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ADS, JSON.stringify(ads));
  }, [ads]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(articles));
  }, [articles]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.LWS_FILES, JSON.stringify(lwsFiles));
  }, [lwsFiles]);

  // Auth actions
  const loginWithCredentials = useCallback(async (usernameInput: string, passwordInput: string, rememberMe: boolean = false) => {
    const cleanUser = usernameInput.trim().toLowerCase();
    const cleanPass = passwordInput.trim();

    if (!cleanUser || !cleanPass) {
      return { success: false, message: "Veuillez renseigner votre identifiant et votre mot de passe." };
    }

    // 1. Client-side cooldown pre-check (server also enforces per-IP rate limiting)
    const rateCheck = checkLoginRateLimit();
    if (rateCheck.isLocked) {
      return {
        success: false,
        isLocked: true,
        remainingSeconds: rateCheck.remainingLockoutSeconds,
        message: `Console administrative temporairement verrouillée par mesure de sécurité. Veuillez patienter ${rateCheck.remainingLockoutSeconds}s.`
      };
    }

    // 2. Validate authorized administrator identifier
    const isUsernameValid =
      adminCredentials.allowedUsernames.some(u => u.toLowerCase() === cleanUser) ||
      cleanUser === adminUser.email.toLowerCase() ||
      cleanUser === 'wilfriedcrea@gmail.com' ||
      cleanUser === 'admin';

    if (!isUsernameValid) {
      const failed = recordFailedLoginAttempt();
      return {
        success: false,
        isLocked: failed.isLocked,
        remainingSeconds: failed.remainingLockoutSeconds,
        message: failed.isLocked
          ? `Console verrouillée pour ${failed.remainingLockoutSeconds}s suite à trop d'échecs.`
          : "Identifiant administrateur inconnu ou non autorisé."
      };
    }

    // 3. Server-first verification (fail closed whenever backend is reachable)
    const srvRes = await loginStudioServer(cleanUser, cleanPass);
    let authenticated = false;

    if (!srvRes.unreachable) {
      if (!srvRes.success) {
        if (srvRes.needsBootstrap) {
          return {
            success: false,
            needsBootstrap: true,
            message: srvRes.error || "Aucun mot de passe administrateur configuré. Définissez d'abord votre mot de passe initial."
          };
        }
        if (srvRes.status === 429) {
          return {
            success: false,
            isLocked: true,
            remainingSeconds: 900,
            message: srvRes.error || "Trop de tentatives infructueuses. Réessayez plus tard."
          };
        }
        const failed = recordFailedLoginAttempt();
        const remainingTries = Math.max(0, 5 - failed.failedAttempts);
        return {
          success: false,
          isLocked: failed.isLocked,
          remainingSeconds: failed.remainingLockoutSeconds,
          message: failed.isLocked
            ? `Console verrouillée pour ${failed.remainingLockoutSeconds}s suite à des tentatives erronées.`
            : `${srvRes.error || 'Mot de passe administrateur incorrect.'} (${remainingTries} tentative${remainingTries > 1 ? 's' : ''} restante${remainingTries > 1 ? 's' : ''})`
        };
      }
      authenticated = true;
    } else {
      // Pure offline fallback: only works if an explicit non-empty local passwordHash was previously synced
      const isLocalValid = Boolean(adminCredentials.passwordHash) && (await verifyPassword(cleanPass, adminCredentials.passwordHash));
      if (!isLocalValid) {
        const failed = recordFailedLoginAttempt();
        return {
          success: false,
          isLocked: failed.isLocked,
          remainingSeconds: failed.remainingLockoutSeconds,
          message: "Serveur inaccessible et mot de passe local invalide."
        };
      }
      authenticated = true;
    }

    if (!authenticated) {
      return { success: false, message: "Authentification refusée." };
    }

    resetFailedLoginAttempts();
    setLastCloudError(null);

    const activePasswordHash = await hashPassword(cleanPass);
    const syncedCreds: AdminCredentials = {
      ...adminCredentials,
      passwordHash: activePasswordHash,
      lastChangedAt: new Date().toISOString()
    };
    setAdminCredentials(syncedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(syncedCreds));
    } catch {}

    const durationMs = rememberMe ? 24 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
    const sessionPayload = await generateAdminSessionToken(cleanUser, activePasswordHash, durationMs);
    adminSessionTokenRef.current = sessionPayload.token;

    setIsAuthenticated(true);
    const now = new Date().toISOString();
    setAdminUserState(prev => ({
      ...prev,
      lastLogin: now
    }));

    setModerationLogs(prev => [
      {
        id: `mod-auth-${Date.now()}`,
        moderatorEmail: adminUser.email,
        action: 'Connexion Administrateur Sécurisée',
        targetType: 'user',
        targetId: cleanUser,
        timestamp: now,
        details: `Session sécurisée active (Cookie HttpOnly & HMAC pour ${cleanUser})`
      },
      ...prev
    ]);

    return { success: true };
  }, [adminCredentials, adminUser]);

  const claimInitialAdminSetupAction = useCallback(async (usernameInput: string, passwordInput: string): Promise<{ success: boolean; message?: string }> => {
    const cleanUser = (usernameInput || 'admin').trim().toLowerCase();
    const cleanPass = (passwordInput || '').trim();
    if (cleanPass.length < 8) {
      return { success: false, message: "Le mot de passe initial doit contenir au moins 8 caractères." };
    }

    const res = await claimInitialAdminSetupOnServer(cleanUser, cleanPass);
    if (!res.unreachable && !res.success) {
      return { success: false, message: res.error || "Impossible d'initialiser l'accès administrateur." };
    }

    resetFailedLoginAttempts();
    setLastCloudError(null);

    const initialHash = await hashPassword(cleanPass);
    const syncedCreds: AdminCredentials = {
      allowedUsernames: Array.from(new Set([...adminCredentials.allowedUsernames, cleanUser, 'admin', 'wilfriedcrea@gmail.com'])),
      passwordHash: initialHash,
      lastChangedAt: new Date().toISOString()
    };
    setAdminCredentials(syncedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(syncedCreds));
    } catch {}

    const sessionPayload = await generateAdminSessionToken(cleanUser, initialHash, 24 * 60 * 60 * 1000);
    adminSessionTokenRef.current = sessionPayload.token;
    setIsAuthenticated(true);
    setAdminUserState(prev => ({
      ...prev,
      lastLogin: new Date().toISOString()
    }));

    return { success: true };
  }, [adminCredentials.allowedUsernames]);

  const loginWithGoogle = useCallback(async (): Promise<{ success: boolean; message?: string }> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const userEmail = (user.email || '').toLowerCase().trim();

      if (!user.emailVerified || !userEmail) {
        return {
          success: false,
          message: "Votre adresse e-mail Google doit être vérifiée pour accéder au Studio."
        };
      }

      const matchedDynamicAdmin =
        adminAccountsRef.current.find(
          (a) => normalizeAdminEmail(a.email) === userEmail && a.status === 'active'
        ) || (await fetchMyAdminAccountRecord(userEmail));

      const isAuthorizedAdmin =
        userEmail === 'wilfriedcrea@gmail.com' ||
        (Boolean(matchedDynamicAdmin) && matchedDynamicAdmin?.status === 'active') ||
        adminCredentials.allowedUsernames.some(u => u.toLowerCase() === userEmail);

      if (!isAuthorizedAdmin) {
        return {
          success: false,
          message: `Le compte Google (${userEmail}) n'est pas autorisé pour l'administration.`
        };
      }

      const idToken = await user.getIdToken();
      const srvGoogle = await loginStudioServerWithGoogleIdToken(idToken);
      if (!srvGoogle.unreachable && !srvGoogle.success) {
        return {
          success: false,
          message: srvGoogle.error || "Session Google refusée par le serveur Studio."
        };
      }

      resetFailedLoginAttempts();
      const sessionPayload = await generateAdminSessionToken(userEmail, adminCredentials.passwordHash, 24 * 60 * 60 * 1000);
      adminSessionTokenRef.current = sessionPayload.token;
      setIsAuthenticated(true);
      setLastCloudError(null);
      const now = new Date().toISOString();
      const mappedStudioRole =
        matchedDynamicAdmin?.role === 'moderator' ? 'Modérateur' : 'Super Admin';
      setAdminUserState(prev => ({
        ...prev,
        email: user.email || prev.email,
        name: user.displayName || matchedDynamicAdmin?.name || prev.name,
        avatarUrl: user.photoURL || matchedDynamicAdmin?.photoURL || prev.avatarUrl,
        lastLogin: now,
        role: mappedStudioRole
      }));
      return { success: true };
    } catch (err: any) {
      console.warn('Google Sign-in note:', err);
      return { success: false, message: mapAuthError(err) };
    }
  }, [adminCredentials]);

  const logoutAdmin = useCallback(async () => {
    adminSessionTokenRef.current = null;
    setIsAuthenticated(false);
    try {
      sessionStorage.removeItem('ozi_admin_session_v2');
      localStorage.removeItem('ozi_admin_session_v2');
      await logoutStudioServer();
      if (auth.currentUser && auth.currentUser.email?.toLowerCase() === 'wilfriedcrea@gmail.com') {
        await signOut(auth);
      }
    } catch {}
    setViewMode('accueil');
  }, [setViewMode]);

  const changeAdminPassword = useCallback(async (currentPass: string, newPass: string, isSuperAdminDirect?: boolean) => {
    if (!isAuthenticated) {
      return { success: false, message: "Vous devez d'abord vous connecter au Studio pour modifier le mot de passe." };
    }
    if (!newPass) {
      return { success: false, message: "Veuillez saisir le nouveau mot de passe." };
    }

    if (newPass.length < 8) {
      return { success: false, message: "Pour une sécurité maximale, le nouveau mot de passe doit comporter au moins 8 caractères." };
    }

    const isDirectAllowed = Boolean(
      isSuperAdminDirect &&
      isAuthenticated &&
      (adminUser.role === 'Super Admin' || adminUser.email.toLowerCase() === 'wilfriedcrea@gmail.com')
    );

    if (!isDirectAllowed) {
      if (!currentPass) {
        return { success: false, message: "Veuillez renseigner votre mot de passe actuel." };
      }
      if (adminCredentials.passwordHash) {
        const isCurrentValid = await verifyPassword(currentPass, adminCredentials.passwordHash);
        if (!isCurrentValid) {
          return { success: false, message: "Le mot de passe actuel est incorrect. Modification refusée." };
        }
      }
    }

    const srvChange = await changeStudioServerPassword(newPass);
    if (!srvChange.unreachable && !srvChange.success) {
      return { success: false, message: srvChange.error || "Le serveur a refusé la modification du mot de passe." };
    }

    const newHash = await hashPassword(newPass);
    const updatedCreds: AdminCredentials = {
      ...adminCredentials,
      passwordHash: newHash,
      lastChangedAt: new Date().toISOString()
    };

    setAdminCredentials(updatedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(updatedCreds));
    } catch {}

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncAdminSecurityToFirestore(fb.db, {
            passwordHash: newHash,
            allowedUsernames: updatedCreds.allowedUsernames,
            lastChangedAt: updatedCreds.lastChangedAt
          });
        }
      } catch (syncErr) {
        console.warn("Could not sync updated credentials to Firestore:", syncErr);
      }
    }

    resetFailedLoginAttempts();
    const updatedSession = await generateAdminSessionToken(adminUser.email, newHash);
    adminSessionTokenRef.current = updatedSession.token;

    return { success: true, message: "Mot de passe administrateur renouvelé avec succès !" };
  }, [adminCredentials, adminUser.email, adminUser.role, isAuthenticated]);

  const setAdminUser = useCallback((user: AdminUser) => {
    setAdminUserState(user);
  }, []);

  // Webtoon Reader Controls
  const openReader = useCallback((seriesId: string, chapterId?: string) => {
    const targetSeries = series.find(s => s.id === seriesId || s.slug === seriesId);
    if (!targetSeries) return;
    if (targetSeries.published === false && !isAuthenticated) return;

    const availableChapters: Chapter[] = (targetSeries.chapters && targetSeries.chapters.length > 0)
      ? targetSeries.chapters
      : [
          {
            id: `${targetSeries.id}-ch-1`,
            seriesId: targetSeries.id,
            chapterNumber: 1,
            title: 'Prologue & Chapitre 1',
            releaseDate: targetSeries.updatedAt || '2026-08-20',
            isFree: true,
            coinsRequired: 0,
            likesCount: 0,
            readTimeMinutes: 5,
            summary: `Découvrez les premières planches et l'univers captivant de ${targetSeries.title}.`,
            pages: [
              targetSeries.bannerUrl || targetSeries.coverUrl,
              targetSeries.coverUrl
            ]
          }
        ];

    let targetChapter: Chapter | undefined;
    if (chapterId) {
      targetChapter = availableChapters.find(c => c.id === chapterId);
    }
    if (!targetChapter) {
      targetChapter = availableChapters[0];
    }

    const fullSeries: Series = {
      ...targetSeries,
      chapters: availableChapters
    };

    setActiveReaderSeries(fullSeries);
    setActiveReaderChapter(targetChapter);

    // Increment real read stats locally + persist to server
    const nextSeriesList = seriesRef.current.map(s =>
      s.id === targetSeries.id ? { ...s, totalReads: (s.totalReads || 0) + 1 } : s
    );
    seriesRef.current = nextSeriesList;
    setSeries(nextSeriesList);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeriesList));
    } catch {}
    setAnalytics(prev => ({
      ...prev,
      totalReads: nextSeriesList.reduce((acc, s) => acc + (s.totalReads || 0), 0),
      activeReadersToday: (prev.activeReadersToday || 0) + 1,
    }));

    incrementReadMetricOnServer(targetSeries.id).then((srvRes) => {
      if (srvRes.success && typeof srvRes.totalReads === 'number') {
        const synced = seriesRef.current.map(s =>
          s.id === targetSeries.id
            ? { ...s, totalReads: Math.max(s.totalReads || 0, srvRes.totalReads!) }
            : s
        );
        seriesRef.current = synced;
        setSeries(synced);
        try {
          localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(synced));
        } catch {}
      }
    });
  }, [series, isAuthenticated]);

  const closeReader = useCallback(() => {
    ambientAudio.stop();
    setActiveReaderSeries(null);
    setActiveReaderChapter(null);
  }, []);

  // Teaser Modal Controls
  const openTeaserModal = useCallback((teaser: Teaser) => {
    setActiveVideoTeaser(teaser);
    setTeasers(prev => prev.map(t => t.id === teaser.id ? { ...t, viewsCount: t.viewsCount + 1 } : t));
  }, []);

  const closeTeaserModal = useCallback(() => {
    setActiveVideoTeaser(null);
  }, []);

  // Series CRUD
  const addSeries = useCallback(async (newSeriesData: Omit<Series, 'id' | 'slug' | 'totalReads' | 'totalLikes' | 'rating' | 'reviewsCount' | 'updatedAt'>) => {
    const id = `series-${Date.now()}`;
    const slug = newSeriesData.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const nowIso = new Date().toISOString();
    const newSeries: Series = cleanSeries({
      ...newSeriesData,
      id,
      slug,
      totalReads: 0,
      totalLikes: 0,
      rating: 0,
      reviewsCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      chapters: newSeriesData.chapters || []
    });

    const replacedIds: string[] = [];
    const filtered = seriesRef.current.filter(s => {
      const sameSlug = (s.slug || '').trim().toLowerCase() === slug;
      const sameTitle = (s.title || '').trim().toLowerCase() === newSeriesData.title.trim().toLowerCase();
      if (sameSlug || sameTitle) {
        if (s.id !== id) replacedIds.push(s.id);
        return false;
      }
      return s.id !== id;
    });
    const nextSeries = [newSeries, ...filtered];
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries));
    } catch {}
    setAnalytics(prev => ({ ...prev, seriesCount: prev.seriesCount + 1 }));

    await pushStudioDataPatch({
      series: nextSeries,
      deletedSeriesIds: Array.from(deletedSeriesIdsRef.current)
    });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          replacedIds.forEach(rId => deleteSeriesFromFirestore(fb.db!, rId).catch(() => {}));
          await syncSeriesToFirestore(fb.db, newSeries).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const updateSeries = useCallback(async (id: string, updates: Partial<Series>): Promise<boolean> => {
    const existing = seriesRef.current.find(s => s.id === id);
    if (!existing) return false;
    const nowIso = new Date().toISOString();
    const targetUpdated: Series = cleanSeries({ ...existing, ...updates, updatedAt: nowIso }, existing);
    const nextSeries = seriesRef.current.map(s => (s.id === id ? targetUpdated : s));
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries));
    } catch {}

    const srvRes = await pushStudioDataPatch({
      series: nextSeries,
      deletedSeriesIds: Array.from(deletedSeriesIdsRef.current)
    });
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncSeriesToFirestore(fb.db, targetUpdated).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, []);

  const deleteSeries = useCallback(async (id: string) => {
    const target = seriesRef.current.find(s => s.id === id || s.slug === id);
    const slug = target?.slug;
    const title = target?.title;
    const titleSlug = title ? title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : '';

    deletedSeriesIdsRef.current.add(id);
    deletedSeriesIdsRef.current.add(id.toLowerCase());
    if (slug) {
      deletedSeriesIdsRef.current.add(slug);
      deletedSeriesIdsRef.current.add(slug.toLowerCase());
    }
    if (titleSlug) {
      deletedSeriesIdsRef.current.add(titleSlug);
      deletedSeriesIdsRef.current.add(titleSlug.toLowerCase());
    }
    const deletedArr = Array.from(deletedSeriesIdsRef.current);
    try {
      localStorage.setItem(STORAGE_KEYS.DELETED_SERIES, JSON.stringify(deletedArr));
    } catch {}

    const updatedList = seriesRef.current.filter(s => {
      if (s.id === id || s.slug === id) return false;
      if (slug && (s.slug === slug || s.id === slug)) return false;
      if (title && s.title?.trim().toLowerCase() === title.trim().toLowerCase()) return false;
      return true;
    });
    seriesRef.current = updatedList;
    setSeries(updatedList);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(updatedList));
    } catch {}
    setAnalytics(prev => ({ ...prev, seriesCount: Math.max(0, prev.seriesCount - 1) }));

    await pushStudioDataPatch({
      series: updatedList,
      deletedSeriesIds: deletedArr
    });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          const toRecord = [id];
          if (slug && slug !== id) toRecord.push(slug);
          if (titleSlug && titleSlug !== id && titleSlug !== slug) toRecord.push(titleSlug);
          await recordDeletedSeriesToFirestore(fb.db, ...toRecord).catch(() => {});
          await deleteSeriesFromFirestore(fb.db, id, slug, title).catch(() => {});
        }
      } catch {}
    }
  }, []);

  // Chapters CRUD
  const addChapter = useCallback(async (seriesId: string, chapterData: Omit<Chapter, 'id' | 'seriesId' | 'releaseDate' | 'likesCount'>) => {
    const target = seriesRef.current.find(s => s.id === seriesId);
    if (!target) return;
    const chapterId = `ch-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const newChapter: Chapter = normalizeChapterMedia({
      ...chapterData,
      id: chapterId,
      seriesId,
      releaseDate: nowIso.split('T')[0],
      likesCount: 0
    });
    const updatedChapters = [...(target.chapters || []), newChapter];
    const updatedSeries: Series = {
      ...target,
      chapters: updatedChapters,
      chaptersCount: updatedChapters.length,
      updatedAt: nowIso
    };
    const nextSeries = seriesRef.current.map(s => (s.id === seriesId ? updatedSeries : s));
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try { localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries)); } catch {}
    setAnalytics(prev => ({ ...prev, chaptersPublished: prev.chaptersPublished + 1 }));

    await pushStudioDataPatch({ series: nextSeries });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncSeriesToFirestore(fb.db, updatedSeries).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const updateChapter = useCallback(async (seriesId: string, chapterId: string, updates: Partial<Chapter>) => {
    const target = seriesRef.current.find(s => s.id === seriesId);
    if (!target || !target.chapters) return;
    const nowIso = new Date().toISOString();
    const updatedChapters = target.chapters.map(c =>
      c.id === chapterId ? normalizeChapterMedia({ ...c, ...updates }) : c
    );
    const updatedSeries: Series = { ...target, chapters: updatedChapters, updatedAt: nowIso };
    const nextSeries = seriesRef.current.map(s => (s.id === seriesId ? updatedSeries : s));
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try { localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries)); } catch {}

    await pushStudioDataPatch({ series: nextSeries });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncSeriesToFirestore(fb.db, updatedSeries).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const deleteChapter = useCallback(async (seriesId: string, chapterId: string) => {
    const target = seriesRef.current.find(s => s.id === seriesId);
    if (!target || !target.chapters) return;
    const updatedChapters = target.chapters.filter(c => c.id !== chapterId);
    const updatedSeries: Series = { ...target, chapters: updatedChapters, chaptersCount: updatedChapters.length, updatedAt: new Date().toISOString() };
    const nextSeries = seriesRef.current.map(s => (s.id === seriesId ? updatedSeries : s));
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try { localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries)); } catch {}

    await pushStudioDataPatch({ series: nextSeries });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncSeriesToFirestore(fb.db, updatedSeries).catch(() => {});
        }
      } catch {}
    }
  }, []);

  // Teasers CRUD
  const addTeaser = useCallback(async (teaserData: Omit<Teaser, 'id' | 'viewsCount' | 'releaseDate'>) => {
    const newTeaser: Teaser = {
      ...teaserData,
      id: `teaser-${Date.now()}`,
      viewsCount: 0,
      releaseDate: new Date().toISOString().split('T')[0]
    };
    const nextTeasers = [newTeaser, ...teasersRef.current];
    teasersRef.current = nextTeasers;
    setTeasers(nextTeasers);

    await pushStudioDataPatch({ teasers: nextTeasers });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncTeaserToFirestore(fb.db, newTeaser).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const updateTeaser = useCallback(async (id: string, updates: Partial<Teaser>) => {
    const target = teasersRef.current.find(t => t.id === id);
    if (!target) return;
    const updatedTeaser: Teaser = { ...target, ...updates };
    const nextTeasers = teasersRef.current.map(t => (t.id === id ? updatedTeaser : t));
    teasersRef.current = nextTeasers;
    setTeasers(nextTeasers);

    await pushStudioDataPatch({ teasers: nextTeasers });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncTeaserToFirestore(fb.db, updatedTeaser).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const deleteTeaser = useCallback(async (id: string) => {
    const nextTeasers = teasersRef.current.filter(t => t.id !== id);
    teasersRef.current = nextTeasers;
    setTeasers(nextTeasers);

    await pushStudioDataPatch({ teasers: nextTeasers });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await deleteTeaserFromFirestore(fb.db, id).catch(() => {});
        }
      } catch {}
    }
  }, []);

  // Press CRUD
  const addPressRelease = useCallback(async (pressData: Omit<PressRelease, 'id' | 'slug' | 'date'>) => {
    const slug = pressData.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newPress: PressRelease = {
      ...pressData,
      id: `press-${Date.now()}`,
      slug,
      date: new Date().toISOString().split('T')[0]
    };
    const nextPress = [newPress, ...pressReleasesRef.current];
    pressReleasesRef.current = nextPress;
    setPressReleases(nextPress);

    await pushStudioDataPatch({ pressReleases: nextPress });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncPressToFirestore(fb.db, newPress).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const updatePressRelease = useCallback(async (id: string, updates: Partial<PressRelease>) => {
    const target = pressReleasesRef.current.find(p => p.id === id);
    if (!target) return;
    const updatedPress: PressRelease = { ...target, ...updates };
    const nextPress = pressReleasesRef.current.map(p => (p.id === id ? updatedPress : p));
    pressReleasesRef.current = nextPress;
    setPressReleases(nextPress);

    await pushStudioDataPatch({ pressReleases: nextPress });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncPressToFirestore(fb.db, updatedPress).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const deletePressRelease = useCallback(async (id: string) => {
    const nextPress = pressReleasesRef.current.filter(p => p.id !== id);
    pressReleasesRef.current = nextPress;
    setPressReleases(nextPress);

    await pushStudioDataPatch({ pressReleases: nextPress });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await deletePressFromFirestore(fb.db, id).catch(() => {});
        }
      } catch {}
    }
  }, []);

  // Articles CRUD
  const addArticle = useCallback(async (articleData: Omit<Article, 'id' | 'slug'>) => {
    const id = `art-${Date.now()}`;
    const slug = articleData.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newArticle: Article = {
      ...articleData,
      id,
      slug,
      published: articleData.published !== undefined ? articleData.published : true,
      publishedAt: articleData.publishedAt || new Date().toISOString().split('T')[0]
    };
    const nextArticles = [newArticle, ...articlesRef.current];
    articlesRef.current = nextArticles;
    setArticles(nextArticles);

    await pushStudioDataPatch({ articles: nextArticles });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncArticleToFirestore(fb.db, newArticle).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const updateArticle = useCallback(async (id: string, updates: Partial<Article>) => {
    const target = articlesRef.current.find(a => a.id === id);
    if (!target) return;
    const updatedArticle: Article = { ...target, ...updates };
    const nextArticles = articlesRef.current.map(a => (a.id === id ? updatedArticle : a));
    articlesRef.current = nextArticles;
    setArticles(nextArticles);

    await pushStudioDataPatch({ articles: nextArticles });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncArticleToFirestore(fb.db, updatedArticle).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const deleteArticle = useCallback(async (id: string) => {
    const nextArticles = articlesRef.current.filter(a => a.id !== id);
    articlesRef.current = nextArticles;
    setArticles(nextArticles);

    await pushStudioDataPatch({ articles: nextArticles });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await deleteArticleFromFirestore(fb.db, id).catch(() => {});
        }
      } catch {}
    }
  }, []);

  // Version Info
  const updateAppVersion = useCallback(async (updates: Partial<AppVersionInfo>) => {
    const targetUpdated: AppVersionInfo = { ...appVersionRef.current, ...updates };
    appVersionRef.current = targetUpdated;
    setAppVersion(targetUpdated);

    await pushStudioDataPatch({ appVersion: targetUpdated });

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncAppVersionToFirestore(fb.db, targetUpdated).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const recordApkDownload = useCallback(() => {
    setAppVersion(prev => {
      const nextCount = (prev.downloadsCount || 0) + 1;
      const next = { ...prev, downloadsCount: nextCount };
      appVersionRef.current = next;
      try {
        localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify(next));
      } catch {}
      return next;
    });
    setAnalytics(prev => ({
      ...prev,
      apkDownloads: (appVersionRef.current.downloadsCount || 0),
    }));
    incrementApkDownloadMetricOnServer().then((res) => {
      if (res.success && typeof res.downloadsCount === 'number') {
        setAppVersion(prev => {
          const mergedCount = Math.max(prev.downloadsCount || 0, res.downloadsCount!);
          const next = { ...prev, downloadsCount: mergedCount };
          appVersionRef.current = next;
          try {
            localStorage.setItem(STORAGE_KEYS.VERSION, JSON.stringify(next));
          } catch {}
          return next;
        });
      }
    });
  }, []);

  // Keep analytics KPI counters synced with real series, APK downloads, and registered users
  useEffect(() => {
    const computedReads = series.reduce((acc, s) => acc + (s.totalReads || 0), 0);
    const computedChapters = series.reduce((acc, s) => acc + (s.chapters?.length || s.chaptersCount || 0), 0);
    const computedDownloads = appVersion.downloadsCount || 0;
    const computedUsers = users.length;
    setAnalytics(prev => {
      if (
        prev.totalReads === computedReads &&
        prev.apkDownloads === computedDownloads &&
        prev.seriesCount === series.length &&
        prev.chaptersPublished === computedChapters &&
        prev.totalUsers === computedUsers
      ) {
        return prev;
      }
      const next: AnalyticsOverview = {
        ...prev,
        totalReads: computedReads,
        apkDownloads: computedDownloads,
        seriesCount: series.length,
        chaptersPublished: computedChapters,
        totalUsers: computedUsers,
      };
      try {
        localStorage.setItem(STORAGE_KEYS.ANALYTICS, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [series, appVersion.downloadsCount, users.length]);

  // Creator submissions
  const submitCreatorProject = useCallback(async (data: Omit<CreatorSubmission, 'id' | 'status' | 'submittedAt'>): Promise<{ success: boolean; error?: string }> => {
    const emailBlocked = isCurrentUserBlocked || (await checkIsEmailBlocked(data.email));
    if (emailBlocked) {
      return { success: false, error: BLOCKED_EMAIL_ERROR_MESSAGE };
    }

    const newSub: CreatorSubmission = {
      ...data,
      id: `sub-${Date.now()}`,
      status: 'pending',
      submittedAt: new Date().toISOString()
    };
    setSubmissions(prev => [newSub, ...prev]);

    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncSubmissionToFirestore(fb.db, newSub);
      }
    } catch (err) {
      console.warn('Sync creator submission warning:', err);
    }
    return { success: true };
  }, [isCurrentUserBlocked]);

  const updateSubmissionStatus = useCallback((id: string, status: CreatorSubmission['status'], notes?: string) => {
    setSubmissions(prev => prev.map(s => s.id === id ? { ...s, status, notes: notes !== undefined ? notes : s.notes } : s));
  }, []);

  // Likes
  const likeSeries = useCallback((seriesId: string) => {
    const nextSeries = seriesRef.current.map(s =>
      s.id === seriesId ? { ...s, totalLikes: (s.totalLikes || 0) + 1 } : s
    );
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries));
    } catch {}
    incrementLikeMetricOnServer(seriesId).then((res) => {
      if (res.success && typeof res.totalLikes === 'number') {
        const synced = seriesRef.current.map(s =>
          s.id === seriesId ? { ...s, totalLikes: Math.max(s.totalLikes || 0, res.totalLikes!) } : s
        );
        seriesRef.current = synced;
        setSeries(synced);
        try {
          localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(synced));
        } catch {}
      }
    });
  }, []);

  const likeChapter = useCallback((seriesId: string, chapterId: string) => {
    const nextSeries = seriesRef.current.map(s => {
      if (s.id === seriesId && s.chapters) {
        return {
          ...s,
          totalLikes: (s.totalLikes || 0) + 1,
          chapters: s.chapters.map(c =>
            c.id === chapterId ? { ...c, likesCount: (c.likesCount || 0) + 1 } : c
          )
        };
      }
      return s;
    });
    seriesRef.current = nextSeries;
    setSeries(nextSeries);
    try {
      localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(nextSeries));
    } catch {}
    incrementLikeMetricOnServer(seriesId, chapterId).then((res) => {
      if (res.success) {
        const synced = seriesRef.current.map(s => {
          if (s.id !== seriesId) return s;
          return {
            ...s,
            totalLikes: typeof res.totalLikes === 'number' ? Math.max(s.totalLikes || 0, res.totalLikes) : s.totalLikes,
            chapters: Array.isArray(s.chapters)
              ? s.chapters.map(c =>
                  c.id === chapterId && typeof res.chapterLikes === 'number'
                    ? { ...c, likesCount: Math.max(c.likesCount || 0, res.chapterLikes) }
                    : c
                )
              : s.chapters,
          };
        });
        seriesRef.current = synced;
        setSeries(synced);
        try {
          localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(synced));
        } catch {}
      }
    });
  }, []);

  // Moderation Actions
  const addModerationLog = useCallback((action: string, targetType: ModerationLog['targetType'], targetId: string, details: string) => {
    const newLog: ModerationLog = {
      id: `log-${Date.now()}`,
      moderatorEmail: adminUser.email,
      action,
      targetType,
      targetId,
      details,
      timestamp: new Date().toISOString()
    };
    setModerationLogs(prev => [newLog, ...prev]);
  }, [adminUser.email]);

  const moderateComment = useCallback((commentId: string, action: 'approved' | 'hidden' | 'deleted', notes?: string) => {
    setReportedComments(prev => prev.map(c => {
      if (c.id === commentId) {
        return {
          ...c,
          status: action,
          moderatorNotes: notes || c.moderatorNotes
        };
      }
      return c;
    }));
    addModerationLog(
      `Modération Commentaire (${action})`,
      'comment',
      commentId,
      `Action de modération '${action}' appliquée par ${adminUser.email}.${notes ? ` Note: ${notes}` : ''}`
    );
  }, [addModerationLog, adminUser.email]);

  const deleteReportedComment = useCallback((commentId: string) => {
    setReportedComments(prev => prev.filter(c => c.id !== commentId));
    addModerationLog('Suppression définitive', 'comment', commentId, `Commentaire supprimé par ${adminUser.email}`);
  }, [addModerationLog, adminUser.email]);

  // Monetization Actions
  const updateMonetizationSettings = useCallback(async (updates: Partial<MonetizationSettings>) => {
    const updatedMonetization: MonetizationSettings = { ...monetizationRef.current, ...updates };
    monetizationRef.current = updatedMonetization;
    setMonetization(updatedMonetization);
    addModerationLog(
      'Mise à jour Paramètres Monétisation',
      'monetization',
      'settings',
      `Modification des taux et paramètres de monétisation par ${adminUser.email}`
    );
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncMonetizationToFirestore(fb.db, updatedMonetization);
      }
    } catch (err) {
      console.warn('Sync monetization settings to Firestore warning:', err);
    }
  }, [addModerationLog, adminUser.email]);

  const updateCoinPack = useCallback(async (packId: string, updates: Partial<CoinPack>) => {
    const updatedMonetization: MonetizationSettings = {
      ...monetizationRef.current,
      coinPacks: monetizationRef.current.coinPacks.map(p => p.id === packId ? { ...p, ...updates } : p)
    };
    monetizationRef.current = updatedMonetization;
    setMonetization(updatedMonetization);
    addModerationLog(
      'Mise à jour Pack de Coins',
      'monetization',
      packId,
      `Ajustement du pack de coins ${packId}`
    );
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncMonetizationToFirestore(fb.db, updatedMonetization);
      }
    } catch (err) {
      console.warn('Sync update coin pack to Firestore warning:', err);
    }
  }, [addModerationLog]);

  const addCoinPack = useCallback(async (pack: Omit<CoinPack, 'id'>) => {
    const newPack: CoinPack = {
      ...pack,
      id: `pack-${Date.now()}`
    };
    const updatedMonetization: MonetizationSettings = {
      ...monetizationRef.current,
      coinPacks: [...monetizationRef.current.coinPacks, newPack]
    };
    monetizationRef.current = updatedMonetization;
    setMonetization(updatedMonetization);
    addModerationLog(
      'Ajout Pack de Coins',
      'monetization',
      newPack.id,
      `Création du pack ${newPack.name} (${newPack.coins} Coins à ${newPack.priceXof} FCFA)`
    );
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncMonetizationToFirestore(fb.db, updatedMonetization);
      }
    } catch (err) {
      console.warn('Sync add coin pack to Firestore warning:', err);
    }
  }, [addModerationLog]);

  const deleteCoinPack = useCallback(async (packId: string) => {
    const updatedMonetization: MonetizationSettings = {
      ...monetizationRef.current,
      coinPacks: monetizationRef.current.coinPacks.filter(p => p.id !== packId)
    };
    monetizationRef.current = updatedMonetization;
    setMonetization(updatedMonetization);
    addModerationLog('Suppression Pack de Coins', 'monetization', packId, `Suppression du pack ${packId}`);
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncMonetizationToFirestore(fb.db, updatedMonetization);
      }
    } catch (err) {
      console.warn('Sync delete coin pack to Firestore warning:', err);
    }
  }, [addModerationLog]);

  const togglePaymentGateway = useCallback(async (gatewayId: string) => {
    const updatedMonetization: MonetizationSettings = {
      ...monetizationRef.current,
      supportedPaymentGateways: monetizationRef.current.supportedPaymentGateways.map(g => 
        g.id === gatewayId ? { ...g, isActive: !g.isActive } : g
      )
    };
    monetizationRef.current = updatedMonetization;
    setMonetization(updatedMonetization);
    try {
      const fb = initializeFirebaseCustom();
      if (fb.db) {
        await syncMonetizationToFirestore(fb.db, updatedMonetization);
      }
    } catch (err) {
      console.warn('Sync payment gateway to Firestore warning:', err);
    }
  }, []);

  const approvePayout = useCallback((payoutId: string) => {
    setCreatorPayouts(prev => prev.map(p => {
      if (p.id === payoutId) {
        return {
          ...p,
          status: 'paid',
          processedAt: new Date().toISOString()
        };
      }
      return p;
    }));
    addModerationLog(
      'Virement Créateur Approuvé',
      'payout',
      payoutId,
      `Versement validé et exécuté pour le créateur via le compte admin ${adminUser.email}`
    );
  }, [addModerationLog, adminUser.email]);

  const rejectPayout = useCallback((payoutId: string, reason?: string) => {
    setCreatorPayouts(prev => prev.map(p => {
      if (p.id === payoutId) {
        return {
          ...p,
          status: 'rejected',
          processedAt: new Date().toISOString()
        };
      }
      return p;
    }));
    addModerationLog(
      'Virement Créateur Rejeté',
      'payout',
      payoutId,
      `Demande de versement rejetée.${reason ? ` Motif: ${reason}` : ''}`
    );
  }, [addModerationLog]);

  const createPayoutRequest = useCallback((payout: Omit<CreatorPayout, 'id' | 'status' | 'requestedAt'>) => {
    const newPayout: CreatorPayout = {
      ...payout,
      id: `payout-${Date.now()}`,
      status: 'pending',
      requestedAt: new Date().toISOString()
    };
    setCreatorPayouts(prev => [newPayout, ...prev]);
  }, []);

  // Users management
  const updateUserRole = useCallback((userId: string, newRole: UserAccount['role']) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
    addModerationLog('Modification Rôle Utilisateur', 'user', userId, `Nouveau rôle: ${newRole}`);
  }, [addModerationLog]);

  const adjustUserCoins = useCallback((userId: string, amount: number, reason: string) => {
    setUsers(prev => prev.map(u => {
      if (u.id === userId) {
        const newBalance = Math.max(0, u.coinsBalance + amount);
        return { ...u, coinsBalance: newBalance };
      }
      return u;
    }));

    setReaderProfile(prev => {
      if (prev && prev.uid === userId) {
        return { ...prev, coinsBalance: Math.max(0, (prev.coinsBalance || 0) + amount) };
      }
      return prev;
    });

    const targetUser = users.find(u => u.id === userId);
    if (targetUser) {
      const newTx: CoinTransaction = {
        id: `tx-${Date.now()}`,
        userId,
        userName: targetUser.name,
        userEmail: targetUser.email,
        type: amount >= 0 ? 'admin_credit' : 'admin_debit',
        coins: amount,
        description: reason || (amount >= 0 ? 'Crédit manuel par Super Admin' : 'Débit manuel par Super Admin'),
        timestamp: new Date().toISOString(),
        status: 'completed'
      };
      setCoinTransactions(prev => [newTx, ...prev]);
    }

    addModerationLog(
      amount >= 0 ? 'Crédit Manuel Coins' : 'Débit Manuel Coins',
      'user',
      userId,
      `${amount > 0 ? '+' : ''}${amount} Coins. Motif: ${reason}`
    );
  }, [addModerationLog, users]);

  const isEmailBlockedFn = useCallback((email?: string | null): boolean => {
    const norm = normalizeBlockedEmail(email);
    if (!norm || isWilfriedEmail(norm)) return false;
    return blockedEmailsRef.current.some((b) => normalizeBlockedEmail(b.email) === norm);
  }, []);

  const blockUserEmail = useCallback(
    async (email: string, reason?: string): Promise<{ success: boolean; error?: string }> => {
      const norm = normalizeBlockedEmail(email);
      if (isWilfriedEmail(norm)) {
        return { success: false, error: 'Impossible de bloquer le compte fondateur.' };
      }
      const res = await blockEmailEverywhere({
        email: norm,
        reason,
        blockedBy: currentUser?.email || adminUser.email,
      });
      if (res.success && res.record) {
        setBlockedEmails((prev) => {
          const filtered = prev.filter((item) => normalizeBlockedEmail(item.email) !== norm);
          return [res.record!, ...filtered];
        });
        setUsers((prev) =>
          prev.map((u) =>
            normalizeBlockedEmail(u.email) === norm ? { ...u, isBanned: true } : u
          )
        );
        addModerationLog(
          'Blocage E-mail',
          'user',
          norm,
          `Adresse e-mail ${norm} bloquée par ${currentUser?.email || adminUser.email}.${reason ? ` Motif: ${reason}` : ''}`
        );
      }
      return { success: res.success, error: res.error };
    },
    [addModerationLog, adminUser.email, currentUser?.email]
  );

  const unblockUserEmail = useCallback(
    async (email: string): Promise<{ success: boolean; error?: string }> => {
      const norm = normalizeBlockedEmail(email);
      const res = await unblockEmailEverywhere(norm);
      if (res.success) {
        setBlockedEmails((prev) =>
          prev.filter((item) => normalizeBlockedEmail(item.email) !== norm)
        );
        setUsers((prev) =>
          prev.map((u) =>
            normalizeBlockedEmail(u.email) === norm ? { ...u, isBanned: false } : u
          )
        );
        addModerationLog(
          'Déblocage E-mail',
          'user',
          norm,
          `Adresse e-mail ${norm} débloquée par ${currentUser?.email || adminUser.email}.`
        );
      }
      return res;
    },
    [addModerationLog, adminUser.email, currentUser?.email]
  );

  const toggleUserBan = useCallback((userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || isWilfriedEmail(target.email)) return;
    const nextState = !target.isBanned;

    setUsers(prev => prev.map(u => (u.id === userId ? { ...u, isBanned: nextState } : u)));
    addModerationLog(
      nextState ? 'Bannissement Utilisateur' : 'Débannissement Utilisateur',
      'user',
      userId,
      `Statut de bannissement changé vers: ${nextState ? 'Banni' : 'Actif'}`
    );

    if (target.email && !target.email.endsWith('@reader.ozibd.net')) {
      if (nextState) {
        blockEmailEverywhere({
          email: target.email,
          reason: 'Utilisateur banni par l’administration',
          blockedBy: currentUser?.email || adminUser.email,
        }).then((res) => {
          if (res.success && res.record) {
            const norm = normalizeBlockedEmail(target.email);
            setBlockedEmails((prev) => {
              const filtered = prev.filter((item) => normalizeBlockedEmail(item.email) !== norm);
              return [res.record!, ...filtered];
            });
          }
        });
      } else {
        unblockEmailEverywhere(target.email).then((res) => {
          if (res.success) {
            const norm = normalizeBlockedEmail(target.email);
            setBlockedEmails((prev) =>
              prev.filter((item) => normalizeBlockedEmail(item.email) !== norm)
            );
          }
        });
      }
    }
  }, [addModerationLog, adminUser.email, currentUser?.email, users]);

  const toggleUserVip = useCallback((userId: string) => {
    setUsers(prev => prev.map(u => {
      if (u.id === userId) {
        const nextVip = !u.isVip;
        addModerationLog('Statut VIP modifié', 'user', userId, `VIP: ${nextVip ? 'Actif' : 'Inactif'}`);
        return { 
          ...u, 
          isVip: nextVip, 
          vipExpiresAt: nextVip ? new Date(Date.now() + 30 * 86400000).toISOString() : undefined 
        };
      }
      return u;
    }));
  }, [addModerationLog]);

  // Administrators management
  const syncAllowedEmailsFromAccounts = useCallback(
    async (nextAccounts: AdminAccountRecord[]) => {
      const activeEmails = nextAccounts
        .filter((a) => a.status === 'active')
        .map((a) => normalizeAdminEmail(a.email));
      const mergedAllowed = Array.from(
        new Set<string>([
          ...DEFAULT_ADMIN_CREDENTIALS.allowedUsernames,
          ...activeEmails,
        ])
      );
      const updatedCreds: AdminCredentials = {
        ...adminCredentials,
        allowedUsernames: mergedAllowed,
      };
      setAdminCredentials(updatedCreds);
      try {
        localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(updatedCreds));
      } catch {}
      await syncAllowedAdminEmailsToServer(mergedAllowed).catch(() => false);
    },
    [adminCredentials]
  );

  const upsertAdminAccount = useCallback(
    async (input: {
      email: string;
      name: string;
      role: AdminAccountRole;
      permissions: string[];
      status?: 'active' | 'suspended';
      photoURL?: string;
      userId?: string;
    }): Promise<{ success: boolean; syncedToCloud: boolean; error?: string }> => {
      const cleanEmail = normalizeAdminEmail(input.email);
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return {
          success: false,
          syncedToCloud: false,
          error: 'Veuillez saisir une adresse e-mail valide.',
        };
      }

      const isOwner = isWilfriedEmail(cleanEmail);
      const now = new Date().toISOString();
      const existing = adminAccountsRef.current.find(
        (a) => normalizeAdminEmail(a.email) === cleanEmail
      );
      const matchedUser = users.find(
        (u) => u.id === input.userId || normalizeAdminEmail(u.email || '') === cleanEmail
      );

      const finalRole: AdminAccountRole = isOwner ? 'w.s.k' : input.role === 'w.s.k' ? 'super_admin' : input.role;
      const finalStatus: 'active' | 'suspended' = isOwner
        ? 'active'
        : input.status || existing?.status || 'active';

      const record: AdminAccountRecord = {
        id: cleanEmail,
        email: cleanEmail,
        name: input.name.trim() || matchedUser?.name || existing?.name || cleanEmail.split('@')[0],
        role: finalRole,
        permissions: isOwner
          ? DEFAULT_OWNER_ADMIN_ACCOUNT.permissions
          : Array.from(new Set(input.permissions)),
        status: finalStatus,
        photoURL: input.photoURL || matchedUser?.avatarUrl || existing?.photoURL || '',
        userId: input.userId || matchedUser?.id || existing?.userId,
        addedBy: existing?.addedBy || adminUser.email,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      const nextList = existing
        ? adminAccountsRef.current.map((a) =>
            normalizeAdminEmail(a.email) === cleanEmail ? record : a
          )
        : [...adminAccountsRef.current, record];

      nextList.sort((a, b) => {
        if (a.role === 'w.s.k' && b.role !== 'w.s.k') return -1;
        if (b.role === 'w.s.k' && a.role !== 'w.s.k') return 1;
        return a.name.localeCompare(b.name, 'fr');
      });

      adminAccountsRef.current = nextList;
      setAdminAccounts(nextList);

      // Keep local users table synchronized
      const nextUserRole: UserAccount['role'] =
        finalStatus === 'suspended' ? 'reader' : mapAdminRoleToUserRole(finalRole);
      setUsers((prev) =>
        prev.map((u) =>
          (record.userId && u.id === record.userId) ||
          normalizeAdminEmail(u.email || '') === cleanEmail
            ? { ...u, role: isWilfriedEmail(u.email) ? 'w.s.k' : nextUserRole }
            : u
        )
      );

      await syncAllowedEmailsFromAccounts(nextList);
      const cloudRes = await saveAdminAccountToFirestore(record);

      addModerationLog(
        existing ? 'Mise à jour Administrateur' : 'Ajout Administrateur',
        'user',
        cleanEmail,
        `${record.name} (${cleanEmail}) · Rôle: ${record.role} · Statut: ${record.status}`
      );

      return cloudRes;
    },
    [users, adminUser.email, syncAllowedEmailsFromAccounts, addModerationLog]
  );

  const toggleAdminAccountStatus = useCallback(
    async (email: string): Promise<{ success: boolean; error?: string }> => {
      const cleanEmail = normalizeAdminEmail(email);
      if (isWilfriedEmail(cleanEmail)) {
        return {
          success: false,
          error: 'Le compte fondateur w.s.k (wilfriedcrea@gmail.com) est protégé et ne peut pas être suspendu.',
        };
      }
      const existing = adminAccountsRef.current.find(
        (a) => normalizeAdminEmail(a.email) === cleanEmail
      );
      if (!existing) {
        return { success: false, error: 'Administrateur introuvable.' };
      }
      const nextStatus: 'active' | 'suspended' =
        existing.status === 'active' ? 'suspended' : 'active';
      const updated: AdminAccountRecord = {
        ...existing,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      const nextList = adminAccountsRef.current.map((a) =>
        normalizeAdminEmail(a.email) === cleanEmail ? updated : a
      );
      adminAccountsRef.current = nextList;
      setAdminAccounts(nextList);

      const nextUserRole: UserAccount['role'] =
        nextStatus === 'suspended' ? 'reader' : mapAdminRoleToUserRole(updated.role);
      setUsers((prev) =>
        prev.map((u) =>
          (updated.userId && u.id === updated.userId) ||
          normalizeAdminEmail(u.email || '') === cleanEmail
            ? { ...u, role: nextUserRole }
            : u
        )
      );

      await syncAllowedEmailsFromAccounts(nextList);
      await saveAdminAccountToFirestore(updated);
      addModerationLog(
        nextStatus === 'active' ? 'Réactivation Administrateur' : 'Suspension Administrateur',
        'user',
        cleanEmail,
        `Accès administrateur ${nextStatus === 'active' ? 'réactivé' : 'suspendu'} pour ${updated.name} (${cleanEmail})`
      );
      return { success: true };
    },
    [syncAllowedEmailsFromAccounts, addModerationLog]
  );

  const removeAdminAccount = useCallback(
    async (email: string): Promise<{ success: boolean; error?: string }> => {
      const cleanEmail = normalizeAdminEmail(email);
      if (isWilfriedEmail(cleanEmail)) {
        return {
          success: false,
          error: 'Le compte fondateur w.s.k (wilfriedcrea@gmail.com) ne peut pas être supprimé.',
        };
      }
      const existing = adminAccountsRef.current.find(
        (a) => normalizeAdminEmail(a.email) === cleanEmail
      );
      if (!existing) {
        return { success: false, error: 'Administrateur introuvable.' };
      }

      const nextList = adminAccountsRef.current.filter(
        (a) => normalizeAdminEmail(a.email) !== cleanEmail
      );
      adminAccountsRef.current = nextList;
      setAdminAccounts(nextList);

      setUsers((prev) =>
        prev.map((u) =>
          (existing.userId && u.id === existing.userId) ||
          normalizeAdminEmail(u.email || '') === cleanEmail
            ? { ...u, role: 'reader' }
            : u
        )
      );

      await syncAllowedEmailsFromAccounts(nextList);
      await deleteAdminAccountFromFirestore(cleanEmail, existing.userId);
      addModerationLog(
        'Révocation Administrateur',
        'user',
        cleanEmail,
        `Droits administrateur retirés pour ${existing.name} (${cleanEmail})`
      );
      return { success: true };
    },
    [syncAllowedEmailsFromAccounts, addModerationLog]
  );

  const activeLookupEmail = normalizeAdminEmail(currentUser?.email || adminUser.email || '');
  const currentAdminRecord =
    adminAccounts.find((a) => normalizeAdminEmail(a.email) === activeLookupEmail) || null;

  // Ads & Banners
  const addAdBanner = useCallback((adData: Omit<AdBanner, 'id' | 'impressions' | 'clicks'>) => {
    const newAd: AdBanner = {
      ...adData,
      id: `ad-${Date.now()}`,
      impressions: 0,
      clicks: 0
    };
    setAds(prev => [newAd, ...prev]);
    addModerationLog('Création Bannière Publicitaire', 'ad', newAd.id, `Campagne: ${newAd.title} (${newAd.placement})`);
  }, [addModerationLog]);

  const updateAdBanner = useCallback((id: string, updates: Partial<AdBanner>) => {
    setAds(prev => prev.map(a => a.id === id ? { ...a, ...updates } : a));
    addModerationLog('Mise à jour Publicité', 'ad', id, 'Modification des paramètres de campagne');
  }, [addModerationLog]);

  const deleteAdBanner = useCallback((id: string) => {
    setAds(prev => prev.filter(a => a.id !== id));
    addModerationLog('Suppression Campagne Publicitaire', 'ad', id, 'Campagne supprimée');
  }, [addModerationLog]);

  const toggleAdStatus = useCallback((id: string) => {
    setAds(prev => prev.map(a => a.id === id ? { ...a, isActive: !a.isActive } : a));
  }, []);

  const recordAdClick = useCallback((id: string) => {
    setAds(prev => prev.map(a => a.id === id ? { ...a, clicks: a.clicks + 1 } : a));
  }, []);

  // LWS Media Storage
  const addLwsFile = useCallback((file: LwsStorageFile) => {
    setLwsFiles(prev => [file, ...prev.filter(f => f.path !== file.path)]);
  }, []);

  const deleteLwsFile = useCallback((path: string) => {
    setLwsFiles(prev => prev.filter(f => f.path !== path));
    addModerationLog('Suppression Média LWS', 'storage' as any, path, `Fichier supprimé: ${path}`);
  }, [addModerationLog]);

  // Firebase Config & Sync
  const updateFirebaseConfig = useCallback((updates: Partial<FirebaseSyncConfig>) => {
    setFirebaseConfig(prev => ({ ...prev, ...updates }));
  }, []);

  const testFirebaseConnection = useCallback(async () => {
    setFirebaseConfig(prev => ({ ...prev, syncState: 'syncing' }));
    const fb = initializeFirebaseCustom();

    if (!fb.success || !fb.db) {
      setFirebaseConfig(prev => ({
        ...prev,
        isConnected: false,
        syncState: 'error',
        errorMessage: 'Impossible d\'initialiser le client Firestore'
      }));
      return { success: false, message: 'Impossible d\'initialiser le client Firestore' };
    }

    const testRes = await testFirestoreConnection(fb.db);
    setFirebaseConfig(prev => ({
      ...prev,
      isConnected: testRes.connected,
      syncState: testRes.connected ? 'synced' : 'error',
      lastSyncedAt: testRes.connected ? new Date().toISOString() : prev.lastSyncedAt,
      errorMessage: testRes.connected ? undefined : testRes.message
    }));

    return { success: testRes.connected, message: testRes.message };
  }, []);

  const updateSiteBannerUrl = useCallback(async (newUrl: string): Promise<boolean> => {
    const trimmed = normalizeImageUrl(newUrl.trim());
    if (!trimmed) return false;
    setSiteBannerUrl(trimmed);
    try {
      localStorage.setItem(STORAGE_KEYS.SITE_BANNER, trimmed);
    } catch {}

    const srvRes = await pushStudioDataPatch({ siteBannerUrl: trimmed });
    if (srvRes.unauthorized) {
      setLastCloudError({
        message: srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.',
        needsGoogleAuth: false
      });
      return false;
    }

    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          await syncSiteSettingsToFirestore(fb.db, { headerBannerUrl: trimmed }).catch(() => {});
        }
      } catch {}
    }

    setLastCloudError(null);
    return true;
  }, []);

  const triggerManualSync = useCallback(async () => {
    setFirebaseConfig(prev => ({ ...prev, syncState: 'syncing' }));
    try {
      const { deduplicated: cleanSeriesList, duplicateIds } = deduplicateSeries(seriesRef.current);
      if (duplicateIds.length > 0) {
        seriesRef.current = cleanSeriesList;
        setSeries(cleanSeriesList);
      }

      const deletedSeriesArr = Array.from(deletedSeriesIdsRef.current);
      const deletedArtistArr = Array.from(deletedArtistIdsRef.current);
      const deletedArtbookArr = Array.from(deletedArtbookIdsRef.current);

      const srvRes = await pushStudioDataPatch({
        artists: artistsRef.current,
        deletedArtistIds: deletedArtistArr,
        artbooks: artbooksRef.current,
        deletedArtbookIds: deletedArtbookArr,
        series: cleanSeriesList,
        deletedSeriesIds: deletedSeriesArr,
        heroSlides: heroSlidesRef.current,
        articles: articlesRef.current,
        teasers: teasersRef.current,
        pressReleases: pressReleasesRef.current,
        siteBannerUrl,
        appVersion: appVersionRef.current
      });

      if (isFirebaseAdminConnectedRef.current) {
        const fb = initializeFirebaseCustom({
          projectId: firebaseConfig.projectId,
          databaseId: firebaseConfig.databaseId
        });
        if (fb.success && fb.db) {
          if (duplicateIds.length > 0) {
            for (const dId of duplicateIds) {
              try { await deleteSeriesFromFirestore(fb.db, dId); } catch {}
            }
          }
          await Promise.allSettled(cleanSeriesList.map(s => syncSeriesToFirestore(fb.db!, s)));
          await syncSiteSettingsToFirestore(fb.db, {
            headerBannerUrl: siteBannerUrl,
            deletedSeriesIds: deletedSeriesArr
          }).catch(() => {});
          await syncAllArticlesToFirestore(fb.db, articlesRef.current).catch(() => {});
          await syncAppVersionToFirestore(fb.db, appVersionRef.current).catch(() => {});
          await Promise.allSettled(pressReleasesRef.current.map(p => syncPressToFirestore(fb.db!, p)));
          await Promise.allSettled(teasersRef.current.map(t => syncTeaserToFirestore(fb.db!, t)));
          await syncAllArtistsToFirestore(fb.db, artistsRef.current).catch(() => {});
          await syncAllArtbooksToFirestore(fb.db, artbooksRef.current).catch(() => {});
        }
      }

      setFirebaseConfig(prev => ({
        ...prev,
        syncState: srvRes.unauthorized ? 'error' : 'synced',
        isConnected: !srvRes.unauthorized,
        lastSyncedAt: new Date().toISOString()
      }));
    } catch {
      setFirebaseConfig(prev => ({ ...prev, syncState: 'error', errorMessage: 'Échec de synchronisation globale' }));
    }
  }, [firebaseConfig, siteBannerUrl]);

  const [isSyncingArtists, setIsSyncingArtists] = useState(false);
  const [isSyncingArtbooks, setIsSyncingArtbooks] = useState(false);

  const syncAllArtistsToFirestoreNow = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    setIsSyncingArtists(true);
    try {
      const normalized = artistsRef.current.map(a => ({
        ...a,
        photoUrl: normalizeImageUrl(a.photoUrl),
        bannerAvatarUrl: a.bannerAvatarUrl ? normalizeImageUrl(a.bannerAvatarUrl) : '',
        bannerUrl: a.bannerUrl ? normalizeImageUrl(a.bannerUrl) : '',
        updatedAt: a.updatedAt || new Date().toISOString()
      }));
      persistArtistsLocally(normalized);

      const srvRes = await pushStudioDataPatch({
        artists: normalized,
        deletedArtistIds: Array.from(deletedArtistIdsRef.current)
      });
      if (!srvRes.success) {
        const errMsg = srvRes.error || 'Session Studio expirée ou serveur indisponible. Veuillez vous reconnecter.';
        setLastCloudError({ message: errMsg, needsGoogleAuth: false });
        return { success: false, message: errMsg };
      }

      if (isFirebaseAdminConnectedRef.current) {
        try {
          const fb = initializeFirebaseCustom();
          if (fb.db) {
            await syncAllArtistsToFirestore(fb.db, normalized).catch(() => {});
          }
        } catch {}
      }

      setLastCloudError(null);
      return {
        success: true,
        message: `Mise à jour réussie ! Les ${normalized.length} artiste(s) sont enregistrés et visibles sur le site.`
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur lors de la synchronisation des artistes.' };
    } finally {
      setIsSyncingArtists(false);
    }
  }, [persistArtistsLocally]);

  const syncAllArtbooksToFirestoreNow = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    setIsSyncingArtbooks(true);
    try {
      const normalized = artbooksRef.current.map(ab => ({
        ...ab,
        coverUrl: normalizeImageUrl(ab.coverUrl),
        alternateCoverUrl: ab.alternateCoverUrl ? normalizeImageUrl(ab.alternateCoverUrl) : '',
        updatedAt: ab.updatedAt || new Date().toISOString()
      }));
      persistArtbooksLocally(normalized);

      const srvRes = await pushStudioDataPatch({
        artbooks: normalized,
        deletedArtbookIds: Array.from(deletedArtbookIdsRef.current)
      });
      if (srvRes.unauthorized) {
        const errMsg = srvRes.error || 'Session Studio expirée. Veuillez vous reconnecter.';
        setLastCloudError({ message: errMsg, needsGoogleAuth: false });
        return { success: false, message: errMsg };
      }

      if (isFirebaseAdminConnectedRef.current) {
        try {
          const fb = initializeFirebaseCustom();
          if (fb.db) {
            await syncAllArtbooksToFirestore(fb.db, normalized).catch(() => {});
          }
        } catch {}
      }

      setLastCloudError(null);
      return {
        success: true,
        message: `Mise à jour réussie ! Les ${normalized.length} artbook(s) sont enregistrés et visibles sur le site.`
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur lors de la synchronisation des artbooks.' };
    } finally {
      setIsSyncingArtbooks(false);
    }
  }, [persistArtbooksLocally]);

  const [isSyncingArticlesCloud, setIsSyncingArticlesCloud] = useState(false);

  const syncAllArticlesToFirestoreNow = useCallback(async (): Promise<{ success: boolean; message: string; count?: number }> => {
    setIsSyncingArticlesCloud(true);
    try {
      const currentArticles = articlesRef.current;
      const srvRes = await pushStudioDataPatch({ articles: currentArticles });
      if (srvRes.unauthorized) {
        return { success: false, message: srvRes.error || 'Session Studio expirée.' };
      }

      if (isFirebaseAdminConnectedRef.current) {
        try {
          const fb = initializeFirebaseCustom();
          if (fb.db) {
            await syncAllArticlesToFirestore(fb.db, currentArticles).catch(() => {});
          }
        } catch {}
      }

      return {
        success: true,
        count: currentArticles.length,
        message: `Synchronisation réussie ! Les ${currentArticles.length} articles sont enregistrés.`
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur lors de la synchronisation des articles.' };
    } finally {
      setIsSyncingArticlesCloud(false);
    }
  }, []);

  const cleanupDuplicates = useCallback(async (): Promise<{ cleaned: number; message: string }> => {
    let cleanedCount = 0;
    try {
      const { deduplicated: cleanLocal, duplicateIds: localDupIds } = deduplicateSeries(seriesRef.current);
      seriesRef.current = cleanLocal;
      setSeries(cleanLocal);
      try {
        localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(cleanLocal));
      } catch {}

      cleanedCount = localDupIds.length;
      await pushStudioDataPatch({ series: cleanLocal });

      if (isFirebaseAdminConnectedRef.current) {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          for (const dId of localDupIds) {
            try { await deleteSeriesFromFirestore(fb.db, dId); } catch {}
          }
        }
      }

      return {
        cleaned: cleanedCount,
        message: cleanedCount > 0
          ? `${cleanedCount} doublon(s) d'œuvres nettoyé(s) avec succès !`
          : 'Aucun doublon détecté, le catalogue est parfaitement propre.'
      };
    } catch (err: any) {
      return { cleaned: 0, message: err?.message || 'Erreur lors du nettoyage des doublons.' };
    }
  }, []);

  const refreshCatalogueFromFirestore = useCallback(async () => {
    setIsRefreshingCatalogue(true);
    try {
      const [serverData, fbSeries] = await Promise.all([
        fetchStudioDataFromServer(),
        (async () => {
          const fb = initializeFirebaseCustom();
          return fb.db ? fetchFirestoreSeriesNow(fb.db) : [];
        })()
      ]);

      if (serverData && Array.isArray(serverData.deletedSeriesIds)) {
        deletedSeriesIdsRef.current = mergeIdSets(deletedSeriesIdsRef.current, serverData.deletedSeriesIds);
        try {
          localStorage.setItem(STORAGE_KEYS.DELETED_SERIES, JSON.stringify(Array.from(deletedSeriesIdsRef.current)));
        } catch {}
      }

      let nextList = seriesRef.current;
      if (serverData && Array.isArray(serverData.series) && serverData.series.length > 0) {
        nextList = mergeEntitiesByRecency(nextList, serverData.series.map(s => cleanSeries(s)), deletedSeriesIdsRef.current);
      }
      if (fbSeries && fbSeries.length > 0) {
        nextList = mergeEntitiesByRecency(nextList, fbSeries.map(s => cleanSeries(s)), deletedSeriesIdsRef.current);
      }

      const { deduplicated } = deduplicateSeries(nextList);
      seriesRef.current = deduplicated;
      setSeries(deduplicated);
      try {
        localStorage.setItem(STORAGE_KEYS.SERIES, JSON.stringify(deduplicated));
      } catch {}
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => setIsRefreshingCatalogue(false), 500);
    }
  }, []);

  const [isSyncingHeroSlides, setIsSyncingHeroSlides] = useState(false);

  const saveHeroSlides = useCallback((slides: HomeHeroSlide[]) => {
    const normalized = slides.map((s, idx) => ({
      ...s,
      imageUrl: normalizeImageUrl(s.imageUrl),
      logoUrl: s.logoUrl ? normalizeImageUrl(s.logoUrl) : '',
      order: s.order ?? (idx + 1)
    }));
    heroSlidesRef.current = normalized;
    setHeroSlides(normalized);
    try {
      localStorage.setItem(STORAGE_KEYS.HERO_SLIDES, JSON.stringify(normalized));
    } catch (e) {
      console.warn('Erreur sauvegarde hero slides:', e);
    }
    pushStudioDataPatch({ heroSlides: normalized }).catch(() => {});
    if (isFirebaseAdminConnectedRef.current) {
      try {
        const fb = initializeFirebaseCustom();
        if (fb.db) {
          syncHeroSlidesToFirestore(fb.db, normalized).catch(() => {});
        }
      } catch {}
    }
  }, []);

  const syncHeroSlidesToFirestoreNow = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    setIsSyncingHeroSlides(true);
    try {
      const normalized = heroSlidesRef.current.map((s, idx) => ({
        ...s,
        imageUrl: normalizeImageUrl(s.imageUrl),
        logoUrl: s.logoUrl ? normalizeImageUrl(s.logoUrl) : '',
        order: s.order ?? (idx + 1)
      }));
      heroSlidesRef.current = normalized;
      setHeroSlides(normalized);
      try {
        localStorage.setItem(STORAGE_KEYS.HERO_SLIDES, JSON.stringify(normalized));
      } catch {}

      const srvRes = await pushStudioDataPatch({ heroSlides: normalized });
      if (srvRes.unauthorized) {
        return { success: false, message: srvRes.error || 'Session Studio expirée.' };
      }

      if (isFirebaseAdminConnectedRef.current) {
        try {
          const fb = initializeFirebaseCustom();
          if (fb.db) {
            await syncHeroSlidesToFirestore(fb.db, normalized).catch(() => {});
          }
        } catch {}
      }

      return { 
        success: true, 
        message: `Synchronisation réussie ! Les ${normalized.length} bannières sont maintenant actives et visibles sur tous les appareils.` 
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erreur lors de la synchronisation.' };
    } finally {
      setIsSyncingHeroSlides(false);
    }
  }, []);

  const addHeroSlide = useCallback((slideData: Omit<HomeHeroSlide, 'id' | 'createdAt'>) => {
    const newSlide: HomeHeroSlide = {
      ...slideData,
      id: `slide-${Date.now()}`,
      order: slideData.order ?? (heroSlidesRef.current.length + 1),
      createdAt: new Date().toISOString()
    };
    const updated = [newSlide, ...heroSlidesRef.current];
    saveHeroSlides(updated);
  }, [saveHeroSlides]);

  const updateHeroSlide = useCallback((id: string, updates: Partial<HomeHeroSlide>) => {
    const nowIso = new Date().toISOString();
    const updated = heroSlidesRef.current.map(s => s.id === id ? { ...s, ...updates, updatedAt: nowIso } : s);
    saveHeroSlides(updated);
  }, [saveHeroSlides]);

  const deleteHeroSlide = useCallback((id: string) => {
    const updated = heroSlidesRef.current.filter(s => s.id !== id);
    saveHeroSlides(updated);
  }, [saveHeroSlides]);

  const reorderHeroSlides = useCallback((newOrder: HomeHeroSlide[]) => {
    const reordered = newOrder.map((s, idx) => ({ ...s, order: idx + 1 }));
    saveHeroSlides(reordered);
  }, [saveHeroSlides]);

  return (
    <DataContext.Provider value={{
      series,
      teasers,
      pressReleases,
      articles,
      artists,
      artbooks,
      artbookDownloads,
      artbookPurchases,
      heroSlides,
      addHeroSlide,
      updateHeroSlide,
      deleteHeroSlide,
      reorderHeroSlides,
      syncHeroSlidesToFirestoreNow,
      isSyncingHeroSlides,
      syncAllArtistsToFirestoreNow,
      syncAllArtbooksToFirestoreNow,
      isSyncingArtists,
      isSyncingArtbooks,
      syncAllArticlesToFirestoreNow,
      isSyncingArticlesCloud,
      mediaKit,
      appVersion,
      analytics,
      submissions,
      firebaseConfig,
      adminUser,
      adminAuth,
      adminCredentials,
      monetization,
      creatorPayouts,
      reportedComments,
      moderationLogs,
      users,
      adminAccounts,
      currentAdminRecord,
      coinTransactions,
      ads,
      lwsFiles,
      loginWithCredentials,
      claimInitialAdminSetup: claimInitialAdminSetupAction,
      loginWithGoogle,
      logoutAdmin,
      setAdminUser,
      changeAdminPassword,
      isPasswordModalOpen,
      setIsPasswordModalOpen,
      openPasswordModal,
      isFirebaseAdminConnected,
      firebaseAuthEmail,
      lastCloudError,
      clearLastCloudError,
      viewMode,
      setViewMode,
      selectedArticleId,
      selectedOeuvreId,
      selectedArtistId,
      selectedArtbookId,
      openArticlePage,
      openOeuvrePage,
      openArtistPage,
      openArtistVipPage,
      openArtbookPage,
      recordArtbookDownload,
      recordArtbookPurchase,
      confirmArtbookPurchaseLocal: upsertVerifiedArtbookPurchaseLocal,
      recoverArtbookPurchasesByEmail,
      validatedArtbookNotification,
      clearValidatedArtbookNotification,
      verifyArtbookPurchase: verifyArtbookPurchaseAction,
      addArtist,
      updateArtist,
      deleteArtist,
      addArtbook,
      updateArtbook,
      deleteArtbook,
      activeReaderSeries,
      activeReaderChapter,
      openReader,
      closeReader,
      activeVideoTeaser,
      openTeaserModal,
      closeTeaserModal,
      addSeries,
      updateSeries,
      deleteSeries,
      addChapter,
      updateChapter,
      deleteChapter,
      addTeaser,
      updateTeaser,
      deleteTeaser,
      addArticle,
      updateArticle,
      deleteArticle,
      addPressRelease,
      updatePressRelease,
      deletePressRelease,
      updateAppVersion,
      recordApkDownload,
      submitCreatorProject,
      updateSubmissionStatus,
      blockedEmails,
      isCurrentUserBlocked,
      isEmailBlockedFn,
      blockUserEmail,
      unblockUserEmail,
      moderateComment,
      deleteReportedComment,
      addModerationLog,
      updateMonetizationSettings,
      updateCoinPack,
      addCoinPack,
      deleteCoinPack,
      togglePaymentGateway,
      approvePayout,
      rejectPayout,
      createPayoutRequest,
      updateUserRole,
      adjustUserCoins,
      toggleUserBan,
      toggleUserVip,
      upsertAdminAccount,
      toggleAdminAccountStatus,
      removeAdminAccount,
      addAdBanner,
      updateAdBanner,
      deleteAdBanner,
      toggleAdStatus,
      recordAdClick,
      addLwsFile,
      deleteLwsFile,
      updateFirebaseConfig,
      testFirebaseConnection,
      triggerManualSync,
      cleanupDuplicates,
      refreshCatalogueFromFirestore,
      isRefreshingCatalogue,
      isCatalogHydrated,
      siteBannerUrl,
      updateSiteBannerUrl,
      likeSeries,
      likeChapter,
      currentUser,
      readerProfile,
      isReaderAuthLoading,
      isAuthModalOpen,
      setIsAuthModalOpen,
      authModalInitialTab,
      openAuthModal,
      closeAuthModal,
      isProfileModalOpen,
      setIsProfileModalOpen,
      profileModalInitialTab,
      openProfileModal,
      closeProfileModal,
      discussionChannel,
      setDiscussionChannel,
      isCartModalOpen,
      openCartModal,
      closeCartModal,
      signInReaderWithGoogle: signInReaderWithGoogleAction,
      signInReaderWithEmail: signInReaderWithEmailAction,
      signUpReaderWithEmail: signUpReaderWithEmailAction,
      sendReaderPasswordReset: sendReaderPasswordResetAction,
      logoutReader: logoutReaderAction,
      updateReaderProfileData: updateReaderProfileDataAction,
      userSubscriptions,
      hasWorkAccess,
      refreshUserSubscriptions,
      isVerifyingPaystackCallback,
      vipAccessRefreshKey,
      paystackToast,
      setPaystackToast
    }}>
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};

