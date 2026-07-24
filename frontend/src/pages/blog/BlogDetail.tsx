import { useParams, Link, Navigate } from 'react-router-dom';
import DOMPurify from 'dompurify';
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
        dateModified={blog.updatedDate}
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

      <div className="relative h-[340px] overflow-hidden bg-[#171717] sm:h-[420px] lg:h-[520px]">
        <img
          src={blog.featuredImage}
          alt={blog.title}
          loading="eager"
          fetchpriority="high"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.18),rgba(0,0,0,0.32),rgba(0,0,0,0.85))]" />
        <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:px-6 lg:px-10">
          <div className="mx-auto max-w-[1220px]">
            <span className="mb-4 inline-flex rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
              {blog.category}
            </span>
            <h1 className="max-w-4xl text-[clamp(1.9rem,4.8vw,4rem)] font-semibold leading-tight text-white">
              {blog.title}
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-white/72 sm:text-lg">
              {blog.description}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-[#f5f3ee] px-4 py-10 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-start">
            <aside className="space-y-5 lg:sticky lg:top-24">
              <div className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-black/6">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d9342b]">Article details</p>
                <div className="mt-5 space-y-4 text-sm text-black/65">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-black/35">Published</p>
                    <time dateTime={blog.publishDate} className="mt-1 block font-semibold text-[#171717]">
                      {new Date(blog.publishDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </time>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-black/35">Updated</p>
                    <time dateTime={blog.updatedDate || blog.publishDate} className="mt-1 block font-semibold text-[#171717]">
                      {new Date(blog.updatedDate || blog.publishDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </time>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-black/35">Reading time</p>
                    <p className="mt-1 font-semibold text-[#171717]">{blog.readTime}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-black/35">Author</p>
                    <p className="mt-1 font-semibold text-[#171717]">{blog.author}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[28px] bg-[#171717] p-6 text-white shadow-sm">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">In this guide</p>
                <div className="mt-5 space-y-3">
                  {blog.summaryPoints.map((point) => (
                    <div key={point} className="flex items-start gap-3 text-sm leading-6 text-white/78">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff3232]" />
                      <span>{point}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[24px] border border-black/8 bg-white p-5 text-xs text-black/45">
                <span className="font-bold uppercase tracking-[0.14em] text-black/40">Image source</span>
                <p className="mt-2 leading-6">
                  <a
                    href={blog.imageCreditUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#d9342b] hover:underline"
                  >
                    {blog.imageCreditLabel}
                  </a>
                </p>
              </div>
            </aside>

            <div className="min-w-0">
              <article className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-black/6 sm:p-8 lg:p-10">
                <div className="mb-8 rounded-[24px] border border-[#d9342b]/12 bg-[#fff7f5] p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#d9342b]">Quick takeaway</p>
                  <p className="mt-3 text-base leading-7 text-black/68">
                    {blog.description}
                  </p>
                </div>

                <div
                  className="prose prose-lg max-w-none prose-headings:font-semibold prose-headings:text-[#171717] prose-h2:mt-12 prose-h2:mb-4 prose-h2:text-[1.9rem] prose-h3:mt-8 prose-h3:mb-3 prose-h3:text-[1.25rem] prose-p:text-black/72 prose-p:leading-8 prose-li:text-black/72 prose-li:leading-7 prose-a:text-[#d9342b] prose-a:no-underline hover:prose-a:underline prose-strong:text-[#171717] prose-ul:my-5 prose-ul:space-y-2"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(blog.content) }}
                />
              </article>
            </div>
          </div>

          {blog.faqs.length > 0 && (
            <section className="mx-auto mt-14 max-w-[860px]">
              <h2 className="mb-6 text-2xl font-bold text-[#171717]">
                Frequently Asked Questions
              </h2>
              <div className="space-y-4">
                {blog.faqs.map((faq, i) => (
                  <details
                    key={i}
                    className="group rounded-xl border border-black/8 bg-white p-5"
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

          <div className="mx-auto mt-14 max-w-[860px] rounded-[28px] bg-[#171717] p-8 text-white">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
              Ready to park smarter?
            </p>
            <h3 className="mt-2 text-2xl font-bold">
              Find verified parking near you in seconds.
            </h3>
            <p className="mt-3 text-sm leading-6 text-white/60">
              Compare rates, book instantly, and navigate directly to your spot - no cash, no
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
                Back to Blog
              </Link>
            </div>
          </div>

          <nav className="mx-auto mt-8 flex max-w-[860px] items-center gap-2 text-xs text-black/40">
            <Link to="/" className="hover:text-[#d9342b]">Home</Link>
            <span>/</span>
            <Link to="/blogs" className="hover:text-[#d9342b]">Blog</Link>
            <span>/</span>
            <span className="text-black/60 line-clamp-1">{blog.title}</span>
          </nav>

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
      </div>
    </>
  );
}
