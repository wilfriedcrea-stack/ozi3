import React from 'react';

export type NovelReaderTheme = 'dark' | 'light' | 'sepia';
export type NovelFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type NovelFontFamily = 'serif' | 'sans';

interface NovelContentRendererProps {
  content: string;
  theme?: NovelReaderTheme;
  fontSize?: NovelFontSize;
  fontFamily?: NovelFontFamily;
}

function renderInlineFormatting(text: string, strongColorClass: string): React.ReactNode[] {
  // Parse **bold** and *italic* safely into React elements
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      tokens.push(
        <strong key={`b-${keyCounter++}`} className={`font-bold ${strongColorClass}`}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      tokens.push(
        <em key={`i-${keyCounter++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      tokens.push(token);
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export const NovelContentRenderer: React.FC<NovelContentRendererProps> = ({
  content,
  theme = 'dark',
  fontSize = 'md',
  fontFamily = 'serif'
}) => {
  const fontSizeClass: Record<NovelFontSize, string> = {
    sm: 'text-[16px] leading-[1.8]',
    md: 'text-[18px] leading-[1.88]',
    lg: 'text-[20px] leading-[1.9]',
    xl: 'text-[22px] leading-[1.92]'
  };

  const fontFamilyStyle: React.CSSProperties =
    fontFamily === 'serif'
      ? { fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }
      : { fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' };

  const palette = {
    dark: {
      body: 'text-zinc-200',
      strong: 'text-white',
      heading: 'text-amber-300',
      quoteBg: 'bg-white/[0.04]',
      quoteText: 'text-zinc-300',
      quoteAccent: 'text-amber-400',
      divider: 'text-amber-400/60',
      dividerLine: 'bg-zinc-800',
      caption: 'text-zinc-400',
      figureBg: 'bg-white/[0.02]'
    },
    light: {
      body: 'text-zinc-800',
      strong: 'text-zinc-950',
      heading: 'text-zinc-950',
      quoteBg: 'bg-zinc-100',
      quoteText: 'text-zinc-700',
      quoteAccent: 'text-orange-500',
      divider: 'text-orange-500/70',
      dividerLine: 'bg-zinc-200',
      caption: 'text-zinc-500',
      figureBg: 'bg-zinc-100/70'
    },
    sepia: {
      body: 'text-[#3b2f22]',
      strong: 'text-[#1f160d]',
      heading: 'text-[#5c2d16]',
      quoteBg: 'bg-[#ebe0ca]',
      quoteText: 'text-[#4d3c2b]',
      quoteAccent: 'text-[#9a4c1e]',
      divider: 'text-[#9a4c1e]/70',
      dividerLine: 'bg-[#dfd2b9]',
      caption: 'text-[#6e5a44]',
      figureBg: 'bg-[#e8dcc2]/50'
    }
  }[theme];

  const isSafeImageUrl = (url: string): boolean => {
    const trimmed = url.trim();
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
      /^data:image\/(webp|png|jpeg|jpg|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)
    );
  };

  const rawBlocks = content
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Split blocks that contain standalone image lines so single-newline images render as figures too
  const blocks: string[] = [];
  const imageLineRegex = /^\s*!\[[^\]]*\]\([^)\s]+\)\s*$/;
  rawBlocks.forEach((rawBlock) => {
    const subLines = rawBlock.split('\n');
    let textBuffer: string[] = [];
    subLines.forEach((line) => {
      if (imageLineRegex.test(line)) {
        if (textBuffer.length > 0) {
          blocks.push(textBuffer.join('\n').trim());
          textBuffer = [];
        }
        blocks.push(line.trim());
      } else {
        textBuffer.push(line);
      }
    });
    if (textBuffer.length > 0) {
      const joined = textBuffer.join('\n').trim();
      if (joined) blocks.push(joined);
    }
  });

  return (
    <div
      className={`space-y-6 ${fontSizeClass[fontSize]} ${palette.body} transition-colors duration-200`}
      style={fontFamilyStyle}
    >
      {blocks.map((block, idx) => {
        // Standalone illustration: ![caption](url)
        const imageMatch = block.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (imageMatch && isSafeImageUrl(imageMatch[2])) {
          const caption = (imageMatch[1] || '').trim();
          const imgUrl = imageMatch[2].trim();
          const showCaption = caption.length > 0 && caption.toLowerCase() !== 'illustration';
          return (
            <figure
              key={`img-${idx}`}
              className="my-7 flex flex-col items-center"
            >
              <div className={`w-full rounded-2xl overflow-hidden shadow-xl ${palette.figureBg} flex justify-center`}>
                <img
                  src={imgUrl}
                  alt={caption || 'Illustration du chapitre'}
                  className="max-w-full max-h-[75vh] w-auto h-auto object-contain rounded-2xl"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              </div>
              {showCaption && (
                <figcaption className={`mt-2.5 text-center text-xs sm:text-sm italic font-sans ${palette.caption} max-w-prose`}>
                  {caption}
                </figcaption>
              )}
            </figure>
          );
        }

        // Scene separator
        if (/^(\*{3,}|-{3,}|_{3,}|✦(\s*✦)*)$/.test(block)) {
          return (
            <div key={`sep-${idx}`} className="py-5 flex items-center justify-center gap-4 select-none">
              <span className={`h-px w-16 ${palette.dividerLine}`} />
              <span className={`text-sm tracking-[0.45em] ${palette.divider}`}>✦ ✦ ✦</span>
              <span className={`h-px w-16 ${palette.dividerLine}`} />
            </div>
          );
        }

        // Headings (#, ##, ###)
        const headingMatch = block.match(/^(#{1,3})\s+(.+)$/s);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const headingText = headingMatch[2].trim();
          const sizeClass =
            level === 1
              ? 'text-2xl sm:text-3xl font-black mt-8 mb-3'
              : level === 2
              ? 'text-xl sm:text-2xl font-bold mt-7 mb-2.5'
              : 'text-lg sm:text-xl font-bold mt-5 mb-2';
          return (
            <h2
              key={`h-${idx}`}
              className={`${sizeClass} ${palette.heading} tracking-tight leading-snug`}
            >
              {renderInlineFormatting(headingText, palette.strong)}
            </h2>
          );
        }

        // Blockquotes (> ...)
        const lines = block.split('\n');
        const isQuote = lines.every((l) => l.trim().startsWith('>'));
        if (isQuote) {
          const quoteText = lines.map((l) => l.replace(/^\s*>\s?/, '')).join('\n');
          return (
            <blockquote
              key={`q-${idx}`}
              className={`my-6 px-5 sm:px-6 py-4 rounded-2xl ${palette.quoteBg} ${palette.quoteText} italic leading-relaxed relative`}
            >
              <span className={`text-2xl font-serif leading-none mr-2 ${palette.quoteAccent}`}>«</span>
              {quoteText.split('\n').map((qLine, qIdx) => (
                <React.Fragment key={qIdx}>
                  {renderInlineFormatting(qLine, palette.strong)}
                  {qIdx < lines.length - 1 && <br />}
                </React.Fragment>
              ))}
              <span className={`text-2xl font-serif leading-none ml-2 ${palette.quoteAccent}`}>»</span>
            </blockquote>
          );
        }

        // Regular paragraph (preserving intentional single line breaks)
        return (
          <p key={`p-${idx}`} className="whitespace-pre-line">
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {renderInlineFormatting(line, palette.strong)}
                {lIdx < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
};
