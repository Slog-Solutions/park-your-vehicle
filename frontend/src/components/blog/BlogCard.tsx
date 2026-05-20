import { Link } from 'react-router-dom';
import { BlogPost } from '../../data/blogs';

interface Props {
  blog: BlogPost;
}

export default function BlogCard({ blog }: Props) {
  return (
    <Link
      to={`/blog/${blog.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="relative h-48 overflow-hidden bg-[#f5f3ee]">
        <img
          src={blog.featuredImage}
          alt={blog.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <span className="absolute left-3 top-3 rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
          {blog.category}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex items-center gap-3 text-xs text-black/45">
          <time dateTime={blog.publishDate}>
            {new Date(blog.publishDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </time>
          <span>·</span>
          <span>{blog.readTime}</span>
        </div>

        <h3 className="mb-2 text-base font-bold leading-snug text-[#171717] transition group-hover:text-[#d9342b]">
          {blog.title}
        </h3>

        <p className="mb-4 flex-1 text-sm leading-6 text-black/60 line-clamp-3">
          {blog.description}
        </p>

        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-black/40">{blog.author}</span>
          <span className="text-xs font-bold text-[#d9342b] transition group-hover:underline">
            Read more →
          </span>
        </div>
      </div>
    </Link>
  );
}
