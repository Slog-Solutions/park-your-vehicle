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

  return (
    <>
      <SEO
        title="Parking Tips, City Guides & Booking Help — ParkYourVehicles Blog"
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

      {/* ── Hero ── */}
      <section className="bg-[#171717] px-4 py-16 text-white sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
            ParkYourVehicles Blog
          </p>
          <h1 className="mt-3 text-[clamp(2rem,5vw,4rem)] font-semibold leading-none tracking-tight">
            Parking guides, city tips
            <br />& smarter bookings.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-white/60">
            Practical advice for drivers across India — from finding cheap parking in Dehradun to
            booking spots near IGI Airport Delhi.
          </p>
        </div>
      </section>

      {/* ── Category chips ── */}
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

      {/* ── Blog grid ── */}
      <main className="px-4 py-14 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1220px]">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sortedBlogs.map((blog) => (
              <BlogCard key={blog.slug} blog={blog} />
            ))}
          </div>
        </div>
      </main>

      {/* ── Location links ── */}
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
