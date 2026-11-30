import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BlogPost, getLocalizedBlog } from '../../data/blogs';

interface Props {
  blog: BlogPost;
}

export default function BlogCard({ blog }: Props) {
  const { t, i18n } = useTranslation();
  const locBlog = getLocalizedBlog(blog, i18n.language);

  return (
    <Link
      to={`/blog/${locBlog.slug}`}
      className="group flex flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_18px_60px_rgba(23,23,23,0.08)] ring-1 ring-black/5 transition hover:-translate-y-1.5 hover:shadow-[0_26px_80px_rgba(23,23,23,0.12)] dark:bg-neutral-900 dark:ring-white/10"
    >
      <div className="relative h-56 overflow-hidden bg-[#f5f3ee] dark:bg-neutral-800">
        <img
          src={locBlog.featuredImage}
          alt={locBlog.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <span className="absolute left-4 top-4 rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
          {t(`blogPage.categories.${locBlog.category}`, locBlog.category)}
        </span>
        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
          <p className="max-w-[75%] text-sm font-semibold leading-5 text-white/92">
            {locBlog.summaryPoints[0]}
          </p>
          <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/90 backdrop-blur">
            2026
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <div className="mb-4 flex items-center gap-3 text-xs font-semibold text-black/45 dark:text-neutral-400">
          <time dateTime={locBlog.publishDate}>
            {new Date(locBlog.publishDate).toLocaleDateString(
              i18n.language === 'hi' ? 'hi-IN' : 'en-IN',
              {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }
            )}
          </time>
          <span>&middot;</span>
          <span>{locBlog.readTime}</span>
        </div>

        <h3 className="mb-3 text-lg font-bold leading-snug text-[#171717] transition group-hover:text-[#d9342b] dark:text-white dark:group-hover:text-[#ff4d4d]">
          {locBlog.title}
        </h3>

        <p className="mb-5 flex-1 text-sm leading-6 text-black/60 line-clamp-3 dark:text-neutral-300">
          {locBlog.description}
        </p>

        <div className="flex items-center justify-between gap-3 border-t border-black/6 pt-4 dark:border-white/10">
          <span className="text-xs font-semibold text-black/40 dark:text-neutral-400">{locBlog.author}</span>
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#d9342b] transition group-hover:underline dark:text-[#ff4d4d]">
            {t('blogPage.readArticle', 'Read article')}
          </span>
        </div>
      </div>
    </Link>
  );
}
