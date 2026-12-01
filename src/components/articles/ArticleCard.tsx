import React from 'react';
import { Article } from '../../types';
import { ArticleDate } from './ArticleDate';
import { ImageFallback } from './ImageFallback';

interface ArticleCardProps {
  article: Article;
  onSelect?: (article: Article) => void;
  aspectRatioClass?: string;
  titleClassName?: string;
  className?: string;
}

export const ArticleCard: React.FC<ArticleCardProps> = ({
  article,
  onSelect,
  aspectRatioClass = 'aspect-[4/3]',
  titleClassName = 'text-xs sm:text-sm font-bold text-zinc-900',
  className = ''
}) => {
  return (
    <article
      id={`article-card-${article.id}`}
      onClick={() => onSelect?.(article)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.(article);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={article.title}
      className={`group cursor-pointer select-none flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c84b3c] focus-visible:ring-offset-2 focus-visible:ring-offset-white rounded-sm ${className}`}
    >
      {/* Cover Image */}
      <ImageFallback
        src={article.image}
        alt={article.alt || article.title}
        aspectRatioClass={aspectRatioClass}
      />

      {/* Content Meta below image */}
      <div className="mt-2 sm:mt-1.5 flex flex-col gap-0.5 sm:gap-1">
        <h3 className={`${titleClassName} leading-snug line-clamp-2 group-hover:text-zinc-600 transition-colors duration-200`}>
          {article.title}
        </h3>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] sm:text-[10px]">
          <ArticleDate date={article.publishedAt} />
          <span className="text-zinc-400" aria-hidden="true">·</span>
          <span className="font-bold uppercase tracking-wider text-zinc-600 truncate">
            {article.author?.trim() || 'Rédaction OZI'}
          </span>
        </div>
      </div>
    </article>
  );
};
