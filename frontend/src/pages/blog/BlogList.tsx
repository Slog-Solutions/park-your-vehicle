import SEO from '../../components/SEO';
import { BreadcrumbSchema } from '../../components/SchemaMarkup';
import BlogCard from '../../components/blog/BlogCard';
import { blogs } from '../../data/blogs';
import { Link } from 'react-router-dom';
import vehiclesParkedImg from '../../assest/vehicles-parked.png';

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

      <section className="relative overflow-hidden px-4 py-16 text-white sm:px-6 lg:px-10 min-h-[320px] flex items-center">
        {/* Full-bleed background */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src={vehiclesParkedImg}
            alt="Vehicles parked in a modern facility"
            className="h-full w-full object-cover object-center"
          />
          {/* Heavy dark overlay so text remains crisp */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/75 to-black/55" />
          {/* Bottom vignette to blend into next section */}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent" />
        </div>

        {/* Content */}
        <div className="relative z-10 mx-auto max-w-[1220px] w-full">
          {/* Label */}
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff3232] inline-block" />
            ParkYourVehicles Blog
          </p>

          {/* Headline — mixed white + red */}
          <h1 className="mt-4 text-[clamp(2rem,5vw,3.75rem)] font-black leading-[1.1] tracking-tight">
            <span className="text-white">Find </span>
            <span className="text-[#ff3232]">your spot.</span>
            <br />
            <span className="text-white">Own </span>
            <span className="text-[#ff3232]">the journey.</span>
          </h1>

          {/* Description */}
          <p className="mt-5 max-w-md text-sm leading-6 text-white/65 sm:text-base sm:leading-7">
            Real parking guides. Local city tips.
            <br />Smarter booking advice. All in one place.
          </p>

          {/* Pills with colored dots */}
          <div className="mt-7 flex flex-wrap gap-3 text-xs font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-green-400 shrink-0" />
              Latest Guides
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
              City Parking
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
              Smart Bookings
            </span>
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
