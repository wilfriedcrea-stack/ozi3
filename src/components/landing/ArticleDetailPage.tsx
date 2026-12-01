import React, { useEffect, useState, useMemo } from 'react';
import { 
  ArrowLeft, 
  Calendar, 
  Clock, 
  Share2, 
  Check, 
  Heart, 
  Download,
  Smartphone,
  ChevronRight
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { ArticleDate } from '../articles/ArticleDate';
import { ArticleCard } from '../articles/ArticleCard';
import { ArticleContentRenderer } from '../articles/ArticleContentRenderer';

export const ArticleDetailPage: React.FC = () => {
  const { 
    articles, 
    selectedArticleId, 
    openArticlePage, 
    setViewMode,
    appVersion
  } = useData();

  const [copiedLink, setCopiedLink] = useState(false);
  const [likesCount, setLikesCount] = useState<number>(0);
  const [hasLiked, setHasLiked] = useState<boolean>(false);

  // Find the target article by id or slug
  const currentArticle = useMemo(() => {
    if (!articles || articles.length === 0) return null;
    if (!selectedArticleId) return articles[0];
    
    return articles.find(
      a => a.id === selectedArticleId || a.slug === selectedArticleId
    ) || articles[0];
  }, [articles, selectedArticleId]);

  // Related articles (excluding the current one)
  const relatedArticles = useMemo(() => {
    if (!currentArticle || !articles) return [];
    return articles
      .filter(a => a.id !== currentArticle.id && a.published !== false)
      .slice(0, 3);
  }, [articles, currentArticle]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!currentArticle?.id) {
      setLikesCount(0);
      setHasLiked(false);
      return;
    }
    try {
      const liked = localStorage.getItem(`ozi_article_liked_${currentArticle.id}`) === '1';
      setHasLiked(liked);
      setLikesCount(liked ? 1 : 0);
    } catch {
      setHasLiked(false);
      setLikesCount(0);
    }
  }, [currentArticle?.id]);

  if (!currentArticle) {
    return (
      <div className="min-h-[70vh] bg-white text-zinc-900 flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-bold mb-4">Article introuvable</h2>
        <p className="text-zinc-600 mb-6 max-w-md">L'article demandé n'existe pas ou a été déplacé.</p>
        <button
          onClick={() => setViewMode('articles')}
          className="px-6 py-2.5 rounded-full bg-[#c84b3c] text-white font-semibold hover:bg-[#b23f31] transition-colors cursor-pointer"
        >
          Retour au magazine
        </button>
      </div>
    );
  }

  const handleShare = async (platform?: 'whatsapp' | 'facebook' | 'twitter') => {
    const url = window.location.href;
    const title = `${currentArticle.title} — OZI Magazine`;

    if (platform === 'whatsapp') {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(title + ' : ' + url)}`, '_blank');
      return;
    }
    if (platform === 'facebook') {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank');
      return;
    }
    if (platform === 'twitter') {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`, '_blank');
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: currentArticle.title,
          text: currentArticle.excerpt || currentArticle.title,
          url: url,
        });
        return;
      } catch {
        // User cancelled or failed fallback
      }
    }

    // Clipboard fallback
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      // Ignore
    }
  };

  const handleLike = () => {
    const nextLiked = !hasLiked;
    setHasLiked(nextLiked);
    setLikesCount(prev => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));
    if (currentArticle?.id) {
      try {
        localStorage.setItem(`ozi_article_liked_${currentArticle.id}`, nextLiked ? '1' : '0');
      } catch {}
    }
  };

  const apkUrl = appVersion?.downloadUrl || appVersion?.apkDownloadUrl || 'https://ozibd.net/ozi-reader.apk';

  return (
    <article id="article-standalone-page" className="min-h-screen bg-white text-zinc-900 pt-4 pb-24 font-sans">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Navigation & Breadcrumbs Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 mb-4 border-b border-zinc-200">
          <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-xs text-zinc-500 flex-wrap">
            <button 
              onClick={() => setViewMode('accueil')}
              className="hover:text-zinc-900 transition-colors cursor-pointer"
            >
              Accueil
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
            <button 
              onClick={() => setViewMode('articles')}
              className="hover:text-zinc-900 transition-colors cursor-pointer"
            >
              Magazine & Articles
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-[#c84b3c] font-semibold truncate max-w-[200px] sm:max-w-xs">
              {currentArticle.category || 'Article'}
            </span>
          </nav>

          <button
            id="back-to-articles-top-btn"
            onClick={() => setViewMode('articles')}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-zinc-100 border border-zinc-200 text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Tous les articles</span>
          </button>
        </div>

        {/* Article Header & Clean Typographic Metadata */}
        <header className="mb-6 sm:mb-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mb-3">
            {currentArticle.category && (
              <>
                <span className="font-bold uppercase tracking-wider text-[#c84b3c]">
                  {currentArticle.category}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              <ArticleDate date={currentArticle.publishedAt} className="text-zinc-600" />
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-zinc-700">
              {currentArticle.author?.trim() || 'Rédaction OZI'}
            </span>
            {currentArticle.readTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-600">
                  <Clock className="w-3.5 h-3.5 text-zinc-400" />
                  <span>{currentArticle.readTime}</span>
                </span>
              </>
            )}
          </div>

          {/* Main Title */}
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-zinc-900 tracking-tight leading-tight mb-4 font-almodobar text-balance">
            {currentArticle.title}
          </h1>

          {/* Author info & Quick Share */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 pb-2 border-t border-zinc-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ff8679] to-orange-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                {currentArticle.author ? currentArticle.author.charAt(0).toUpperCase() : 'O'}
              </div>
              <div>
                <p className="text-xs text-zinc-500">Rédigé par</p>
                <p className="text-sm font-bold text-zinc-900">{currentArticle.author || 'La Rédaction OZI'}</p>
              </div>
            </div>

            {/* Quick Share Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleShare('whatsapp')}
                aria-label="Partager sur WhatsApp"
                title="Partager sur WhatsApp"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                WhatsApp
              </button>
              <button
                onClick={() => handleShare('facebook')}
                aria-label="Partager sur Facebook"
                title="Partager sur Facebook"
                className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Facebook
              </button>
              <button
                onClick={() => handleShare()}
                aria-label="Copier le lien de l'article"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  copiedLink 
                    ? 'bg-emerald-600 text-white shadow-sm' 
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200'
                }`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Lien copié !' : 'Partager'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Big Hero Image */}
        <div className="relative aspect-[16/9] sm:aspect-[21/10] w-full rounded-2xl overflow-hidden mb-8 shadow-md bg-zinc-100 border border-zinc-200">
          <img
            src={currentArticle.image}
            alt={currentArticle.alt || currentArticle.title}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>

        {/* Lead Excerpt */}
        {currentArticle.excerpt && (
          <div className="py-5 px-6 rounded-2xl bg-zinc-50 mb-8">
            <p className="text-base sm:text-lg md:text-xl text-zinc-800 font-medium leading-relaxed italic">
              « {currentArticle.excerpt} »
            </p>
          </div>
        )}

        {/* Article Body Content with Rich Inline Images & Formatting */}
        <div className="max-w-none mb-12">
          <ArticleContentRenderer
            content={currentArticle.content || currentArticle.excerpt || ''}
            variant="light"
          />
        </div>

        {/* Reaction & Engagement Bar */}
        <div className="p-6 rounded-2xl bg-zinc-50 border border-zinc-200 mb-14 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={handleLike}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                hasLiked
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-500/20'
                  : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
              }`}
            >
              <Heart className={`w-4 h-4 ${hasLiked ? 'fill-current' : ''}`} />
              <span>J'aime ({likesCount})</span>
            </button>
            <span className="text-xs text-zinc-600">
              Partagez cet article avec votre communauté !
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleShare()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-800 hover:bg-zinc-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#c84b3c]" />
              <span>Partager l'article</span>
            </button>
          </div>
        </div>

        {/* CTA Download APK App Banner */}
        <section className="mb-16 p-6 sm:p-8 rounded-3xl bg-zinc-50 border border-zinc-200 shadow-sm relative overflow-hidden flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#ff8679]/15 border border-[#ff8679]/30 flex items-center justify-center shrink-0 text-[#c84b3c]">
              <Smartphone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-zinc-900 font-almodobar">
                Lisez vos Webtoons partout avec l'App OZI
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1 max-w-md">
                Téléchargez l'application officielle Android pour profiter d'une lecture ultra-fluide et sans coupure.
              </p>
            </div>
          </div>
          <a
            href={apkUrl}
            download={`OZI-Reader-${appVersion?.version || 'v2.4.0'}.apk`}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#c84b3c] hover:bg-[#b23f31] text-white font-bold text-sm transition-all shadow-md shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger l'APK ({appVersion?.version || 'v2.4.0'})</span>
          </a>
        </section>

        {/* Related Articles Section */}
        {relatedArticles.length > 0 && (
          <section className="pt-8 border-t border-zinc-200">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-black text-zinc-900 font-almodobar">
                À lire aussi dans le Magazine
              </h2>
              <button
                onClick={() => setViewMode('articles')}
                className="text-xs sm:text-sm font-semibold text-[#c84b3c] hover:text-[#b23f31] flex items-center gap-1 cursor-pointer"
              >
                <span>Voir tout</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {relatedArticles.map(rel => (
                <div key={rel.id} className="w-full">
                  <ArticleCard
                    article={rel}
                    onSelect={(a) => openArticlePage(a.slug || a.id)}
                    aspectRatioClass="aspect-[16/10]"
                    titleClassName="text-sm font-bold text-zinc-900"
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Back Button */}
        <div className="mt-14 text-center">
          <button
            onClick={() => setViewMode('articles')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-sm font-semibold text-zinc-800 hover:text-zinc-950 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à la liste des articles</span>
          </button>
        </div>

      </div>
    </article>
  );
};
