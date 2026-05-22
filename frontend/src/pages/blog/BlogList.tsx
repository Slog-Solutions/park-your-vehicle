import SEO from '../../components/SEO';
import { BreadcrumbSchema } from '../../components/SchemaMarkup';
import BlogCard from '../../components/blog/BlogCard';
import { blogs } from '../../data/blogs';
import { Link } from 'react-router-dom';

const BASE_URL = 'https://parking.slogsolutions.com';

const categories = ['All', ...Array.from(new Set(blogs.map((b) => b.category)))];

export default function BlogList() {
  const sortedBlogs = [...blogs].sort(
    (a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime(),
  );
  const [featuredBlog, ...otherBlogs] = sortedBlogs;

  return (
    <>
      <SEO
        title="Parking Tips, City Guides and Booking Help - ParkYourVehicles Blog"
        description="Read expert parking guides, city-wise parking tips, and smart booking advice from ParkYourVehicles. Find the best parking in Dehradun, Delhi, Noida, and more."
        keywords="parking blog India, parking tips, Dehradun parking guide, Delhi parking, how to book parking, monthly parking, parking in India"
        url={`${BASE_URL}/blogs`}
        type="website"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${BASE_URL}/` },
          { name: 'Blog', url: `${BASE_URL}/blogs` },
        ]}
      />

      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
            ParkYourVehicles Blog
          </p>
          <h1 className="mt-3 text-[clamp(2rem,5vw,4rem)] font-semibold leading-none tracking-tight">
            Parking guides, city tips
            <br />and smarter bookings.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Practical advice for drivers across India - from finding parking in Dehradun to
            planning better airport and station trips.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 text-xs font-bold uppercase tracking-[0.14em] text-white/65">
            <span className="rounded-full border border-white/12 bg-white/8 px-4 py-2">Updated for 2026</span>
            <span className="rounded-full border border-white/12 bg-white/8 px-4 py-2">Free-use article images</span>
            <span className="rounded-full border border-white/12 bg-white/8 px-4 py-2">City guides and booking tips</span>
          </div>
        </div>
      </section>

      <section className="sticky top-0 z-10 border-b border-black/8 bg-white/90 px-4 py-3 backdrop-blur sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1220px] gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <span
              key={cat}
              className="shrink-0 rounded-full border border-black/10 bg-[#f5f3ee] px-4 py-1.5 text-xs font-semibold text-black/70 transition hover:border-[#d9342b] hover:text-[#d9342b] cursor-default"
            >
              {cat}
            </span>
          ))}
        </div>
      </section>

      <main className="px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px] space-y-10">
          {featuredBlog && (
            <Link
              to={`/blog/${featuredBlog.slug}`}
              className="group grid overflow-hidden rounded-[32px] bg-[#171717] text-white shadow-[0_30px_90px_rgba(23,23,23,0.18)] lg:grid-cols-[1.1fr_0.9fr]"
            >
              <div className="relative min-h-[320px] overflow-hidden">
                <img
                  src={featuredBlog.featuredImage}
                  alt={featuredBlog.title}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-tr from-black/65 via-black/20 to-transparent" />
              </div>
              <div className="flex flex-col justify-between p-8 sm:p-10">
                <div>
                  <span className="inline-flex rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
                    Featured guide
                  </span>
                  <h2 className="mt-5 text-[clamp(1.8rem,4vw,3.2rem)] font-semibold leading-tight">
                    {featuredBlog.title}
                  </h2>
                  <p className="mt-5 text-base leading-8 text-white/68">
                    {featuredBlog.description}
                  </p>
                  <div className="mt-6 space-y-2">
                    {featuredBlog.summaryPoints.map((point) => (
                      <div key={point} className="flex items-start gap-3 text-sm text-white/78">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff3232]" />
                        <span>{point}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-4 text-xs font-semibold uppercase tracking-[0.12em] text-white/60">
                  <span>{new Date(featuredBlog.publishDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  <span>{featuredBlog.readTime}</span>
                  <span>Updated 2026</span>
                </div>
              </div>
            </Link>
          )}

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {otherBlogs.map((blog) => (
              <BlogCard key={blog.slug} blog={blog} />
            ))}
          </div>
        </div>
      </main>

      <section className="border-t border-black/8 bg-[#f5f3ee] px-4 py-12 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="mb-6 text-xs font-bold uppercase tracking-[0.2em] text-black/40">
            Parking by city
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Parking in Dehradun', href: '/parking-in-dehradun' },
              { label: 'Monthly Parking Dehradun', href: '/monthly-parking-dehradun' },
              { label: 'Parking in Delhi', href: '/parking-in-delhi' },
              { label: 'Parking in Noida', href: '/parking-in-noida' },
              { label: 'Parking Near IGI Airport', href: '/parking-near-igi-airport' },
            ].map(({ label, href }) => (
              <Link
                key={href}
                to={href}
                className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black/70 shadow-sm ring-1 ring-black/8 transition hover:text-[#d9342b]"
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
