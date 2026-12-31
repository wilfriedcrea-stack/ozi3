import React, { Suspense, lazy, useEffect } from 'react';
import { DataProvider, useData } from './context/DataContext';
import { TopBanner } from './components/landing/TopBanner';
import { Navbar } from './components/landing/Navbar';
import { AccueilPage } from './components/landing/AccueilPage';
import { Footer } from './components/landing/Footer';
import { PullToRefresh } from './components/landing/PullToRefresh';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PaystackToast } from './components/premium/PaystackToast';
import { AppToastContainer } from './components/common/AppToast';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import {
  flushReadingProgressToCloud,
  resetReadingProgressSyncFlag,
  syncReadingProgressFromCloud
} from './services/readingProgressService';

const OeuvresPage = lazy(() =>
  import('./components/landing/OeuvresPage').then((m) => ({ default: m.OeuvresPage }))
);
const ArticlesPage = lazy(() =>
  import('./components/landing/ArticlesPage').then((m) => ({ default: m.ArticlesPage }))
);
const SearchPage = lazy(() =>
  import('./components/landing/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const ArticleDetailPage = lazy(() =>
  import('./components/landing/ArticleDetailPage').then((m) => ({ default: m.ArticleDetailPage }))
);
const OeuvreDetailPage = lazy(() =>
  import('./components/landing/OeuvreDetailPage').then((m) => ({ default: m.OeuvreDetailPage }))
);
const ArtistsPage = lazy(() =>
  import('./components/artists/ArtistsPage').then((m) => ({ default: m.ArtistsPage }))
);
const ArtistDetailPage = lazy(() =>
  import('./components/artists/ArtistDetailPage').then((m) => ({ default: m.ArtistDetailPage }))
);
const ArtistVipSpacePage = lazy(() =>
  import('./components/artists/ArtistVipSpacePage').then((m) => ({ default: m.ArtistVipSpacePage }))
);
const ArtbookDetailPage = lazy(() =>
  import('./components/artists/ArtbookDetailPage').then((m) => ({ default: m.ArtbookDetailPage }))
);
const DiscussionPage = lazy(() =>
  import('./components/discussion/DiscussionPage').then((m) => ({ default: m.DiscussionPage }))
);
const TachePage = lazy(() =>
  import('./components/tache/TachePage').then((m) => ({ default: m.TachePage }))
);
const AdminStudio = lazy(() =>
  import('./components/admin/AdminStudio').then((m) => ({ default: m.AdminStudio }))
);
const AdminLoginPage = lazy(() =>
  import('./components/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const WebtoonReaderModal = lazy(() =>
  import('./components/landing/WebtoonReaderModal').then((m) => ({ default: m.WebtoonReaderModal }))
);
const TeaserVideoModal = lazy(() =>
  import('./components/landing/TeaserVideoModal').then((m) => ({ default: m.TeaserVideoModal }))
);
const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/auth/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const PurchasedCartModal = lazy(() =>
  import('./components/artists/PurchasedCartModal').then((m) => ({ default: m.PurchasedCartModal }))
);

const PageLoader: React.FC = () => (
  <div className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-5 bg-zinc-950 px-6">
    <img
      src="/assets/aistudio/logoweb_9e6ce0b4.png"
      alt="OZI"
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = '/images/ozi-logo.png';
        }
      }}
      className="w-32 sm:w-36 h-auto object-contain animate-pulse"
    />
    <div
      aria-label="Chargement"
      className="w-8 h-8 rounded-full border-2 border-zinc-800 border-t-[#ff8679] animate-spin"
    />
  </div>
);

const MainLayout: React.FC = () => {
  const {
    viewMode,
    adminAuth,
    activeReaderSeries,
    activeReaderChapter,
    activeVideoTeaser,
    isAuthModalOpen,
    isProfileModalOpen,
    isCartModalOpen,
  } = useData();

  if (viewMode === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen w-full flex flex-col items-center justify-center gap-5 bg-slate-950 px-6">
            <img
              src="/assets/aistudio/logoweb_9e6ce0b4.png"
              alt="OZI"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallback) {
                  img.dataset.fallback = '1';
                  img.src = '/images/ozi-logo.png';
                }
              }}
              className="w-32 sm:w-36 h-auto object-contain animate-pulse"
            />
            <div className="w-9 h-9 rounded-full border-2 border-slate-800 border-t-[#ff8679] animate-spin" />
          </div>
        }
      >
        {adminAuth.isAuthenticated ? <AdminStudio /> : <AdminLoginPage />}
      </Suspense>
    );
  }

  const isDiscussionView = viewMode === 'discussion';
  const isKnownView = [
    'accueil',
    'oeuvres',
    'artistes',
    'articles',
    'discussion',
    'recherche',
    'article-detail',
    'oeuvre-detail',
    'artiste-detail',
    'artiste-vip',
    'artbook-detail',
    'tache',
  ].includes(viewMode);

  return (
    <PullToRefresh>
      <div
        className={
          isDiscussionView
            ? 'h-[100dvh] overflow-hidden bg-[#0b0c12] text-zinc-100 selection:bg-[#ff8679] selection:text-white font-sans flex flex-col'
            : 'min-h-screen bg-zinc-950 text-zinc-100 selection:bg-[#ff8679] selection:text-white font-sans flex flex-col justify-between'
        }
      >
        <div className={isDiscussionView ? 'flex-1 min-h-0 flex flex-col' : undefined}>
          {/* Top Image Banner before Header (hidden in full-page Discussion and Tache modes) */}
          {!isDiscussionView && viewMode !== 'tache' && <TopBanner />}

          {/* Sticky Header Navbar */}
          <Navbar />

          {/* Dynamic Page Views */}
          <main className={isDiscussionView ? 'flex-1 min-h-0 flex flex-col' : undefined}>
            <Suspense fallback={<PageLoader />}>
              {viewMode === 'accueil' && <AccueilPage />}
              {viewMode === 'oeuvres' && <OeuvresPage />}
              {viewMode === 'artistes' && <ArtistsPage />}
              {viewMode === 'articles' && <ArticlesPage />}
              {viewMode === 'discussion' && <DiscussionPage />}
              {viewMode === 'recherche' && <SearchPage />}
              {viewMode === 'article-detail' && <ArticleDetailPage />}
              {viewMode === 'oeuvre-detail' && <OeuvreDetailPage />}
              {viewMode === 'artiste-detail' && <ArtistDetailPage />}
              {viewMode === 'artiste-vip' && <ArtistVipSpacePage />}
              {viewMode === 'artbook-detail' && <ArtbookDetailPage />}
              {viewMode === 'tache' && <TachePage />}
              {/* Fallback to Accueil if viewMode is unrecognized */}
              {!isKnownView && <AccueilPage />}
            </Suspense>
          </main>
        </div>

        {/* Footer (hidden in full-page Discussion mode) */}
        {!isDiscussionView && <Footer />}

        {/* Global Modals & Notifications */}
        <OfflineIndicator />
        <PaystackToast />
        <Suspense fallback={null}>
          {activeReaderSeries && activeReaderChapter && <WebtoonReaderModal />}
          {activeVideoTeaser && <TeaserVideoModal />}
          {isAuthModalOpen && <AuthModal />}
          {isProfileModalOpen && <UserProfileModal />}
          {isCartModalOpen && <PurchasedCartModal />}
        </Suspense>
      </div>
    </PullToRefresh>
  );
};

const ReadingProgressSyncBridge: React.FC = () => {
  const { currentUser } = useData();
  const uid = currentUser?.uid || null;

  useEffect(() => {
    if (uid) {
      void syncReadingProgressFromCloud(uid);
    } else {
      resetReadingProgressSyncFlag();
    }
  }, [uid]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushReadingProgressToCloud();
      }
    };
    window.addEventListener('pagehide', flushReadingProgressToCloud);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushReadingProgressToCloud);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
};

export default function App() {
  return (
    <ErrorBoundary>
      <DataProvider>
        <ReadingProgressSyncBridge />
        <MainLayout />
        <AppToastContainer />
      </DataProvider>
    </ErrorBoundary>
  );
}
