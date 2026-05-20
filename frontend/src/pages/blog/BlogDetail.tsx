import { useParams, Link, Navigate } from 'react-router-dom';
import SEO from '../../components/SEO';
import { ArticleSchema, BreadcrumbSchema, FAQSchema } from '../../components/SchemaMarkup';
import BlogCard from '../../components/blog/BlogCard';
import { getBlogBySlug, getRelatedBlogs } from '../../data/blogs';

const BASE_URL = 'https://parking.slogsolutions.com';

export default function BlogDetail() {
  const { slug } = useParams<{ slug: string }>();
  const blog = slug ? getBlogBySlug(slug) : undefined;

  if (!blog) return <Navigate to="/blogs" replace />;

  const related = getRelatedBlogs(blog.slug);

  return (
    <>
      <SEO
        title={blog.title}
        description={blog.description}
        keywords={blog.keywords}
        url={`${BASE_URL}/blog/${blog.slug}`}
        image={blog.featuredImage}
        type="article"
      />
      <ArticleSchema
        title={blog.title}
        description={blog.description}
        url={`${BASE_URL}/blog/${blog.slug}`}
        image={blog.featuredImage}
        datePublished={blog.publishDate}
        authorName={blog.author}
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Blog', url: `${BASE_URL}/blogs` },
          { name: blog.title, url: `${BASE_URL}/blog/${blog.slug}` },
        ]}
      />
      {blog.faqs.length > 0 && <FAQSchema items={blog.faqs} />}

      {/* ── Hero image ── */}
      <div className="relative h-56 overflow-hidden bg-[#171717] sm:h-72 lg:h-[380px]">
        <img
          src={blog.featuredImage}
          alt={blog.title}
          loading="eager"
          fetchPriority="high"
          className="h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111] to-transparent" />
        <div className="absolute bottom-0 left-0 px-4 pb-8 sm:px-10">
          <span className="mb-3 inline-block rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
            {blog.category}
          </span>
          <h1 className="max-w-3xl text-[clamp(1.4rem,4vw,2.8rem)] font-bold leading-tight text-white">
            {blog.title}
          </h1>
        </div>
      </div>

      <div className="px-4 py-10 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[860px]">
          {/* ── Meta row ── */}
          <div className="mb-8 flex flex-wrap items-center gap-4 border-b border-black/8 pb-6 text-sm text-black/50">
            <span>By <strong className="text-black/70">{blog.author}</strong></span>
            <span>·</span>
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

          {/* ── Article body ── */}
          <article
            className="prose prose-lg max-w-none prose-headings:font-bold prose-headings:text-[#171717] prose-h2:text-2xl prose-h2:mt-10 prose-h2:mb-4 prose-h3:text-xl prose-h3:mt-7 prose-h3:mb-3 prose-p:leading-8 prose-p:text-black/75 prose-li:text-black/75 prose-a:text-[#d9342b] prose-a:no-underline hover:prose-a:underline prose-strong:text-[#171717] prose-ul:my-4"
            dangerouslySetInnerHTML={{ __html: blog.content }}
          />

          {/* ── FAQ Section ── */}
          {blog.faqs.length > 0 && (
            <section className="mt-14">
              <h2 className="mb-6 text-2xl font-bold text-[#171717]">
                Frequently Asked Questions
              </h2>
              <div className="space-y-4">
                {blog.faqs.map((faq, i) => (
                  <details
                    key={i}
                    className="group rounded-xl border border-black/8 bg-[#f5f3ee] p-5"
                  >
                    <summary className="cursor-pointer list-none font-semibold text-[#171717] group-open:text-[#d9342b]">
                      {faq.question}
                    </summary>
                    <p className="mt-3 text-sm leading-7 text-black/65">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* ── CTA ── */}
          <div className="mt-14 rounded-2xl bg-[#171717] p-8 text-white">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
              Ready to park smarter?
            </p>
            <h3 className="mt-2 text-2xl font-bold">
              Find verified parking near you in seconds.
            </h3>
            <p className="mt-3 text-sm leading-6 text-white/60">
              Compare rates, book instantly, and navigate directly to your spot — no cash, no
              uncertainty.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/find"
                className="rounded-lg bg-[#d9342b] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#b72b24]"
              >
                Find Parking Now
              </Link>
              <Link
                to="/blogs"
                className="rounded-lg border border-white/20 px-5 py-3 text-sm font-bold text-white/80 transition hover:bg-white/10"
              >
                ← Back to Blog
              </Link>
            </div>
          </div>

          {/* ── Breadcrumb (bottom) ── */}
          <nav className="mt-8 flex items-center gap-2 text-xs text-black/40">
            <Link to="/" className="hover:text-[#d9342b]">Home</Link>
            <span>/</span>
            <Link to="/blogs" className="hover:text-[#d9342b]">Blog</Link>
            <span>/</span>
            <span className="text-black/60 line-clamp-1">{blog.title}</span>
          </nav>
        </div>

        {/* ── Related posts ── */}
        {related.length > 0 && (
          <div className="mx-auto mt-16 max-w-[1220px]">
            <h2 className="mb-6 text-xl font-bold text-[#171717]">Related Articles</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.slice(0, 3).map((b) => (
                <BlogCard key={b.slug} blog={b} />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
